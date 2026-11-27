const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const { facultyRouter, adminRouter } = require("./conflictReports");

function mockIo() {
  const emit = jest.fn();
  return {
    to: jest.fn(() => ({ emit })),
  };
}

function makeFacultyApp() {
  const app = express();
  const io = mockIo();
  app.set("io", io);
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 7, role: "faculty", email: "f@test.edu" };
    next();
  });
  app.use("/api/faculty/conflict-reports", facultyRouter);
  return { app, io };
}

function makeAdminApp() {
  const app = express();
  const io = mockIo();
  app.set("io", io);
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 1, role: "admin", email: "a@test.edu" };
    next();
  });
  app.use("/api/admin/conflict-reports", adminRouter);
  return { app, io };
}

describe("Conflict reports API", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test("POST creates report and notifies admins", async () => {
    const { app } = makeFacultyApp();

    db.get
      .mockImplementationOnce((sql, params, cb) => {
        expect(params).toEqual([1]);
        cb(null, { id: 1 });
      })
      .mockImplementationOnce((sql, params, cb) => {
        expect(params).toEqual([7]);
        cb(null, { name: "Dr. Smith" });
      });

    db.all.mockImplementationOnce((sql, params, cb) => {
      expect(sql).toContain("admin");
      cb(null, [{ id: 2 }, { id: 3 }]);
    });

    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("facility_conflict_reports")) {
        expect(params[0]).toBe(7);
        cb.call({ lastID: 99 }, null);
      } else if (sql.includes("INSERT INTO notifications")) {
        cb.call({ lastID: 1000 }, null);
      }
    });

    const res = await request(app)
      .post("/api/faculty/conflict-reports")
      .send({
        summary: "Overlap with class",
        details: "Basketball booking conflicts with my section.",
        facilityId: 1,
      });

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(99);
    expect(db.run).toHaveBeenCalled();
  });

  test("POST rejects missing summary", async () => {
    const { app } = makeFacultyApp();
    const res = await request(app).post("/api/faculty/conflict-reports").send({
      details: "Only details",
    });
    expect(res.status).toBe(400);
  });

  test("GET admin returns list", async () => {
    const { app } = makeAdminApp();
    db.all.mockImplementationOnce((sql, params, cb) => {
      cb(null, [
        {
          id: 1,
          reporter_id: 7,
          summary: "Test",
          details: "Body",
          reporterName: "Dr. Smith",
          reporterEmail: "f@test.edu",
          facilityName: "Veale",
        },
      ]);
    });

    const res = await request(app).get("/api/admin/conflict-reports");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].summary).toBe("Test");
  });
});
