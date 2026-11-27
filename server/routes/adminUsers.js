const express = require("express");
const db = require("../db");
const { ASSIGNABLE_ROLES, isAssignableRole, normalizeRole } = require("../rbac");

const router = express.Router();

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

const SORT_COLUMNS = {
  email: "email COLLATE NOCASE",
  name: "name COLLATE NOCASE",
  role: "role COLLATE NOCASE",
};

/** Express may give a string or string[] for repeated keys. */
function firstQueryString(val) {
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val) && val.length > 0) return String(val[0]).trim();
  return "";
}

/**
 * GET /api/admin/users
 * Query: page (default 1), limit (default 25, max 100), q (search email/name),
 *        role (all | student | organizer | faculty | admin),
 *        sort (email | name | role, default email), order (asc | desc, default asc)
 * Response: { users, total, page, limit, totalPages }
 */
router.get("/", (req, res) => {
  const page = Math.max(1, parseInt(firstQueryString(req.query.page), 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(firstQueryString(req.query.limit), 10) || DEFAULT_LIMIT));
  const offset = (page - 1) * limit;
  const q = firstQueryString(req.query.q);
  let roleFilter = firstQueryString(req.query.role) || "all";
  if (roleFilter === "") roleFilter = "all";
  const sortParam = firstQueryString(req.query.sort);
  const sortKey = SORT_COLUMNS[sortParam] ? sortParam : "email";
  const order = String(firstQueryString(req.query.order) || "asc").toLowerCase() === "desc" ? "DESC" : "ASC";
  const orderBy = `${SORT_COLUMNS[sortKey]} ${order}`;

  const conditions = [];
  const params = [];

  if (q.length > 0) {
    const like = `%${q.toLowerCase()}%`;
    conditions.push("(LOWER(email) LIKE ? OR LOWER(name) LIKE ?)");
    params.push(like, like);
  }

  if (roleFilter !== "all" && ASSIGNABLE_ROLES.includes(roleFilter)) {
    if (roleFilter === "student") {
      conditions.push("(role IN ('student', 'user'))");
    } else {
      conditions.push("role = ?");
      params.push(roleFilter);
    }
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const countSql = `SELECT COUNT(*) AS c FROM users ${whereSql}`;

  db.get(countSql, params, (countErr, countRow) => {
    if (countErr) {
      console.error(countErr);
      return res.status(500).json({ message: "Failed to list users" });
    }

    const total = Math.max(0, Number(countRow?.c) || 0);
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    const listSql = `SELECT id, email, name, role FROM users ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
    const listParams = [...params, limit, offset];

    db.all(listSql, listParams, (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Failed to list users" });
      }
      const users = (rows || []).map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        role: normalizeRole(r.role) || r.role,
      }));
      res.json({
        users,
        total,
        page,
        limit,
        totalPages,
      });
    });
  });
});

/**
 * PATCH /api/admin/users/:id
 * body: { role: "student" | "organizer" | "faculty" | "admin" }
 */
router.patch("/:id", (req, res) => {
  const userId = Number(req.params.id);
  const newRole = typeof req.body?.role === "string" ? req.body.role.trim() : "";

  if (!Number.isFinite(userId) || userId < 1) {
    return res.status(400).json({ message: "Invalid user id" });
  }
  if (!isAssignableRole(newRole)) {
    return res.status(400).json({
      message: `Invalid role. Must be one of: ${ASSIGNABLE_ROLES.join(", ")}`,
    });
  }

  db.get("SELECT id, role FROM users WHERE id = ?", [userId], (err, row) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Database error" });
    }
    if (!row) {
      return res.status(404).json({ message: "User not found" });
    }

    const currentRole = normalizeRole(row.role) || row.role;

    if (req.user.id === userId && newRole !== "admin") {
      return res.status(403).json({
        message: "You cannot remove your own administrator role",
      });
    }

    function applyUpdate() {
      db.run("UPDATE users SET role = ? WHERE id = ?", [newRole, userId], function (updErr) {
        if (updErr) {
          console.error(updErr);
          return res.status(500).json({ message: "Failed to update role" });
        }
        if (this.changes === 0) {
          return res.status(404).json({ message: "User not found" });
        }
        db.get(
          "SELECT id, email, name, role FROM users WHERE id = ?",
          [userId],
          (gErr, u) => {
            if (gErr || !u) {
              return res.json({ user: { id: userId, role: newRole } });
            }
            res.json({
              user: {
                id: u.id,
                email: u.email,
                name: u.name,
                role: normalizeRole(u.role) || u.role,
              },
            });
          }
        );
      });
    }

    if (currentRole === "admin" && newRole !== "admin") {
      db.get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'", [], (cErr, cRow) => {
        if (cErr) {
          console.error(cErr);
          return res.status(500).json({ message: "Database error" });
        }
        if (cRow && cRow.c <= 1) {
          return res.status(400).json({
            message: "Cannot remove the last administrator",
          });
        }
        applyUpdate();
      });
    } else {
      applyUpdate();
    }
  });
});

module.exports = router;
