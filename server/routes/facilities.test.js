const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const facilitiesRouter = require("./facilities");

function makeApp() {
  const app = express();
  app.use("/api/facility", facilitiesRouter);
  return app;
}

describe("GET /api/facility", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns all facilities", async () => {
    const app = makeApp();
    const rows = [{ id: 1, name: "Veale" }];
    db.all.mockImplementation((sql, params, cb) => cb(null, rows));

    const res = await request(app).get("/api/facility");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(rows);
  });

  test("returns 500 on database error", async () => {
    const app = makeApp();
    db.all.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get("/api/facility");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Database error" });
  });
});
