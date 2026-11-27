const request = require("supertest");
const express = require("express");
const path = require("path");
const fs = require("fs");

jest.mock("../db.js");
const db = require("../db.js");

const profileRouter = require("./profile");

/** Minimal valid PNG (1×1) so multer accepts the upload as an image */
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

function makeApp(withUser) {
  const app = express();
  app.use(express.json());
  if (withUser) {
    app.use((req, res, next) => {
      req.user = { id: 42, email: "u@case.edu" };
      next();
    });
  }
  app.use("/api/profile", profileRouter);
  return app;
}

describe("GET /api/profile", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 401 when not authenticated", async () => {
    const app = makeApp(false);
    const res = await request(app).get("/api/profile");
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Unauthorized");
  });

  test("returns 500 when profile query fails", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get("/api/profile");

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to fetch profile");
  });

  test("returns 500 when favorites query fails", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(null, null));
    db.all.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app).get("/api/profile");

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to fetch favorites");
  });

  test("returns profile without picture and empty favorites", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(null, null));
    db.all.mockImplementation((sql, params, cb) => cb(null, []));

    const res = await request(app).get("/api/profile");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ profilePicture: null, favorites: [] });
  });

  test("returns profile picture URL and favorite ids", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { profile_picture: "pic-1.png" })
    );
    db.all.mockImplementation((sql, params, cb) =>
      cb(null, [{ facility_id: 2 }, { facility_id: 5 }])
    );

    const res = await request(app).get("/api/profile");

    expect(res.status).toBe(200);
    expect(res.body.profilePicture).toBe("/data/profile-pictures/pic-1.png");
    expect(res.body.favorites).toEqual([2, 5]);
  });
});

describe("POST /api/profile/picture", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 401 when not authenticated", async () => {
    const app = makeApp(false);
    const res = await request(app)
      .post("/api/profile/picture")
      .attach("picture", PNG_1PX, "a.png");
    expect(res.status).toBe(401);
  });

  test("returns 400 when no file is uploaded", async () => {
    const app = makeApp(true);
    const res = await request(app).post("/api/profile/picture");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("No file uploaded");
  });

  test("saves picture and returns URL when DB succeeds", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(null, null));
    db.run.mockImplementation((sql, params, cb) => cb.call({ changes: 1 }, null));

    const res = await request(app)
      .post("/api/profile/picture")
      .attach("picture", PNG_1PX, "upload-test.png");

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Profile picture updated successfully");
    expect(res.body.profilePicture).toMatch(
      /^\/data\/profile-pictures\/upload-test-\d+\.png$/
    );

    const filename = path.basename(res.body.profilePicture);
    const uploaded = path.join(
      __dirname,
      "../data/profile-pictures",
      filename
    );
    if (fs.existsSync(uploaded)) {
      fs.unlinkSync(uploaded);
    }
  });

  test("returns 500 when reading existing profile fails", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app)
      .post("/api/profile/picture")
      .attach("picture", PNG_1PX, "b.png");

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to update profile picture");
  });

  test("returns 500 when saving profile row fails", async () => {
    const app = makeApp(true);
    db.get.mockImplementation((sql, params, cb) => cb(null, null));
    db.run.mockImplementation((sql, params, cb) => cb(new Error("db")));

    const res = await request(app)
      .post("/api/profile/picture")
      .attach("picture", PNG_1PX, "c.png");

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to save profile picture");
  });
});

describe("POST /api/profile/favorites", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 401 when not authenticated", async () => {
    const app = makeApp(false);
    const res = await request(app)
      .post("/api/profile/favorites")
      .send({ facilityId: 1 });
    expect(res.status).toBe(401);
  });

  test("returns 400 when facilityId is missing", async () => {
    const app = makeApp(true);
    const res = await request(app).post("/api/profile/favorites").send({});
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("facilityId is required");
  });

  test("adds a favorite", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 1 }, null);
    });

    const res = await request(app)
      .post("/api/profile/favorites")
      .send({ facilityId: 3 });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Added to favorites");
    expect(res.body.facilityId).toBe(3);
  });

  test("returns 409 when already in favorites", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 0 }, new Error("SQLITE_CONSTRAINT: UNIQUE constraint failed"));
    });

    const res = await request(app)
      .post("/api/profile/favorites")
      .send({ facilityId: 3 });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Already in favorites");
  });

  test("returns 500 on other insert errors", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 0 }, new Error("other"));
    });

    const res = await request(app)
      .post("/api/profile/favorites")
      .send({ facilityId: 3 });

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to add to favorites");
  });
});

describe("DELETE /api/profile/favorites/:facilityId", () => {
  afterEach(() => jest.clearAllMocks());

  test("returns 401 when not authenticated", async () => {
    const app = makeApp(false);
    const res = await request(app).delete("/api/profile/favorites/1");
    expect(res.status).toBe(401);
  });

  test("returns 404 when no row was deleted", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 0 }, null);
    });

    const res = await request(app).delete("/api/profile/favorites/99");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Favorite not found");
  });

  test("removes a favorite", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 1 }, null);
    });

    const res = await request(app).delete("/api/profile/favorites/2");

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Removed from favorites");
    expect(res.body.facilityId).toBe("2");
  });

  test("returns 500 on delete error", async () => {
    const app = makeApp(true);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call({ changes: 0 }, new Error("db"));
    });

    const res = await request(app).delete("/api/profile/favorites/2");

    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Failed to remove favorite");
  });
});
