#!/usr/bin/env node
/**
 * Set a user's role by email (for automation or recovery).
 * Usage: node server/scripts/setUserRole.js <email> <student|organizer|faculty|admin>
 * Run from repo root: node server/scripts/setUserRole.js ...
 */
const path = require("path");

// Load db from server root
const db = require(path.join(__dirname, "..", "db.js"));
const { ASSIGNABLE_ROLES, isAssignableRole } = require(path.join(__dirname, "..", "rbac.js"));

const email = (process.argv[2] || "").trim().toLowerCase();
const role = (process.argv[3] || "").trim();

if (!email || !role || !isAssignableRole(role)) {
  console.error(
    "Usage: node server/scripts/setUserRole.js <email> <" + ASSIGNABLE_ROLES.join("|") + ">"
  );
  process.exit(1);
}

db.run(
  "UPDATE users SET role = ? WHERE email = ?",
  [role, email],
  function (err) {
    if (err) {
      console.error(err.message);
      process.exit(1);
    }
    if (this.changes === 0) {
      console.error("No user found with email:", email);
      process.exit(1);
    }
    console.log("OK:", email, "->", role);
    db.close((closeErr) => {
      if (closeErr) console.error(closeErr);
      process.exit(0);
    });
  }
);
