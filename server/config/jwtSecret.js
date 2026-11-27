/**
 * Single source of truth for JWT signing/verification (HS256).
 * No default secret in code — set JWT_SECRET in the environment (see server/.env.example).
 */

const MIN_LENGTH_PRODUCTION = 32;

let cachedSecret = null;

function getJwtSecret() {
  if (cachedSecret !== null) {
    return cachedSecret;
  }

  const raw = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === "production";

  if (!raw || typeof raw !== "string" || raw.trim() === "") {
    console.error(
      "[FATAL] JWT_SECRET is not set. Create server/.env from server/.env.example and set JWT_SECRET, " +
        "or export JWT_SECRET before starting the server."
    );
    process.exit(1);
  }

  const secret = raw.trim();

  if (secret.length < MIN_LENGTH_PRODUCTION) {
    if (isProd) {
      console.error(
        `[FATAL] JWT_SECRET must be at least ${MIN_LENGTH_PRODUCTION} characters in production ` +
          "(use e.g. openssl rand -hex 32)."
      );
      process.exit(1);
    }
    console.warn(
      `[WARN] JWT_SECRET should be at least ${MIN_LENGTH_PRODUCTION} characters. ` +
        "Generate one with: openssl rand -hex 32"
    );
  }

  cachedSecret = secret;
  return cachedSecret;
}

module.exports = { getJwtSecret, MIN_LENGTH_PRODUCTION };
