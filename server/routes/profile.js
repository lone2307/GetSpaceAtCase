const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const db = require("../db");

const router = express.Router();

// Configure multer for image uploads
const uploadDir = path.join(__dirname, "../data/profile-pictures");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Set up storage with custom filename and extension
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate filename with timestamp and extension
    // Replace spaces and special characters to avoid URL encoding issues
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext)
      .replace(/\s+/g, '-')  // Replace spaces with hyphens
      .replace(/[^a-zA-Z0-9-]/g, ''); // Remove other special characters
    const timestamp = Date.now();
    const uniqueName = `${name}-${timestamp}${ext}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    // Only accept image files
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

/**
 * GET /api/profile
 * Get user profile data including profile picture and favorite facilities
 * Requires authentication (userId from token)
 */
router.get("/", (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // Get profile picture
  db.get(
    "SELECT profile_picture FROM user_profiles WHERE user_id = ?",
    [userId],
    (err, profileRow) => {
      if (err) {
        return res.status(500).json({ message: "Failed to fetch profile" });
      }

      // Get favorite facilities
      db.all(
        "SELECT facility_id FROM favorite_facilities WHERE user_id = ? ORDER BY created_at DESC",
        [userId],
        (err, favoritesRows) => {
          if (err) {
            return res.status(500).json({ message: "Failed to fetch favorites" });
          }

          let profilePicture = null;
          if (profileRow?.profile_picture) {
            // Filename is already safe, no need for URL encoding
            profilePicture = `/data/profile-pictures/${profileRow.profile_picture}`;
          }
          const favorites = favoritesRows ? favoritesRows.map((row) => row.facility_id) : [];

          res.json({
            profilePicture,
            favorites,
          });
        }
      );
    }
  );
});

/**
 * POST /api/profile/picture
 * Upload user profile picture
 * Requires authentication
 */
router.post("/picture", upload.single("picture"), (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    // Clean up uploaded file
    if (req.file) {
      fs.unlinkSync(req.file.path);
    }
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded" });
  }

  // Get the old profile picture path to delete it
  db.get(
    "SELECT profile_picture FROM user_profiles WHERE user_id = ?",
    [userId],
    (err, row) => {
      if (err) {
        fs.unlinkSync(req.file.path);
        return res.status(500).json({ message: "Failed to update profile picture" });
      }

      // Delete old picture if it exists
      if (row?.profile_picture) {
        // Extract filename from the stored path
        const oldFilename = row.profile_picture.split('/').pop();
        const oldPath = path.join(uploadDir, oldFilename);
        if (fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch (e) {
            console.error("Failed to delete old profile picture:", e);
          }
        }
      }

      // Store filename only in database, construct proper path when needed
      const picturePath = req.file.filename;

      // Update or insert profile picture path
      db.run(
        `INSERT INTO user_profiles (user_id, profile_picture, updated_at) 
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id) DO UPDATE SET profile_picture = ?, updated_at = CURRENT_TIMESTAMP`,
        [userId, picturePath, picturePath],
        (err) => {
          if (err) {
            fs.unlinkSync(req.file.path);
            return res.status(500).json({ message: "Failed to save profile picture" });
          }

          // Return the full URL path to frontend
          const fullPath = `/data/profile-pictures/${picturePath}`;
          console.log('Saved profile picture:', { userId, filename: picturePath, fullPath });
          res.json({
            message: "Profile picture updated successfully",
            profilePicture: fullPath,
          });
        }
      );
    }
  );
});

/**
 * POST /api/profile/favorites
 * Add a facility to user's favorites
 * Body: { facilityId }
 * Requires authentication
 */
router.post("/favorites", (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const { facilityId } = req.body;
  if (!facilityId) {
    return res.status(400).json({ message: "facilityId is required" });
  }

  db.run(
    "INSERT INTO favorite_facilities (user_id, facility_id) VALUES (?, ?)",
    [userId, facilityId],
    function (err) {
      if (err) {
        if (err.message.includes("UNIQUE")) {
          return res.status(409).json({ message: "Already in favorites" });
        }
        return res.status(500).json({ message: "Failed to add to favorites" });
      }

      res.json({
        message: "Added to favorites",
        facilityId,
      });
    }
  );
});

/**
 * DELETE /api/profile/favorites/:facilityId
 * Remove a facility from user's favorites
 * Requires authentication
 */
router.delete("/favorites/:facilityId", (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const { facilityId } = req.params;
  if (!facilityId) {
    return res.status(400).json({ message: "facilityId is required" });
  }

  db.run(
    "DELETE FROM favorite_facilities WHERE user_id = ? AND facility_id = ?",
    [userId, facilityId],
    function (err) {
      if (err) {
        return res.status(500).json({ message: "Failed to remove favorite" });
      }

      if (this.changes === 0) {
        return res.status(404).json({ message: "Favorite not found" });
      }

      res.json({
        message: "Removed from favorites",
        facilityId,
      });
    }
  );
});

module.exports = router;
