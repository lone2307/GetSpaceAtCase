const db = require('./db.js');
db.prepare(`DELETE FROM facility_busy_status`).run();
db.prepare(`DELETE FROM facility_busy_reports`).run();
console.log('done');