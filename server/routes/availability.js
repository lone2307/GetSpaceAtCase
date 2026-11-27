const express = require("express");
const router = express.Router();
const db = require("../db");

// GET /api/availability?facilityId=1&date=YYYY-MM-DD
router.get("/", (req, res) => {
  const { facilityId, date } = req.query;

  if (!facilityId || !date) {
    return res.status(400).json({ error: "facilityId and date are required" });
  }

  const dayOfWeek = new Date(date).getDay();

  // get facility hours for that day
  db.get(
    `SELECT open_time as open, close_time as close
     FROM facility_hours
     WHERE facility_id = ? AND day_of_week = ?`,
    [facilityId, dayOfWeek],
    (hoursErr, hoursRow) => {
      if (hoursErr) return res.status(500).json({ error: "Database error" });
      if (!hoursRow) return res.status(404).json({ error: "No hours configured" });

      const open = hoursRow.open;   // "HH:MM"
      const close = hoursRow.close; // "HH:MM"

      // fetch approved events on that date
      db.all(
        `SELECT e.start_time as startTime, e.end_time as endTime
         FROM events e
         JOIN event_facilities ef ON e.id = ef.event_id
         WHERE ef.facility_id = ?
           AND e.status = 'approved'
           AND DATE(e.start_time) = ? 
         ORDER BY e.start_time ASC`,
        [facilityId, date],
        (evErr, rows) => {
          if (evErr) return res.status(500).json({ error: "Database error" });

          // build free slots from open/close minus event intervals
          const dayPrefix = date; // YYYY-MM-DD

          function toMinutes(hm) {
            const [h, m] = hm.split(":").map(Number);
            return h * 60 + m;
          }

          const openMins = toMinutes(open);
          const closeMins = toMinutes(close);

          const events = rows
            .map((r) => ({
              startMins: new Date(r.startTime).getHours() * 60 + new Date(r.startTime).getMinutes(),
              endMins: new Date(r.endTime).getHours() * 60 + new Date(r.endTime).getMinutes(),
            }))
            .filter((e) => e.endMins > openMins && e.startMins < closeMins)
            .sort((a, b) => a.startMins - b.startMins);

          const free = [];
          let cursor = openMins;

          for (const e of events) {
            const s = Math.max(e.startMins, openMins);
            const eM = Math.min(e.endMins, closeMins);
            if (s > cursor) {
              free.push({ startMins: cursor, endMins: s });
            }
            cursor = Math.max(cursor, eM);
          }

          if (cursor < closeMins) {
            free.push({ startMins: cursor, endMins: closeMins });
          }

          function toIso(minutes) {
            const h = Math.floor(minutes / 60);
            const m = minutes % 60;
            const hh = String(h).padStart(2, "0");
            const mm = String(m).padStart(2, "0");
            // interpret as local time; clients can format as needed
            return `${dayPrefix}T${hh}:${mm}:00`;
          }

          const response = free.map((slot) => ({
            start: toIso(slot.startMins),
            end: toIso(slot.endMins),
          }));

          res.json(response);
        }
      );
    }
  );
});

module.exports = router;

