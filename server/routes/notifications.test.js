const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const notificationsRouter = require("./notifications");

function makeApp({ userId = 1 } = {}) {
  const app = express();
  app.use(express.json());

  // Simulate an authenticated user
  app.use((req, res, next) => {
    req.user = { id: userId, role: "student" };
    next();
  });

  app.use("/api/notifications", notificationsRouter);
  return app;
}

describe("Notifications routes", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("GET /api/notifications", () => {
    test("returns rows (and uses correct SQL + params)", async () => {
      const app = makeApp({ userId: 1 });
      const rows = [
        { id: 10, user_id: 1, message: "A", read: 0, created_at: "2026-01-01" },
        { id: 9, user_id: 1, message: "B", read: 1, created_at: "2025-12-31" },
      ];

      db.all.mockImplementation((sql, params, cb) => cb(null, rows));

      const res = await request(app).get("/api/notifications");

      expect(res.status).toBe(200);
      expect(res.body).toEqual(rows);

      expect(db.all).toHaveBeenCalledTimes(1);
      const [sql, params] = db.all.mock.calls[0];
      expect(sql).toContain("SELECT * FROM notifications");
      expect(sql).toContain("WHERE user_id = ?");
      expect(sql).toContain("ORDER BY created_at DESC");
      expect(sql).toContain("LIMIT 50");
      expect(params).toEqual([1]);
    });

    test("returns empty array when db returns empty array", async () => {
      const app = makeApp({ userId: 1 });
      db.all.mockImplementation((sql, params, cb) => cb(null, []));

      const res = await request(app).get("/api/notifications");

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    test("scopes by req.user.id", async () => {
      const app = makeApp({ userId: 999 });
      db.all.mockImplementation((sql, params, cb) => cb(null, []));

      const res = await request(app).get("/api/notifications");

      expect(res.status).toBe(200);
      expect(db.all).toHaveBeenCalledTimes(1);
      expect(db.all.mock.calls[0][1]).toEqual([999]);
    });

    test("handles database error", async () => {
      const app = makeApp();
      db.all.mockImplementation((sql, params, cb) => cb(new Error("boom")));

      const res = await request(app).get("/api/notifications");

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: "Database error" });
    });
  });

  describe("GET /api/notifications/unread-count", () => {
    test("returns unread count (number)", async () => {
      const app = makeApp({ userId: 1 });
      db.get.mockImplementation((sql, params, cb) => cb(null, { count: 3 }));

      const res = await request(app).get("/api/notifications/unread-count");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ count: 3 });

      expect(db.get).toHaveBeenCalledTimes(1);
      const [sql, params] = db.get.mock.calls[0];
      expect(sql).toContain("COUNT(*)");
      expect(sql).toContain("WHERE user_id = ?");
      expect(sql).toContain("read = 0");
      expect(params).toEqual([1]);
    });

    test("returns 0 when db returns null row", async () => {
      const app = makeApp({ userId: 1 });
      db.get.mockImplementation((sql, params, cb) => cb(null, null));

      const res = await request(app).get("/api/notifications/unread-count");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ count: 0 });
    });

    test("scopes by req.user.id", async () => {
      const app = makeApp({ userId: 2 });
      db.get.mockImplementation((sql, params, cb) => cb(null, { count: 0 }));

      const res = await request(app).get("/api/notifications/unread-count");

      expect(res.status).toBe(200);
      expect(db.get).toHaveBeenCalledTimes(1);
      expect(db.get.mock.calls[0][1]).toEqual([2]);
    });

    test("handles database error", async () => {
      const app = makeApp();
      db.get.mockImplementation((sql, params, cb) => cb(new Error("boom")));

      const res = await request(app).get("/api/notifications/unread-count");

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: "Database error" });
    });
  });

  describe("PATCH /api/notifications/:id/read", () => {
    test("returns success even if 0 rows updated", async () => {
      const app = makeApp({ userId: 1 });
      db.run.mockImplementation(function (sql, params, cb) {
        cb.call({ changes: 0 }, null);
      });

      const res = await request(app).patch("/api/notifications/123/read").send();

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true });

      expect(db.run).toHaveBeenCalledTimes(1);
      const [sql, params] = db.run.mock.calls[0];
      expect(sql).toContain("UPDATE notifications SET read = 1");
      expect(sql).toContain("WHERE id = ?");
      expect(sql).toContain("AND user_id = ?");
      expect(params).toEqual(["123", 1]);
    });

    test("scopes update by req.user.id (prevents cross-user updates)", async () => {
      const app = makeApp({ userId: 777 });
      db.run.mockImplementation((sql, params, cb) => cb(null));

      const res = await request(app).patch("/api/notifications/55/read").send();

      expect(res.status).toBe(200);
      expect(db.run).toHaveBeenCalledTimes(1);
      expect(db.run.mock.calls[0][1]).toEqual(["55", 777]);
    });

    test("accepts non-numeric ids (still parameterized)", async () => {
      const app = makeApp({ userId: 1 });
      db.run.mockImplementation((sql, params, cb) => cb(null));

      const res = await request(app).patch("/api/notifications/not-a-number/read").send();

      expect(res.status).toBe(200);
      expect(db.run).toHaveBeenCalledTimes(1);
      expect(db.run.mock.calls[0][1]).toEqual(["not-a-number", 1]);
    });

    test("handles database error", async () => {
      const app = makeApp();
      db.run.mockImplementation((sql, params, cb) => cb(new Error("boom")));

      const res = await request(app).patch("/api/notifications/123/read").send();

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: "Database error" });
    });
  });

  describe("PATCH /api/notifications/read-all", () => {
    test("marks all as read and returns updated count", async () => {
      const app = makeApp({ userId: 1 });

      db.run.mockImplementation(function (sql, params, cb) {
        cb.call({ changes: 7 }, null);
      });

      const res = await request(app).patch("/api/notifications/read-all").send();

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, updated: 7 });

      expect(db.run).toHaveBeenCalledTimes(1);
      const [sql, params] = db.run.mock.calls[0];
      expect(sql).toContain("UPDATE notifications SET read = 1");
      expect(sql).toContain("WHERE user_id = ?");
      expect(params).toEqual([1]);
    });

    test("returns updated: 0 when nothing changes", async () => {
      const app = makeApp({ userId: 1 });
      db.run.mockImplementation(function (sql, params, cb) {
        cb.call({ changes: 0 }, null);
      });

      const res = await request(app).patch("/api/notifications/read-all").send();

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, updated: 0 });
    });

    test("scopes by req.user.id", async () => {
      const app = makeApp({ userId: 44 });
      db.run.mockImplementation(function (sql, params, cb) {
        cb.call({ changes: 0 }, null);
      });

      const res = await request(app).patch("/api/notifications/read-all").send();

      expect(res.status).toBe(200);
      expect(db.run).toHaveBeenCalledTimes(1);
      expect(db.run.mock.calls[0][1]).toEqual([44]);
    });

    test("handles database error", async () => {
      const app = makeApp();
      db.run.mockImplementation((sql, params, cb) => cb(new Error("boom")));

      const res = await request(app).patch("/api/notifications/read-all").send();

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: "Database error" });
    });
  });
});

