const request = require("supertest");
const express = require("express");

jest.mock("../db.js");
const db = require("../db.js");

const adminUsersRouter = require("./adminUsers");

function makeApp(reqUser) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = reqUser;
    next();
  });
  app.use("/api/admin/users", adminUsersRouter);
  return app;
}

describe("Admin users API", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test("GET /api/admin/users returns paginated user list", async () => {
    db.get.mockImplementationOnce((sql, params, cb) => {
      expect(sql).toContain("COUNT");
      cb(null, { c: 2 });
    });
    db.all.mockImplementationOnce((sql, params, cb) => {
      expect(sql).toContain("LIMIT");
      cb(null, [
        { id: 1, email: "a@test.edu", name: "A", role: "student" },
        { id: 2, email: "b@test.edu", name: "B", role: "admin" },
      ]);
    });

    const app = makeApp({ id: 2, role: "admin" });
    const res = await request(app).get("/api/admin/users");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
    expect(res.body.users).toHaveLength(2);
    expect(res.body.users[0].email).toBe("a@test.edu");
    expect(res.body.total).toBe(2);
    expect(res.body.page).toBe(1);
    expect(res.body.limit).toBe(25);
    expect(res.body.totalPages).toBe(1);
  });

  test("PATCH /api/admin/users/:id updates role", async () => {
    db.get
      .mockImplementationOnce((sql, params, cb) => {
        cb(null, { id: 3, role: "student" });
      })
      .mockImplementationOnce((sql, params, cb) => {
        cb(null, { id: 3, email: "o@test.edu", name: "O", role: "organizer" });
      });
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 1 }, null);
    });

    const app = makeApp({ id: 1, role: "admin" });
    const res = await request(app)
      .patch("/api/admin/users/3")
      .send({ role: "organizer" });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("organizer");
  });

  test("PATCH rejects invalid role", async () => {
    const app = makeApp({ id: 1, role: "admin" });
    const res = await request(app).patch("/api/admin/users/3").send({ role: "superuser" });
    expect(res.status).toBe(400);
  });
});
