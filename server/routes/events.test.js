const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const eventRouter = require("./events");

function makeIo() {
  return {
    emit: jest.fn(),
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
  };
}

/** @param {{ role?: string; userId?: number; user?: object | null }} [opts] */
function makeApp(opts = {}) {
  const { role = "admin", userId = 1, user } = opts;
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (user === null) {
      req.user = undefined;
    } else {
      req.user = user ?? { id: userId, role };
    }
    next();
  });
  const io = makeIo();
  app.set("io", io);
  app.use("/api/event", eventRouter);
  return { app, io };
}

const futureStart = () =>
  new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
const futureEnd = () =>
  new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 3600000).toISOString();

function mockDbRunDefault() {
  db.run.mockImplementation(function (sql, params, cb) {
    if (!cb) return;
    if (sql.includes("INSERT INTO events")) {
      return cb.call({ lastID: 100 }, null);
    }
    if (sql.includes("INSERT INTO event_facilities")) {
      return cb(null);
    }
    if (sql.includes("INSERT INTO notifications")) {
      return cb.call({ lastID: 1 }, null);
    }
    if (sql.includes("UPDATE events")) {
      return cb.call({ changes: 1 }, null);
    }
    if (sql.includes("DELETE FROM events")) {
      return cb.call({ changes: 1 }, null);
    }
    if (sql.includes("INSERT OR IGNORE INTO event_attendees")) {
      return cb.call({ changes: 1 }, null);
    }
    if (sql.includes("DELETE FROM event_attendees")) {
      return cb.call({ changes: 1 }, null);
    }
    return cb(null);
  });
}

const sampleEventRow = {
  id: 123,
  title: "Study Group",
  description: "Group study session",
  startTime: "2026-01-01 10:00:00",
  endTime: "2026-01-01 11:00:00",
  facilityName: "Main Hall",
  facilityId: 7,
  date: "2026-01-01",
  status: "approved",
  user_id: 42,
  cancelReason: null,
  eventType: "user",
  userRole: "student",
  userName: "Alice",
};

describe("GET /api/event", () => {
  afterEach(() => jest.clearAllMocks());

  test("admin sees all events (no status filter)", async () => {
    const { app } = makeApp({ role: "admin" });
    db.all.mockImplementation((sql, params, cb) => {
      expect(sql).not.toContain("WHERE e.status");
      cb(null, [sampleEventRow]);
    });

    const res = await request(app).get("/api/event");

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      id: 123,
      userId: 42,
      userName: "Alice",
      eventType: "user",
    });
  });

  test("non-admin only sees approved events", async () => {
    const { app } = makeApp({ role: "student" });
    db.all.mockImplementation((sql, params, cb) => {
      expect(sql).toContain("WHERE e.status = 'approved'");
      cb(null, []);
    });

    const res = await request(app).get("/api/event");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test("maps snake_case user fields from the database", async () => {
    const { app } = makeApp({ role: "admin" });
    db.all.mockImplementation((sql, params, cb) =>
      cb(null, [
        {
          ...sampleEventRow,
          userName: undefined,
          user_name: "Snake User",
          userRole: undefined,
          user_role: "organizer",
        },
      ])
    );

    const res = await request(app).get("/api/event");

    expect(res.status).toBe(200);
    expect(res.body[0].userName).toBe("Snake User");
    expect(res.body[0].userRole).toBe("organizer");
  });

  test("returns 500 when listing fails", async () => {
    const { app } = makeApp();
    db.all.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get("/api/event");

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Database error");
  });
});

describe("GET /api/event/mine", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns events for the current user", async () => {
    const { app } = makeApp({ userId: 5, role: "student" });
    db.all.mockImplementation((sql, params, cb) => {
      expect(params).toEqual([5]);
      cb(null, [sampleEventRow]);
    });

    const res = await request(app).get("/api/event/mine");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  test("returns 500 on database error", async () => {
    const { app } = makeApp();
    db.all.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get("/api/event/mine");

    expect(res.status).toBe(500);
  });
});

