const crypto = require('crypto');

// Used only when JWT_SECRET is not set (development). Sessions then end whenever the server restarts.
const devSecret = crypto.randomBytes(32).toString('hex');
const secret = () => process.env.JWT_SECRET || devSecret;

const TTL_SECONDS = 7 * 24 * 60 * 60;
const b64 = (value) => Buffer.from(value).toString('base64url');
const hmac = (data) => crypto.createHmac('sha256', secret()).update(data).digest();

// Minimal HS256 JSON Web Token.
function sign(payload, ttlSeconds = TTL_SECONDS, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ ...payload, iat, exp: iat + ttlSeconds }));
  return `${header}.${body}.${hmac(`${header}.${body}`).toString('base64url')}`;
}

// Returns the payload, or null for anything malformed, tampered with or expired.
function verify(token, now = Date.now()) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = hmac(`${header}.${body}`);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    if (JSON.parse(Buffer.from(header, 'base64url')).alg !== 'HS256') return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url'));
    return payload.exp * 1000 > now ? payload : null;
  } catch {
    return null;
  }
}

module.exports = { sign, verify };
