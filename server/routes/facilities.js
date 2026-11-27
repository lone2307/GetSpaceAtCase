const express = require("express");
const db = require("../db");
const router = express.Router();


router.get("/", async(req, res) => {
  db.all("SELECT * FROM facilities", [], (err, rows) => {
    if (err) {
      console.error(err);
      res.status(500).json({ error: "Database error" });
      return;
    }
    res.json(rows);
  });
});


module.exports = router;