/**
 * Manual mock for ../db.js — keeps Jest from loading the real SQLite driver
 * (avoids "Connected to SQLite database" and side effects during tests).
 */
module.exports = {
  run: jest.fn(),
  get: jest.fn(),
  all: jest.fn(),
};
