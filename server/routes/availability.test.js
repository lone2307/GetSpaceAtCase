const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const availabilityRouter = require("./availability");

const DATE = "2025-06-06"; // Friday — deterministic for facility_hours day_of_week

function makeApp() {
  const app = express();
  app.use("/api/availability", availabilityRouter);
  return app;
}

describe("GET /api/availability", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 400 when facilityId is missing", async () => {
    const app = makeApp();
    const res = await request(app).get(`/api/availability?date=${DATE}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("facilityId and date are required");
    expect(db.get).not.toHaveBeenCalled();
  });

  test("returns 400 when date is missing", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/availability?facilityId=1");
    expect(res.status).toBe(400);
    expect(db.get).not.toHaveBeenCalled();
  });

  test("returns 500 when loading facility hours fails", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get(
      `/api/availability?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Database error");
  });

  test("returns 404 when no hours exist for that day", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(null, undefined));

    const res = await request(app).get(
      `/api/availability?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("No hours configured");
  });

  test("returns 500 when loading events fails", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "17:00" })
    );
    db.all.mockImplementation((sql, params, cb) => cb(new Error("ev")));

    const res = await request(app).get(
      `/api/availability?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Database error");
  });

  test("returns one free interval when there are no events", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "17:00" })
    );
    db.all.mockImplementation((sql, params, cb) => cb(null, []));

    const res = await request(app).get(
      `/api/availability?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { start: `${DATE}T09:00:00`, end: `${DATE}T17:00:00` },
    ]);
  });

  test("subtracts approved events from free time", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "17:00" })
    );
    db.all.mockImplementation((sql, params, cb) =>
      cb(null, [
        {
          startTime: `${DATE}T10:00:00`,
          endTime: `${DATE}T11:00:00`,
        },
      ])
    );

    const res = await request(app).get(
      `/api/availability?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { start: `${DATE}T09:00:00`, end: `${DATE}T10:00:00` },
      { start: `${DATE}T11:00:00`, end: `${DATE}T17:00:00` },
    ]);
  });
});
