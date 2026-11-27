const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const slotsRouter = require("./slots");

const DATE = "2025-06-06";

function makeApp() {
  const app = express();
  app.use("/api/slots", slotsRouter);
  return app;
}

describe("GET /api/slots", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 400 when facilityId is missing", async () => {
    const app = makeApp();
    const res = await request(app).get(`/api/slots?date=${DATE}`);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("facilityId and date are required");
  });

  test("returns 400 when date is missing", async () => {
    const app = makeApp();
    const res = await request(app).get("/api/slots?facilityId=1");
    expect(res.status).toBe(400);
  });

  test("returns 500 when loading facility hours fails", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get(
      `/api/slots?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Database error");
  });

  test("returns 404 when no hours exist for that day", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(null, undefined));

    const res = await request(app).get(
      `/api/slots?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("No hours configured");
  });

  test("returns empty array when close time is not after open time", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "18:00", close: "09:00" })
    );

    const res = await request(app).get(
      `/api/slots?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(db.all).not.toHaveBeenCalled();
  });

  test("returns 500 when loading events fails", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "17:00" })
    );
    db.all.mockImplementation((sql, params, cb) => cb(new Error("ev")));

    const res = await request(app).get(
      `/api/slots?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Database error");
  });

  test("returns fixed-length slots with approvedCount", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "12:00" })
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
      `/api/slots?facilityId=1&date=${DATE}&slotMinutes=60`
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        start: `${DATE}T09:00:00`,
        end: `${DATE}T10:00:00`,
        approvedCount: 0,
      },
      {
        start: `${DATE}T10:00:00`,
        end: `${DATE}T11:00:00`,
        approvedCount: 1,
      },
      {
        start: `${DATE}T11:00:00`,
        end: `${DATE}T12:00:00`,
        approvedCount: 0,
      },
    ]);
  });

  test("defaults slotMinutes to 60 when omitted", async () => {
    const app = makeApp();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: "09:00", close: "10:00" })
    );
    db.all.mockImplementation((sql, params, cb) => cb(null, []));

    const res = await request(app).get(
      `/api/slots?facilityId=1&date=${DATE}`
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].start).toBe(`${DATE}T09:00:00`);
    expect(res.body[0].end).toBe(`${DATE}T10:00:00`);
    expect(res.body[0].approvedCount).toBe(0);
  });
});
