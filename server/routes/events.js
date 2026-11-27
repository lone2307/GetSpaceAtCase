const express = require("express");
const router = express.Router();
const db = require("../db");
const { isScheduleStaff } = require("../rbac");
const { requireStaff } = require("./auth.js");

// Save notification to db and push it to the user via socket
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

// helper to map a DB event row into a consistent JSON shape
function mapEventRow(row) {
  if (!row) return null;
  const userRole =
    row.userRole ??
    row.user_role ??
    row.userrole ??
    null;
  const userName =
    row.userName ??
    row.user_name ??
    row.username ??
    null;
  const inferredType =
    row.eventType ??
    row.event_type ??
    row.eventtype ??
    (userRole === "admin" ? "official" : "user");
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startTime: row.startTime,
    endTime: row.endTime,
    facilityName: row.facilityName,
    facilityId: row.facilityId,
    date: row.date,
    status: row.status,
    userId: row.user_id,
    userName,
    userRole,
    cancelReason: row.cancelReason,
    eventType: inferredType,
  };
}

// GET events: admins see all (for review); others only see approved (public schedule)
router.get("/", (req, res) => {
  const isAdmin = req.user.role === "admin";
  const whereClause = isAdmin ? "" : "WHERE e.status = 'approved'";
  db.all(
    `SELECT 
      e.id, 
      e.title, 
      e.description,
      e.start_time as startTime, 
      e.end_time as endTime,
      f.name as facilityName,
      ef.facility_id as facilityId,
      DATE(e.start_time) as date,
      e.status,
      e.user_id,
      u.name AS userName,
      e.cancel_reason as cancelReason,
      e.event_type as eventType,
      u.role as userRole
    FROM events e
    LEFT JOIN event_facilities ef ON e.id = ef.event_id
    LEFT JOIN facilities f ON ef.facility_id = f.id
    LEFT JOIN users u ON e.user_id = u.id
    ${whereClause}
    ORDER BY e.start_time DESC`,
    [],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }
      res.json(rows.map(mapEventRow));
    }
  );
});

// GET events created by the logged-in user
router.get("/mine", (req, res) => {
  const userId = req.user.id;

  db.all(
    `SELECT 
      e.id,
      e.title,
      e.description,
      e.start_time as startTime,
      e.end_time as endTime,
      e.status,
      e.cancel_reason as cancelReason,
      e.event_type as eventType,
      f.name as facilityName,
      ef.facility_id as facilityId,
      u.role as userRole
     FROM events e
     LEFT JOIN event_facilities ef ON e.id = ef.event_id
     LEFT JOIN facilities f ON ef.facility_id = f.id
     LEFT JOIN users u ON e.user_id = u.id
     WHERE e.user_id = ?
     ORDER BY e.start_time DESC`,
    [userId],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }
      res.json(rows.map(mapEventRow));
    }
  );
});