describe("POST /api/event", () => {
  afterEach(() => jest.clearAllMocks());

  const validBody = () => ({
    title: "Soccer",
    description: "Kick",
    startTime: futureStart(),
    endTime: futureEnd(),
    facilityId: 3,
  });

  test("returns 400 when required fields are missing", async () => {
    const { app } = makeApp({ role: "student" });
    const res = await request(app).post("/api/event").send({ title: "x" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Missing required fields");
  });

  test("returns 400 for invalid datetime strings", async () => {
    const { app } = makeApp({ role: "student" });
    const res = await request(app)
      .post("/api/event")
      .send({
        ...validBody(),
        startTime: "not-a-date",
        endTime: "also-bad",
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid start or end time");
  });

  test("returns 400 when end is not after start", async () => {
    const { app } = makeApp({ role: "student" });
    const t = futureStart();
    const res = await request(app)
      .post("/api/event")
      .send({
        ...validBody(),
        startTime: t,
        endTime: t,
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("End time must be after start time");
  });

  test("returns 400 when student picks a start time in the past", async () => {
    const { app } = makeApp({ role: "student" });
    const past = new Date(Date.now() - 3600000).toISOString();
    const res = await request(app)
      .post("/api/event")
      .send({
        ...validBody(),
        startTime: past,
        endTime: futureEnd(),
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Start time cannot be in the past");
  });

  test("student submission creates pending event and notifies admins", async () => {
    const { app, io } = makeApp({ role: "student", userId: 9 });
    mockDbRunDefault();
    db.all.mockImplementation((sql, params, cb) => {
      if (sql.includes("role = 'admin'")) {
        return cb(null, [{ id: 2 }, { id: 3 }]);
      }
      return cb(null, []);
    });

    const res = await request(app)
      .post("/api/event")
      .send(validBody());

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 100 });
    expect(io.emit).toHaveBeenCalledWith(
      "event:statusChanged",
      expect.objectContaining({ status: "pending" })
    );
    expect(io.to).toHaveBeenCalledWith("facility:3");
  });

  test("admin creates an official approved event and notifies users", async () => {
    const { app, io } = makeApp({ role: "admin" });
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) => {
      if (sql.includes("FROM facilities WHERE")) {
        return cb(null, { name: "Veale" });
      }
      return cb(null, null);
    });
    db.all.mockImplementation((sql, params, cb) => {
      if (sql.includes("role IN ('student'")) {
        return cb(null, [{ id: 20 }]);
      }
      return cb(null, []);
    });

    const res = await request(app)
      .post("/api/event")
      .send(validBody());

    expect(res.status).toBe(201);
    expect(res.body.id).toBe(100);
    expect(io.emit).toHaveBeenCalledWith(
      "event:statusChanged",
      expect.objectContaining({ status: "approved" })
    );
  });

  test("returns 500 when insert into events fails", async () => {
    const { app } = makeApp({ role: "student" });
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("INSERT INTO events")) {
        return cb(new Error("fail"));
      }
      cb(null);
    });

    const res = await request(app).post("/api/event").send(validBody());

    expect(res.status).toBe(500);
  });
});

describe("POST /api/event/:id/attend and DELETE", () => {
  afterEach(() => jest.clearAllMocks());

  test("POST attend returns 401 without a user", async () => {
    const { app } = makeApp({ user: null });
    const res = await request(app).post("/api/event/5/attend");
    expect(res.status).toBe(401);
  });

  test("POST attend returns attendee count", async () => {
    const { app } = makeApp();
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { attendeeCount: 4 })
    );

    const res = await request(app).post("/api/event/5/attend");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ attendeeCount: 4 });
  });

  test("POST attend returns 500 when insert fails", async () => {
    const { app } = makeApp();
    db.run.mockImplementation((sql, params, cb) => cb(new Error("bad")));

    const res = await request(app).post("/api/event/5/attend");

    expect(res.status).toBe(500);
  });

  test("DELETE attend returns 401 without a user", async () => {
    const { app } = makeApp({ user: null });
    const res = await request(app).delete("/api/event/5/attend");
    expect(res.status).toBe(401);
  });

  test("DELETE attend returns updated count", async () => {
    const { app } = makeApp();
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { attendeeCount: 1 })
    );

    const res = await request(app).delete("/api/event/5/attend");

    expect(res.status).toBe(200);
    expect(res.body.attendeeCount).toBe(1);
  });
});

