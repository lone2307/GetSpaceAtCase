const request = require('supertest');
const express = require('express');

// Mock the db module before requiring the router so the router uses the mocked db.
jest.mock('../db.js');
const db = require('../db.js');

const authRouter = require('./auth');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

describe('Auth API', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/register', () => {
    test('returns 400 when required fields are missing', async () => {
      const app = makeApp();

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'test@example.com' }); // missing password and name

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        message: 'Email, password, and name are required',
      });
      expect(db.run).not.toHaveBeenCalled();
    });

    test('returns 409 when email is already registered', async () => {
      const app = makeApp();

      db.run.mockImplementation((sql, params, cb) => {
        const err = new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.email');
        cb(err);
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'test@case.edu', password: 'password123', name: 'Test User' });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ message: 'Email already registered' });
    });

    test('returns 400 when email is not a CWRU @case.edu address', async () => {
      const app = makeApp();

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'someone@gmail.com', password: 'password123', name: 'Test User' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        message: 'Registration is limited to CWRU email addresses (@case.edu).',
      });
      expect(db.run).not.toHaveBeenCalled();
    });

    test('creates a new user and returns token + user', async () => {
      const app = makeApp();

      db.run.mockImplementation(function (sql, params, cb) {
        cb.call({ lastID: 1 }, null);
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'NewUser@case.edu', password: 'password123', name: 'New User' });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('token');
      expect(typeof res.body.token).toBe('string');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toEqual({
        id: 1,
        email: 'newuser@case.edu',
        name: 'New User',
        role: 'student',
      });
    });
  });

  describe('POST /api/auth/login', () => {
    test('returns 400 when email or password is missing', async () => {
      const app = makeApp();

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@example.com' }); // missing password

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: 'Email and password are required' });
      expect(db.get).not.toHaveBeenCalled();
    });

    test('returns 401 when user is not found', async () => {
      const app = makeApp();

      db.get.mockImplementation((sql, params, cb) => cb(null, null));

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'unknown@example.com', password: 'password123' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Invalid credentials' });
    });

    test('returns 401 when password does not match', async () => {
      const app = makeApp();

      db.get.mockImplementation((sql, params, cb) => cb(null, {
        id: 1,
        email: 'test@example.com',
        password_hash: 'hashedpassword',
        name: 'Test User',
        role: 'student',
      }));

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@example.com', password: 'wrongpassword' });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Invalid credentials' });
    });
  });
});