router.post("/", (req, res) => {
  const { title, startTime, endTime, facilityId, description } = req.body;
  const io = req.app.get("io");
  const userId = req.user.id;
  const role = req.user.role;

  // Basic validation
  if (!title || !startTime || !endTime || !facilityId) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const startMs = new Date(startTime).getTime();
  const endMs = new Date(endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return res.status(400).json({ error: "Invalid start or end time" });
  }
  if (endMs <= startMs) {
    return res.status(400).json({ error: "End time must be after start time" });
  }
  if (!isScheduleStaff(role) && startMs < Date.now()) {
    return res.status(400).json({ error: "Start time cannot be in the past" });
  }

  const staffCreatesOfficial = isScheduleStaff(role);
  const initialStatus = staffCreatesOfficial ? "approved" : "pending";
  const eventType = staffCreatesOfficial ? "official" : "user";

  db.run(
    `INSERT INTO events (title, description, start_time, end_time, status, user_id, event_type)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [title, description, startTime, endTime, initialStatus, userId, eventType],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }

      const eventId = this.lastID;

      db.run(
        `INSERT INTO event_facilities (event_id, facility_id) VALUES (?, ?)`,
        [eventId, facilityId],
        (linkErr) => {
          if (linkErr) console.error("Failed to insert event_facilities:", linkErr);

          if (!staffCreatesOfficial) {
            db.all(
              `SELECT id FROM users WHERE role = 'admin'`,
              [],
              (staffErr, staffUsers) => {
                if (!staffErr && staffUsers) {
                  for (const staff of staffUsers) {
                    createNotification(io, {
                      userId: staff.id,
                      type: "event_created",
                      title: "New Event Request",
                      message: `"${title}" needs review`,
                      data: { eventId, facilityId: Number(facilityId) },
                    });
                  }
                }
              }
            );

            createNotification(io, {
              userId,
              type: "event_request_submitted",
              title: "Request submitted",
              message: `"${title}" was submitted and is pending review.`,
              data: { eventId: Number(eventId), facilityId: Number(facilityId) },
            });

            if (io && typeof io.emit === "function") {
              io.emit("event:statusChanged", {
                eventId: Number(eventId),
                status: initialStatus,
              });
            }

            if (io && typeof io.to === "function") {
              io.to(`facility:${facilityId}`).emit("facility:eventsUpdated", {
                facilityId: Number(facilityId),
              });
            }

            return res.status(201).json({ id: eventId });
          }

          if (io && typeof io.emit === "function") {
            io.emit("event:statusChanged", {
              eventId: Number(eventId),
              status: "approved",
            });
          }

          if (io && typeof io.to === "function") {
            io.to(`facility:${facilityId}`).emit("facility:eventsUpdated", {
              facilityId: Number(facilityId),
            });
          }

          db.get(
            `SELECT name FROM facilities WHERE id = ?`,
            [facilityId],
            (facErr, facRow) => {
              const facilityName = !facErr && facRow ? facRow.name : "this facility";

              const start = new Date(startTime);
              const end = new Date(endTime);
              const dateStr = start.toLocaleDateString();
              const startStr = start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
              const endStr = end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

              const eventMsg = `"${title}" at ${facilityName} on ${dateStr} ${startStr} - ${endStr}`;
              const eventData = { eventId: Number(eventId), facilityId: Number(facilityId) };

              createNotification(io, {
                userId,
                type: "official_event_published",
                title: "Event published",
                message: eventMsg,
                data: eventData,
              });

              db.all(
                `SELECT id FROM users WHERE role IN ('student', 'organizer', 'faculty')`,
                [],
                (errUsers, others) => {
                  if (!errUsers && others) {
                    for (const u of others) {
                      createNotification(io, {
                        userId: u.id,
                        type: "new_event",
                        title: "New Event",
                        message: eventMsg,
                        data: eventData,
                      });
                    }
                  }
                }
              );

              res.status(201).json({ id: eventId });
            }
          );
        }
      );
    }
  );
});

// RSVP to an event
router.post("/:id/attend", (req, res) => {
  const eventId = req.params.id;
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: "Must be logged in to attend events" });
  }

  db.run(
    `INSERT OR IGNORE INTO event_attendees (event_id, user_id) VALUES (?, ?)`,
    [eventId, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
      }

      db.get(
        `SELECT COUNT(*) AS attendeeCount FROM event_attendees WHERE event_id = ?`,
        [eventId],
        (err, row) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ error: err.message });
          }
          res.json({ attendeeCount: row.attendeeCount });
        }
      );
    }
  );
});

// Un-RSVP from an event
router.delete("/:id/attend", (req, res) => {
  const eventId = req.params.id;
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: "Must be logged in" });
  }

  db.run(
    `DELETE FROM event_attendees WHERE event_id = ? AND user_id = ?`,
    [eventId, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
      }

      db.get(
        `SELECT COUNT(*) AS attendeeCount FROM event_attendees WHERE event_id = ?`,
        [eventId],
        (err, row) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ error: err.message });
          }
          res.json({ attendeeCount: row.attendeeCount });
        }
      );
    }
  );
});

// approve an event (admin only)
router.patch("/:id/approve", requireStaff, (req, res) => {
  const eventId = req.params.id;
  const io = req.app.get("io");

  db.run(
    `UPDATE events SET status = 'approved' WHERE id = ?`,
    [eventId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Event not found" });
      }

      db.get(
        `SELECT e.id, e.title, e.description, e.start_time as startTime, e.end_time as endTime,
                f.name as facilityName, DATE(e.start_time) as date, e.status,
                ef.facility_id as facilityId, e.user_id, u.name AS userName, e.cancel_reason as cancelReason,
                e.event_type as eventType, u.role as userRole
         FROM events e
         LEFT JOIN event_facilities ef ON e.id = ef.event_id
         LEFT JOIN facilities f ON ef.facility_id = f.id
         LEFT JOIN users u ON e.user_id = u.id
         WHERE e.id = ?`,
        [eventId],
        (err, row) => {
          if (err) return res.status(500).json({ error: "Database error" });

          const mapped = mapEventRow(row);

          if (io && typeof io.emit === "function") {
            io.emit("event:statusChanged", {
              eventId: Number(eventId),
              status: "approved",
              event: mapped,
            });
          }

          if (row && row.facilityId && io && typeof io.to === "function") {
            io.to(`facility:${row.facilityId}`).emit("facility:eventsUpdated", {
              facilityId: row.facilityId,
            });
          }

          if (row && row.user_id) {
            createNotification(io, {
              userId: row.user_id,
              type: "event_approved",
              title: "Event Request Updated",
              message: `A change was made to your event request "${row.title}" at ${row.facilityName}: Approved.`,
              data: { eventId: Number(eventId), facilityId: row.facilityId },
            });
          }

          const start = new Date(row.startTime);
          const end = new Date(row.endTime);
          const dateStr = start.toLocaleDateString();
          const startStr = start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          const endStr = end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

          db.all(
            `SELECT id FROM users WHERE role IN ('student', 'organizer', 'faculty') AND id != ?`,
            [row.user_id || -1],
            (err, others) => {
              if (!err && others) {
                for (const u of others) {
                  createNotification(io, {
                    userId: u.id,
                    type: "new_event",
                    title: "New Event",
                    message: `"${row.title}" at ${row.facilityName} on ${dateStr} ${startStr} - ${endStr}`,
                    data: { eventId: Number(eventId), facilityId: row.facilityId },
                  });
                }
              }
            }
          );

          res.json(mapped);
        }
      );
    }
  );
});

// cancel / reject an event (admin only)
router.patch("/:id/cancel", requireStaff, (req, res) => {
  const eventId = req.params.id;
  const io = req.app.get("io");
  const cancelReason = req.body.cancelReason || "";

  db.run(
    `UPDATE events SET status = 'cancelled', cancel_reason = ? WHERE id = ?`,
    [cancelReason, eventId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Event not found" });
      }

      db.get(
        `SELECT e.id, e.title, e.description, e.start_time as startTime, e.end_time as endTime,
                f.name as facilityName, DATE(e.start_time) as date, e.status,
                ef.facility_id as facilityId, e.user_id, u.name AS userName, e.cancel_reason as cancelReason,
                e.event_type as eventType, u.role as userRole
         FROM events e
         LEFT JOIN event_facilities ef ON e.id = ef.event_id
         LEFT JOIN facilities f ON ef.facility_id = f.id
         LEFT JOIN users u ON e.user_id = u.id
         WHERE e.id = ?`,
        [eventId],
        (err, row) => {
          if (err) return res.status(500).json({ error: "Database error" });

          const mapped = mapEventRow(row);

          if (io && typeof io.emit === "function") {
            io.emit("event:statusChanged", {
              eventId: Number(eventId),
              status: "cancelled",
              event: mapped,
            });
          }

          if (row && row.facilityId && io && typeof io.to === "function") {
            io.to(`facility:${row.facilityId}`).emit("facility:eventsUpdated", {
              facilityId: row.facilityId,
            });
          }

          if (row && row.user_id) {
            const reasonSuffix = cancelReason ? `. Reason: ${cancelReason}` : "";
            createNotification(io, {
              userId: row.user_id,
              type: "event_cancelled",
              title: "Event Request Updated",
              message: `A change was made to your event request "${row.title}" at ${row.facilityName}: Cancelled${reasonSuffix}`,
              data: { eventId: Number(eventId), facilityId: row.facilityId, cancelReason },
            });
          }

          res.json(mapped);
        }
      );
    }
  );
});

// delete an event (admin only)
router.delete("/:id", requireStaff, (req, res) => {
  const eventId = req.params.id;
  const io = req.app.get("io");

  db.get(
    `SELECT e.id, e.title, e.description, e.start_time as startTime, e.end_time as endTime,
            f.name as facilityName, DATE(e.start_time) as date, e.status,
            ef.facility_id as facilityId, e.user_id
     FROM events e
     LEFT JOIN event_facilities ef ON e.id = ef.event_id
     LEFT JOIN facilities f ON ef.facility_id = f.id
     WHERE e.id = ?`,
    [eventId],
    (lookupErr, row) => {
      if (lookupErr) {
        console.error(lookupErr);
        return res.status(500).json({ error: "Database error" });
      }
      if (!row) {
        return res.status(404).json({ error: "Event not found" });
      }

      db.run(
        `DELETE FROM events WHERE id = ?`,
        [eventId],
        function (delErr) {
          if (delErr) {
            console.error(delErr);
            return res.status(500).json({ error: "Database error" });
          }

          if (io && typeof io.emit === "function") {
            io.emit("event:statusChanged", {
              eventId: Number(eventId),
              status: "deleted",
            });
          }

          if (row.facilityId && io && typeof io.to === "function") {
            io.to(`facility:${row.facilityId}`).emit("facility:eventsUpdated", {
              facilityId: row.facilityId,
            });
          }

          if (row.user_id) {
            createNotification(io, {
              userId: row.user_id,
              type: "event_deleted",
              title: "Event Request Updated",
              message: `A change was made to your event request "${row.title}" at ${row.facilityName}: Removed by an administrator.`,
              data: { eventId: Number(eventId), facilityId: row.facilityId },
            });
          }

          return res.json({ success: true });
        }
      );
    }
  );
});

// mark event back to pending (admin only)
router.patch("/:id/pending", requireStaff, (req, res) => {
  const eventId = req.params.id;
  const io = req.app.get("io");

  db.run(
    `UPDATE events SET status = 'pending', cancel_reason = NULL WHERE id = ?`,
    [eventId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: "Event not found" });
      }

      db.get(
        `SELECT e.id, e.title, e.description, e.start_time as startTime, e.end_time as endTime,
                f.name as facilityName, DATE(e.start_time) as date, e.status,
                ef.facility_id as facilityId, e.user_id, u.name AS userName,
                e.cancel_reason as cancelReason, e.event_type as eventType, u.role as userRole
         FROM events e
         LEFT JOIN event_facilities ef ON e.id = ef.event_id
         LEFT JOIN facilities f ON ef.facility_id = f.id
         LEFT JOIN users u ON e.user_id = u.id
         WHERE e.id = ?`,
        [eventId],
        (lookupErr, row) => {
          if (lookupErr) return res.status(500).json({ error: "Database error" });

          const mapped = mapEventRow(row);

          if (io && typeof io.emit === "function") {
            io.emit("event:statusChanged", {
              eventId: Number(eventId),
              status: "pending",
              event: mapped,
            });
          }

          if (row && row.facilityId && io && typeof io.to === "function") {
            io.to(`facility:${row.facilityId}`).emit("facility:eventsUpdated", {
              facilityId: row.facilityId,
            });
          }

          if (row && row.user_id) {
            createNotification(io, {
              userId: row.user_id,
              type: "event_pending",
              title: "Event Request Updated",
              message: `A change was made to your event request "${row.title}" at ${row.facilityName}: Marked as pending for review.`,
              data: { eventId: Number(eventId), facilityId: row.facilityId },
            });
          }

          return res.json(mapped);
        }
      );
    }
  );
});

module.exports = router;