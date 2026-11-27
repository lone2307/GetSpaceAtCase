const express = require('express');
const router = express.Router();
const db = require('../db.js');

const WINDOW_SQL = `datetime(reported_at) >= datetime('now', '-1 hour')`;

function reportedAtToIso(reportedAtStr) {
  if (!reportedAtStr) return null;
  const d = new Date(String(reportedAtStr).replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function rowToPayload(row) {
  const cnt = row?.cnt ?? 0;
  if (!cnt) {
    return { averageLevel: null, reportCount: 0, latestReportedAt: null };
  }
  const avg =
    row.avg_level != null ? Math.round(Number(row.avg_level) * 10) / 10 : null;
  return {
    averageLevel: avg,
    reportCount: cnt,
    latestReportedAt: reportedAtToIso(row.latest),
  };
}

function fetchHourlyAggregate(facilityId, cb) {
  db.get(
    `SELECT AVG(level) AS avg_level, COUNT(*) AS cnt, MAX(reported_at) AS latest
     FROM   facility_busy_reports
     WHERE  facility_id = ?
       AND  ${WINDOW_SQL}`,
    [facilityId],
    cb
  );
}

// GET /api/busy-status/:id — average of all reports in the last hour
router.get('/:id', (req, res) => {
  const facilityId = Number(req.params.id);

  fetchHourlyAggregate(facilityId, (err, row) => {
    if (err) {
      console.error('Error fetching busy status:', err);
      return res.status(500).json({ error: 'Failed to fetch busy status' });
    }
    return res.json(rowToPayload(row));
  });
});

// POST /api/busy-status/:id — submit a 1–5 busyness level (rolled into the same 1-hour window)
router.post('/:id', (req, res) => {
  const facilityId = Number(req.params.id);
  const level = Number(req.body?.level);

  if (!Number.isInteger(level) || level < 1 || level > 5) {
    return res.status(400).json({ error: 'level must be an integer from 1 to 5' });
  }

  const reportedAtIso = new Date().toISOString();

  db.run(
    `INSERT INTO facility_busy_reports (facility_id, level) VALUES (?, ?)`,
    [facilityId, level],
    function onInsert(err) {
      if (err) {
        console.error('Error inserting busy report:', err);
        return res.status(500).json({ error: 'Failed to save busy status' });
      }
      fetchHourlyAggregate(facilityId, (err2, row) => {
        const agg = err2 ? null : rowToPayload(row);
        return res.status(201).json({
          level,
          reportedAt: reportedAtIso,
          averageLevel: agg?.averageLevel ?? level,
          reportCount: agg?.reportCount ?? 1,
          latestReportedAt: agg?.latestReportedAt ?? reportedAtIso,
        });
      });
    }
  );
});

module.exports = router;
