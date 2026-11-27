const path = require("path");
const fs = require("fs");
const sqlite3 = require("sqlite3").verbose();

const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, "database.db");
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
  if (err) {
    console.error("Failed to connect to database:", err);
    return;
  }
  console.log("Connected to SQLite database");
});


db.run(
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student'
  )`,
  (err) => {
    if (err) console.error("Failed to create users table:", err);
    else {
      db.run(
        `UPDATE users SET role = 'student' WHERE role = 'user'`,
        (e) => {
          if (e) console.error("Failed to migrate user roles:", e);
        }
      );
      db.run(
        `UPDATE users SET role = 'admin' WHERE role = 'moderator'`,
        (e) => {
          if (e) console.error("Failed to migrate moderator roles:", e);
        }
      );
    }
  }
);

db.run(
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
  )`,
  (err) => {
    if (err) {
      console.error("Failed to create events table:", err);
      return;
    }
    db.all("PRAGMA table_info(events)", (err, rows) => {
      if (err) {
        console.error("Failed to read events table info:", err);
        return;
      }
      const hasStatus = Array.isArray(rows) && rows.some((r) => r.name === "status");
      if (!hasStatus) {
        db.run(`ALTER TABLE events ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'`, (err) => {
          if (err) console.error("Failed to add status column:", err);
        });
      }
      // add user_id so we know who created the event
      const hasUserId = Array.isArray(rows) && rows.some((r) => r.name === "user_id");
      if (!hasUserId) {
        db.run(`ALTER TABLE events ADD COLUMN user_id INTEGER REFERENCES users(id)`, (err) => {
          if (err) console.error("Failed to add user_id column:", err);
        });
      }
      const hasCancelReason = Array.isArray(rows) && rows.some((r) => r.name === "cancel_reason");
      if (!hasCancelReason) {
        db.run(`ALTER TABLE events ADD COLUMN cancel_reason TEXT`, (err) => {
          if (err) console.error("Failed to add cancel_reason column:", err);
        });
      }
      const hasEventType = Array.isArray(rows) && rows.some((r) => r.name === "event_type");
      if (!hasEventType) {
        db.run(`ALTER TABLE events ADD COLUMN event_type TEXT NOT NULL DEFAULT 'user'`, (err) => {
          if (err) console.error("Failed to add event_type column:", err);
        });
      }
    });
  }
);

db.run(
  `CREATE TABLE IF NOT EXISTS facilities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  )`,
  (err) => {
    if (err) {
      console.error("Failed to create facilities table:", err);
      return;
    }
    db.get("SELECT COUNT(*) as count FROM facilities", [], (err, row) => {
      if (err) {
        console.error("Failed to check facilities:", err);
        return;
      }
      if (row.count === 0) {
        // Fresh database: seed all 8 facilities
        db.run(
          `INSERT INTO facilities (name) VALUES 
            ('Veale Basketball Courts'),
            ('Veale Cardio Room'),
            ('Veale Weight Room'),
            ('DiSanto Field'),
            ('Wyant Athletic Center'),
            ('Horsburgh Gymnasium'),
            ('Van Horn Field'),
            ('Veale Natatorium');`,
          (err) => {
            if (err) console.error("Failed to insert facilities:", err);
          }
        );
      } else if (row.count < 8) {
        // Existing DB with only the first 5; add the remaining 3
        db.run(
          `INSERT INTO facilities (name) VALUES 
            ('Horsburgh Gymnasium'),
            ('Van Horn Field'),
            ('Veale Natatorium');`,
          (err) => {
            if (err) console.error("Failed to insert additional facilities:", err);
          }
        );
      }
    });
  }
);

db.run(
  `CREATE TABLE IF NOT EXISTS event_facilities (
    event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
    facility_id INTEGER REFERENCES facilities(id) ON DELETE CASCADE,
    PRIMARY KEY (event_id, facility_id)
  )`,
  (err) => {
    if (err) console.error("Failed to create event_facilities table:", err);
  }
);

db.run(
  `CREATE TABLE IF NOT EXISTS facility_hours (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    facility_id INTEGER NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL,
    open_time TEXT NOT NULL,
    close_time TEXT NOT NULL
  )`,
  (err) => {
    if (err) {
      console.error("Failed to create facility_hours table:", err);
      return;
    }
    db.get("SELECT COUNT(*) as count FROM facility_hours", [], (err, row) => {
      if (err) return;
      if (row.count === 0) {
        // seed default hours for all 8 facilities (match frontend display)
        const stmt = db.prepare(
          `INSERT INTO facility_hours (facility_id, day_of_week, open_time, close_time) VALUES (?, ?, ?, ?)`
        );
        for (let facilityId = 1; facilityId <= 8; facilityId++) {
          // DiSanto Field (id 4) is 6:00–23:00 every day in the UI
          const isDisanto = facilityId === 4;

          for (let day = 0; day <= 4; day++) { // Mon–Fri
            if (isDisanto) {
              stmt.run(facilityId, day, "06:00", "23:00");
            } else {
              // Most facilities: 6:30 AM – 11:00 PM on weekdays
              stmt.run(facilityId, day, "06:30", "23:00");
            }
          }
          for (let day = 5; day <= 6; day++) { // Sat–Sun
            if (isDisanto) {
              // DiSanto: 6:00 AM – 11:00 PM on weekends too
              stmt.run(facilityId, day, "06:00", "23:00");
            } else {
              // Others: 10:00 AM – 10:00 PM on weekends
              stmt.run(facilityId, day, "10:00", "22:00");
            }
          }
        }
        stmt.finalize();
      }
    });
  }
);
db.run(
  `CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    data TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  (err) => {
    if (err) console.error("Failed to create notifications table:", err);
  }
);

db.run(`
  CREATE TABLE IF NOT EXISTS facility_busy_status (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    facility_id  INTEGER NOT NULL,
    status       TEXT    NOT NULL CHECK(status IN ('busy', 'unused')),
    reported_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  )
`, (err) => {
  if (err) console.error('Failed to create facility_busy_status table:', err);
});

db.run(`
  CREATE TABLE IF NOT EXISTS facility_busy_reports (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    facility_id  INTEGER NOT NULL,
    level        INTEGER NOT NULL CHECK(level >= 1 AND level <= 5),
    reported_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  )
`, (err) => {
  if (err) console.error('Failed to create facility_busy_reports table:', err);
});

db.run(`
  CREATE TABLE IF NOT EXISTS user_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    profile_picture TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`, (err) => {
  if (err) console.error('Failed to create user_profiles table:', err);
});

db.run(`
  CREATE TABLE IF NOT EXISTS favorite_facilities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    facility_id TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, facility_id)
  )
`, (err) => {
  if (err) console.error('Failed to create favorite_facilities table:', err);
});

db.run(`
  CREATE TABLE IF NOT EXISTS facility_conflict_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    facility_id INTEGER REFERENCES facilities(id) ON DELETE SET NULL,
    event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
    summary TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`, (err) => {
  if (err) console.error('Failed to create facility_conflict_reports table:', err);
});

db.run(`
  CREATE TABLE IF NOT EXISTS event_attendees (
    event_id INTEGER NOT NULL,
    user_id  INTEGER NOT NULL,
    PRIMARY KEY (event_id, user_id),
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
  );
`, (err) => {
  if (err) console.error('Failed to create event_attendies table:', err);
});
module.exports = db;
