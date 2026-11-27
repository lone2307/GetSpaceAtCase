const express = require("express");
const db = require("../db");

function createNotification(io, { userId, type, title, message, data }) {
  db.run(
    `INSERT INTO notifications (user_id, type, title, message, data) VALUES (?, ?, ?, ?, ?)`,
    [userId, type, title, message, JSON.stringify(data || {})],
    function (err) {
      if (err) return console.error("Failed to create notification:", err);
      const notification = {
        id: this.lastID,
        user_id: userId,
        type,
        title,
        message,
        data: data || {},
        read: 0,
        created_at: new Date().toISOString(),
      };
      if (io && typeof io.to === "function") {
        io.to(`user:${userId}`).emit("notification:new", notification);
      }
    }
  );
}

function notifyAllAdmins(io, payload) {
  db.all(
    `SELECT id FROM users WHERE role IN ('admin', 'moderator')`,
    [],
    (err, rows) => {
      if (err) return console.error("Failed to list admins:", err);
      const admins = Array.isArray(rows) ? rows : [];
      admins.forEach((row) => {
        createNotification(io, { userId: row.id, ...payload });
      });
    }
  );
}

const facultyRouter = express.Router();
const adminRouter = express.Router();

/**
 * POST /api/faculty/conflict-reports
 * body: { summary, details, facilityId?: number|null, eventId?: number|null }
 */
facultyRouter.post("/", (req, res) => {
  const io = req.app.get("io");
  const { summary, details, facilityId, eventId } = req.body || {};
  const s = typeof summary === "string" ? summary.trim() : "";
  const d = typeof details === "string" ? details.trim() : "";
  if (!s || s.length > 200) {
    return res.status(400).json({ message: "Summary is required (max 200 characters)" });
  }
  if (!d || d.length > 5000) {
    return res.status(400).json({ message: "Details are required (max 5000 characters)" });
  }

  let fid =
    facilityId === undefined || facilityId === null || facilityId === ""
      ? null
      : Number(facilityId);
  let eid =
    eventId === undefined || eventId === null || eventId === "" ? null : Number(eventId);
  if (fid !== null && Number.isNaN(fid)) {
    return res.status(400).json({ message: "Invalid facility" });
  }
  if (eid !== null && Number.isNaN(eid)) {
    return res.status(400).json({ message: "Invalid event" });
  }

  function doInsert() {
    db.run(
      `INSERT INTO facility_conflict_reports (reporter_id, facility_id, event_id, summary, details) VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, fid, eid, s, d],
      function (insertErr) {
        if (insertErr) {
          return res.status(500).json({ message: "Failed to save report" });
        }
        const reportId = this.lastID;

        // Live update for the submitting faculty client (instant, before HTTP response finishes)
        if (io && typeof io.to === "function") {
          io.to(`user:${req.user.id}`).emit("faculty:conflictSubmitted", {
            reportId,
            summary: s,
          });
        }

        db.get("SELECT name FROM users WHERE id = ?", [req.user.id], (uErr, urow) => {
          const name = !uErr && urow?.name ? urow.name : "Faculty";
          notifyAllAdmins(io, {
            type: "conflict_report",
            title: "Schedule Conflict Reported",
            message: `${name}: ${s}`,
            data: { reportId, facilityId: fid, eventId: eid },
          });
          // Persist + push in-app notification so the bell updates live for faculty
          createNotification(io, {
            userId: req.user.id,
            type: "conflict_report_received",
            title: "Conflict report received",
            message: "Your report was submitted. Administrators have been notified.",
            data: { reportId },
          });
          res.status(201).json({ id: reportId, message: "Report submitted" });
        });
      }
    );
  }

  function afterFacility() {
    if (eid != null) {
      db.get("SELECT id FROM events WHERE id = ?", [eid], (evErr, evRow) => {
        if (evErr || !evRow) {
          return res.status(400).json({ message: "Event not found" });
        }
        doInsert();
      });
    } else {
      doInsert();
    }
  }

  if (fid != null) {
    db.get("SELECT id FROM facilities WHERE id = ?", [fid], (fErr, fRow) => {
      if (fErr || !fRow) {
        return res.status(400).json({ message: "Facility not found" });
      }
      afterFacility();
    });
  } else {
    afterFacility();
  }
});

/**
 * GET /api/admin/conflict-reports
 */
adminRouter.get("/", (req, res) => {
  db.all(
    `SELECT r.id, r.reporter_id, r.facility_id, r.event_id, r.summary, r.details, r.created_at,
            u.name AS reporterName, u.email AS reporterEmail,
            f.name AS facilityName
     FROM facility_conflict_reports r
     JOIN users u ON u.id = r.reporter_id
     LEFT JOIN facilities f ON f.id = r.facility_id
     ORDER BY r.created_at DESC
     LIMIT 200`,
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "Database error" });
      res.json(Array.isArray(rows) ? rows : []);
    }
  );
});

module.exports = { facultyRouter, adminRouter };
