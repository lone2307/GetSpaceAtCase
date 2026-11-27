const express = require("express");
const router = express.Router();
const db = require("../db");

// GET /api/slots?facilityId=1&date=YYYY-MM-DD&slotMinutes=60
router.get("/", (req, res) => {
  const { facilityId, date, slotMinutes } = req.query;

  if (!facilityId || !date) {
    return res.status(400).json({ error: "facilityId and date are required" });
  }

  const slotLength = Number(slotMinutes) || 60; // minutes
  const dayOfWeek = new Date(date).getDay();

  db.get(
    `SELECT open_time as open, close_time as close
     FROM facility_hours
     WHERE facility_id = ? AND day_of_week = ?`,
    [facilityId, dayOfWeek],
    (hoursErr, hoursRow) => {
      if (hoursErr) return res.status(500).json({ error: "Database error" });
      if (!hoursRow) return res.status(404).json({ error: "No hours configured" });

      const open = hoursRow.open; // "HH:MM"
      const close = hoursRow.close;

      function toMinutes(hm) {
        const [h, m] = hm.split(":").map(Number);
        return h * 60 + m;
      }

      const openMins = toMinutes(open);
      const closeMins = toMinutes(close);

      if (closeMins <= openMins) {
        return res.json([]);
      }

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

          const approvedEvents = rows.map((r) => ({
            startMins:
              new Date(r.startTime).getHours() * 60 +
              new Date(r.startTime).getMinutes(),
            endMins:
              new Date(r.endTime).getHours() * 60 +
              new Date(r.endTime).getMinutes(),
          }));

          function toIso(minutes) {
            const h = Math.floor(minutes / 60);
            const m = minutes % 60;
            const hh = String(h).padStart(2, "0");
            const mm = String(m).padStart(2, "0");
            return `${date}T${hh}:${mm}:00`;
          }

          const slots = [];
          for (
            let start = openMins;
            start + slotLength <= closeMins;
            start += slotLength
          ) {
            const end = start + slotLength;
            const approvedCount = approvedEvents.filter(
              (ev) => ev.startMins < end && ev.endMins > start
            ).length;

            slots.push({
              start: toIso(start),
              end: toIso(end),
              approvedCount,
            });
          }

          res.json(slots);
        }
      );
    }
  );
});

module.exports = router;

