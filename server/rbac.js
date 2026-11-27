/**
 * SRS-aligned roles: student, organizer, faculty, admin.
 * Legacy values (user, moderator) are normalized at login/register where needed.
 */

const ROLES = {
  STUDENT: "student",
  ORGANIZER: "organizer",
  FACULTY: "faculty",
  ADMIN: "admin",
};

/** Roles that may create official / school events directly (approved + official type). */
function isScheduleStaff(role) {
  return role === ROLES.ADMIN;
}

/** Roles that may approve, reject (cancel), delete, or reset pending on any event. */
function isStaff(role) {
  return role === ROLES.ADMIN;
}

/** Normalize legacy DB values for comparisons in code paths that see raw role strings. */
function normalizeRole(role) {
  if (role === "user") return ROLES.STUDENT;
  if (role === "moderator") return ROLES.ADMIN;
  return role;
}

/** Roles that can be assigned via admin UI or scripts. */
const ASSIGNABLE_ROLES = [
  ROLES.STUDENT,
  ROLES.ORGANIZER,
  ROLES.FACULTY,
  ROLES.ADMIN,
];

function isAssignableRole(role) {
  return ASSIGNABLE_ROLES.includes(role);
}

module.exports = {
  ROLES,
  ASSIGNABLE_ROLES,
  isAssignableRole,
  isScheduleStaff,
  isStaff,
  normalizeRole,
};
