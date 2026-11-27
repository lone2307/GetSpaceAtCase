const request = require('supertest');
const express = require('express');

jest.mock('../db.js');
const db = require('../db.js');

const busyStatusRouter = require('./busyStatus');

const app = express();
app.use(express.json());
app.use('/api/busy-status', busyStatusRouter);

function sqliteTimestamp(msAgo = 0) {
  return new Date(Date.now() - msAgo).toISOString().replace('T', ' ').slice(0, 19);
}

describe('GET /api/busy-status/:id', () => {
  afterEach(() => jest.clearAllMocks());

  test('returns null average when no reports in the last hour', async () => {
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { avg_level: null, cnt: 0, latest: null })
    );

    const res = await request(app).get('/api/busy-status/1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      averageLevel: null,
      reportCount: 0,
      latestReportedAt: null,
    });
  });

  test('returns averageLevel, reportCount, and latestReportedAt when reports exist', async () => {
    const fiveMinutesAgo = sqliteTimestamp(5 * 60 * 1000);
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { avg_level: 3.666666, cnt: 3, latest: fiveMinutesAgo })
    );

    const res = await request(app).get('/api/busy-status/1');

    expect(res.status).toBe(200);
    expect(res.body.averageLevel).toBe(3.7);
    expect(res.body.reportCount).toBe(3);
    expect(res.body.latestReportedAt).not.toBeNull();
  });

  test('returns 500 when db.get errors', async () => {
    db.get.mockImplementation((sql, params, cb) =>
      cb(new Error('db exploded'), undefined)
    );

    const res = await request(app).get('/api/busy-status/1');

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to fetch busy status');
  });
});

describe('POST /api/busy-status/:id', () => {
  afterEach(() => jest.clearAllMocks());

  test('inserts a level and returns 201 with aggregates', async () => {
    const latest = sqliteTimestamp(0);
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call(this, null);
    });
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { avg_level: 3.5, cnt: 2, latest })
    );

    const res = await request(app).post('/api/busy-status/1').send({ level: 4 });

    expect(res.status).toBe(201);
    expect(res.body.level).toBe(4);
    expect(res.body.reportedAt).toBeDefined();
    expect(res.body.averageLevel).toBe(3.5);
    expect(res.body.reportCount).toBe(2);
    expect(res.body.latestReportedAt).not.toBeNull();
  });

  test('returns 400 for level out of range', async () => {
    const res = await request(app).post('/api/busy-status/1').send({ level: 6 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('level must be an integer from 1 to 5');
    expect(db.run).not.toHaveBeenCalled();
  });

  test('returns 400 for non-integer level', async () => {
    const res = await request(app)
      .post('/api/busy-status/1')
      .send({ level: 2.5 });

    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('returns 400 when level is missing', async () => {
    const res = await request(app).post('/api/busy-status/1').send({});

    expect(res.status).toBe(400);
    expect(db.run).not.toHaveBeenCalled();
  });

  test('returns 500 when db.run errors', async () => {
    db.run.mockImplementation(function (sql, params, cb) {
      cb.call(this, new Error('disk full'));
    });

    const res = await request(app).post('/api/busy-status/1').send({ level: 2 });

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to save busy status');
  });
});
