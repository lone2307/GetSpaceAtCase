const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const getEventsRouter = require("./getEvents");

function makeApp() {
  const app = express();
  app.use("/routes/getEvents", getEventsRouter);
  return app;
}

describe("GET /routes/getEvents", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 400 when facilityId is missing", async () => {
    const app = makeApp();
    const res = await request(app).get("/routes/getEvents");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "facilityId required" });
    expect(db.all).not.toHaveBeenCalled();
  });

  test("returns approved events for a facility", async () => {
    const app = makeApp();
    const rows = [{ id: 1, title: "Pick-up", status: "approved" }];
    db.all.mockImplementation((sql, params, cb) => cb(null, rows));

    const res = await request(app).get("/routes/getEvents?facilityId=3");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(rows);
    expect(db.all).toHaveBeenCalled();
  });

  test("returns 500 when the database errors", async () => {
    const app = makeApp();
    db.all.mockImplementation((sql, params, cb) => cb(new Error("db fail")));

    const res = await request(app).get("/routes/getEvents?facilityId=1");

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("db fail");
  });
});
