const request = require('supertest');
const express = require('express');

jest.mock('../db');
const db = require('../db');

const getScheduleRouter = require('./getSchedule');

const app = express();
app.use(express.json());
app.use('/api/getSchedule', getScheduleRouter);

describe('GET /api/getSchedule', () => {
  afterEach(() => jest.clearAllMocks());

  test('returns 400 when facilityId is missing', async () => {
    const res = await request(app).get('/api/getSchedule');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('facilityId is required');
    expect(db.get).not.toHaveBeenCalled();
  });

  test('returns open and close times for a valid facility', async () => {
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: '06:30', close: '23:00' })
    );

    const res = await request(app).get('/api/getSchedule?facilityId=1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ open: '06:30', close: '23:00' });
  });

  test('queries with the correct facilityId and current day of week', async () => {
    const jsDay = new Date().getDay();
    const expectedDay = (jsDay + 6) % 7;
    db.get.mockImplementation((sql, params, cb) =>
      cb(null, { open: '10:00', close: '22:00' })
    );

    await request(app).get('/api/getSchedule?facilityId=4');

    expect(db.get).toHaveBeenCalledWith(
      expect.stringContaining('facility_hours'),
      ['4', expectedDay],
      expect.any(Function)
    );
  });

  test('returns 404 when no schedule exists for today', async () => {
    db.get.mockImplementation((sql, params, cb) => cb(null, undefined));

    const res = await request(app).get('/api/getSchedule?facilityId=99');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('No schedule found for today');
  });

  test('returns 500 when db.get errors', async () => {
    db.get.mockImplementation((sql, params, cb) =>
      cb(new Error('connection lost'), undefined)
    );

    const res = await request(app).get('/api/getSchedule?facilityId=1');

    expect(res.status).toBe(500);
    expect(res.body.error).toBe('connection lost');
  });
});