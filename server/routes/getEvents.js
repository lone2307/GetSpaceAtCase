const express = require("express");
const router = express.Router();
const db = require("../db");
const { optionalAuth } = require("../routes/auth.js");

// Get events for a facility
router.get("/", optionalAuth, (req, res) => {
  const { facilityId } = req.query;

  if (!facilityId) {
    return res.status(400).json({ error: "facilityId required" });
  }

  const userIdForRsvp = req.user?.id ?? -1;

  db.all(
    `
    SELECT
      e.*,
      (SELECT COUNT(*) FROM event_attendees ea WHERE ea.event_id = e.id) AS attendeeCount,
      CASE WHEN (
        SELECT COUNT(*) FROM event_attendees ea2
        WHERE ea2.event_id = e.id AND ea2.user_id = ?
      ) > 0 THEN 1 ELSE 0 END AS isAttending
    FROM events e
    JOIN event_facilities ef
      ON e.id = ef.event_id
    WHERE ef.facility_id = ?
    AND e.status = 'approved'
    ORDER BY e.start_time ASC
    `,
    [userIdForRsvp, facilityId],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
      }

      res.json(rows);
    }
  );
});

module.exports = router;