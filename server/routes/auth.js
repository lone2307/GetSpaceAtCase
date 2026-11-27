const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { ROLES, normalizeRole, isStaff } = require("../rbac");
const { getJwtSecret } = require("../config/jwtSecret");

const JWT_SECRET = getJwtSecret();

function normalizeRoleForToken(role) {
  const n = normalizeRole(role);
  return n || role;
}

const router = express.Router();

/** CWRU NetID email — registration is limited to this domain (SI-3 interim). */
function isCaseEduEmail(email) {
  const normalized = String(email).trim().toLowerCase();
  return normalized.endsWith("@case.edu");
}

/**
 * POST /api/auth/register
 * body: { email, password, name }
 */
router.post("/register", (req, res) => {
  // Get detail for request
  const { email, password, name } = req.body || {};

  // Check missing value
  if (!email || !password || !name) {
    return res.status(400).json({ message: "Email, password, and name are required" });
  }

  if (!isCaseEduEmail(email)) {
    return res.status(400).json({
      message: "Registration is limited to CWRU email addresses (@case.edu).",
    });
  }

  // Hash password with bcrypt
  bcrypt.hash(password, 10, (err, password_hash) => {
    if (err) {
      return res.status(500).json({ message: "Failed to hash password" });
    }

    // Save info to db
    db.run(
      "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)",
      [email.trim().toLowerCase(), password_hash, name.trim(), ROLES.STUDENT],
      function (runErr) {
        // Handle collision
        if (runErr) {
          if (runErr.message.includes("UNIQUE")) {
            return res.status(409).json({ message: "Email already registered" });
          }
          return res.status(500).json({ message: "Registration failed" });
        }
        const user = {
          id: this.lastID,
          email: email.trim().toLowerCase(),
          name: name.trim(),
          role: ROLES.STUDENT,
        };
        const token = jwt.sign(
          { userId: user.id, email: user.email, role: user.role },
          JWT_SECRET,
          { expiresIn: "7d" }
        );
        res.status(201).json({ token, user });
      }
    );
  });
});

/**
 * POST /api/auth/login
 * body: { email, password }
 */
router.post("/login", (req, res) => {
  // Get detail from request
  const { email, password } = req.body || {};

  // Check missing value
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }
  const normalizedEmail = email.trim().toLowerCase();

  // Fetch data from db
  db.get("SELECT id, email, password_hash, name, role FROM users WHERE email = ?", [normalizedEmail], (err, row) => {
    if (err) {
      return res.status(500).json({ message: "Login failed" });
    }
    if (!row) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Hashing and compare hashed password
    bcrypt.compare(password, row.password_hash, (compareErr, match) => {
      if (compareErr || !match) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      const user = {
        id: row.id,
        email: row.email,
        name: row.name,
        role: normalizeRoleForToken(row.role),
      };
      const token = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: "7d" }
      );
      res.json({ token, user });
    });
  });
});

/**
 * Auth middleware: require valid JWT.
 * Sets req.user = { id, email, role }.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return res.status(401).json({ message: "Not logged in" });
  }
  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({ message: "Not logged in" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: payload.userId,
      email: payload.email,
      role: normalizeRoleForToken(payload.role),
    };
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

/**
 * Use after requireAuth. Returns 403 if req.user.role !== role.
 */
function requireRole(role) {
  return (req, res, next) => {
    if (req.user && req.user.role === role) {
      return next();
    }
    return res.status(403).json({ message: "Forbidden" });
  };
}


function optionalAuth(req, res, next) {
  const authHeader = req.headers["x-authorization"] || req.headers["X-Authorization"];
  if (!authHeader) {
    req.user = null;
    return next();
  }
  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(parts[1], JWT_SECRET);
    req.user = {
      id: payload.userId,
      email: payload.email,
      role: normalizeRoleForToken(payload.role),
    };
  } catch {
    req.user = null;
  }
  next();
}

/** After requireAuth: only administrator (schedule staff). */
function requireStaff(req, res, next) {
  if (req.user && isStaff(req.user.role)) {
    return next();
  }
  return res.status(403).json({ message: "Forbidden" });
}

/** After requireAuth: only faculty. */
function requireFaculty(req, res, next) {
  if (req.user && req.user.role === ROLES.FACULTY) {
    return next();
  }
  return res.status(403).json({ message: "Forbidden" });
}

module.exports = router;
module.exports.requireAuth = requireAuth;
module.exports.requireRole = requireRole;
module.exports.requireStaff = requireStaff;
module.exports.requireFaculty = requireFaculty;
module.exports.optionalAuth = optionalAuth;