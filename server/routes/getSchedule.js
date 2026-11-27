const express = require("express");
const router = express.Router();
const db = require("../db");

router.get("/", (req, res) => {
  const { facilityId } = req.query;

  if (!facilityId) {
    return res.status(400).json({ error: "facilityId is required" });
  }

  // DB uses Mon=0 … Sun=6; JS Date.getDay() is Sun=0 … Sat=6
  const dayOfWeek = (new Date().getDay() + 6) % 7;

  db.get(
    `SELECT open_time AS open, close_time AS close
     FROM facility_hours
     WHERE facility_id = ? AND day_of_week = ?`,
    [facilityId, dayOfWeek],
    (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: "No schedule found for today" });
      res.json(row);
    }
  );
});

module.exports = router;