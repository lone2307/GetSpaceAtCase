// Set before any route modules load (they read JWT via config/jwtSecret.js).
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET =
    "jest-test-jwt-secret-do-not-use-in-production-32chars-min-length";
}
