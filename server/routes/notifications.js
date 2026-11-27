const express = require("express");
const router = express.Router();
const db = require("../db");

/**
 * GET /api/notifications
 * Get all notifications for logged in user
 */
router.get("/", (req, res) => {
  db.all(
    `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ error: "Database error" });
      res.json(rows);
    }
  );
});

// Get unread count
router.get("/unread-count", (req, res) => {
  db.get(
    `SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND read = 0`,
    [req.user.id],
    (err, row) => {
      if (err) return res.status(500).json({ error: "Database error" });
      res.json({ count: row?.count ?? 0 });
    }
  );
});

// Mark one notification as read
router.patch("/:id/read", (req, res) => {
  db.run(
    `UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?`,
    [req.params.id, req.user.id],
    function (err) {
      if (err) return res.status(500).json({ error: "Database error" });
      res.json({ success: true });
    }
  );
});

// Mark all as read
router.patch("/read-all", (req, res) => {
  db.run(
    `UPDATE notifications SET read = 1 WHERE user_id = ?`,
    [req.user.id],
    function (err) {
      if (err) return res.status(500).json({ error: "Database error" });
      res.json({ success: true, updated: this.changes });
    }
  );
});

module.exports = router;