describe("PATCH /api/event/:id/approve (staff)", () => {
  afterEach(() => jest.clearAllMocks());

  test("approves an event and emits updates", async () => {
    const { app, io } = makeApp();

    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) => cb(null, sampleEventRow));
    db.all.mockImplementation((sql, params, cb) => cb(null, [{ id: 99 }]));

    const res = await request(app).patch("/api/event/123/approve").send();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 123, status: "approved" });
    expect(io.emit).toHaveBeenCalledWith(
      "event:statusChanged",
      expect.objectContaining({
        eventId: 123,
        status: "approved",
      })
    );
    expect(io.to).toHaveBeenCalledWith("facility:7");
  });

  test("returns 404 when no event is updated", async () => {
    const { app } = makeApp();
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("UPDATE events")) {
        return cb.call({ changes: 0 }, null);
      }
      cb(null);
    });

    const res = await request(app).patch("/api/event/999/approve").send();

    expect(res.status).toBe(404);
  });

  test("returns 500 when the update query fails", async () => {
    const { app } = makeApp();
    db.run.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).patch("/api/event/1/approve").send();

    expect(res.status).toBe(500);
  });

  test("returns 500 when loading the event row fails", async () => {
    const { app } = makeApp();
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("UPDATE")) return cb.call({ changes: 1 }, null);
      cb(null);
    });
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).patch("/api/event/1/approve").send();

    expect(res.status).toBe(500);
  });

  test("returns 403 for non-staff", async () => {
    const { app } = makeApp({ role: "student" });
    const res = await request(app).patch("/api/event/1/approve").send();
    expect(res.status).toBe(403);
  });
});

describe("PATCH /api/event/:id/cancel (staff)", () => {
  afterEach(() => jest.clearAllMocks());

  test("cancels an event", async () => {
    const { app, io } = makeApp();
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { ...sampleEventRow, status: "cancelled" })
    );

    const res = await request(app)
      .patch("/api/event/456/cancel")
      .send({ cancelReason: "Staff unavailable" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
    expect(io.emit).toHaveBeenCalled();
  });

  test("returns 404 when nothing is cancelled", async () => {
    const { app } = makeApp();
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("UPDATE")) return cb.call({ changes: 0 }, null);
      cb(null);
    });

    const res = await request(app).patch("/api/event/1/cancel").send({});

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/event/:id (staff)", () => {
  afterEach(() => jest.clearAllMocks());

  test("deletes an event and notifies the owner", async () => {
    const { app, io } = makeApp();
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) => cb(null, sampleEventRow));

    const res = await request(app).delete("/api/event/123");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(io.emit).toHaveBeenCalledWith(
      "event:statusChanged",
      expect.objectContaining({ status: "deleted" })
    );
  });

  test("returns 404 when the event does not exist", async () => {
    const { app } = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(null, undefined));

    const res = await request(app).delete("/api/event/999");

    expect(res.status).toBe(404);
  });

  test("returns 500 when lookup fails", async () => {
    const { app } = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).delete("/api/event/1");

    expect(res.status).toBe(500);
  });

  test("returns 500 when delete fails", async () => {
    const { app } = makeApp();
    db.get.mockImplementation((sql, params, cb) => cb(null, sampleEventRow));
    db.run.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).delete("/api/event/123");

    expect(res.status).toBe(500);
  });
});

describe("PATCH /api/event/:id/pending (staff)", () => {
  afterEach(() => jest.clearAllMocks());

  test("marks an event as pending", async () => {
    const { app, io } = makeApp();
    mockDbRunDefault();
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { ...sampleEventRow, status: "pending" })
    );

    const res = await request(app).patch("/api/event/123/pending");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("pending");
    expect(io.emit).toHaveBeenCalled();
  });

  test("returns 404 when no row is updated", async () => {
    const { app } = makeApp();
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("UPDATE")) return cb.call({ changes: 0 }, null);
      cb(null);
    });

    const res = await request(app).patch("/api/event/1/pending");

    expect(res.status).toBe(404);
  });

  test("returns 500 when loading the row fails", async () => {
    const { app } = makeApp();
    db.run.mockImplementation(function (sql, params, cb) {
      if (sql.includes("UPDATE")) return cb.call({ changes: 1 }, null);
      cb(null);
    });
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).patch("/api/event/1/pending");

    expect(res.status).toBe(500);
  });
});
