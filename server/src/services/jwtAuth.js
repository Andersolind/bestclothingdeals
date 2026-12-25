/**
 * Zero-dependency HS256 JWT + scrypt password hashing + HttpOnly session cookie utilities.
 * Uses Node.js built-in `node:crypto` so it runs identically in Express and Netlify Functions.
 */

import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'bcd_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const EMAIL_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const TWO_FACTOR_TTL_SECONDS = 10 * 60; // 10 minutes
const JWT_ISSUER = 'bestclothingdeals.com';

const DEV_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update('best-clothing-deals-local-dev-jwt-secret-change-in-netlify-env')
  .digest('hex');

let warnedMissingSecret = false;

export function getJwtSecret() {
  const envSecret = String(process.env.JWT_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;

  const isProd = process.env.CONTEXT === 'production' || process.env.NODE_ENV === 'production';
  if (isProd && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      '[auth] JWT_SECRET environment variable is missing or < 16 chars in production! Set JWT_SECRET in Netlify Site Configuration.'
    );
  }
  return envSecret || DEV_FALLBACK_SECRET;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

/**
 * Signs an HS256 JWT (RFC 7519).
 */
export function signJwt(claims = {}, { expiresInSeconds = SESSION_TTL_SECONDS, secret = getJwtSecret() } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: JWT_ISSUER,
    iat: now,
    exp: now + Math.max(60, Number(expiresInSeconds) || SESSION_TTL_SECONDS),
    jti: crypto.randomBytes(10).toString('hex'),
    ...claims,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const encodedSig = base64UrlEncode(sig);
  return `${signingInput}.${encodedSig}`;
}

/**
 * Verifies an HS256 JWT with constant-time signature comparison and strict claim checks.
 * Returns { valid: true, payload } or { valid: false, reason }.
 */
export function verifyJwt(token, { expectedPurpose = null, secret = getJwtSecret() } = {}) {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'Malformed JWT' };
  }

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(encodedHeader));
    payload = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    return { valid: false, reason: 'Invalid JWT encoding' };
  }

  if (header?.alg !== 'HS256' || header?.typ !== 'JWT') {
    return { valid: false, reason: 'Unsupported JWT algorithm' };
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(signingInput).digest()
  );

  const actualBuf = Buffer.from(encodedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid JWT signature' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload?.iss !== JWT_ISSUER) {
    return { valid: false, reason: 'Invalid JWT issuer' };
  }
  if (!Number.isFinite(payload?.exp) || payload.exp <= now) {
    return { valid: false, reason: 'JWT expired' };
  }
  if (expectedPurpose && payload?.purpose !== expectedPurpose) {
    return { valid: false, reason: 'Invalid JWT purpose' };
  }

  return { valid: true, payload };
}

/**
 * Hashes a user password with per-user random salt using Node scrypt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a stored `scrypt$salt$hash` string in constant time.
 */
export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  try {
    const actual = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOneTimeCode(code, target = '') {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${String(target).trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

export function timingSafeEqualHex(a = '', b = '') {
  const strA = String(a || '');
  const strB = String(b || '');
  if (!strA || strA.length !== strB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(strA, 'utf8'), Buffer.from(strB, 'utf8'));
  } catch {
    return false;
  }
}

/**
 * Normalizes user-supplied phone numbers into E.164 format (+1XXXXXXXXXX for 10-digit NA numbers).
 * Returns '' if invalid (must contain 10–15 digits).
 */
export function normalizePhoneNumber(input = '', defaultCountryCode = '1') {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (hasPlus) {
    if (digits.length < 10 || digits.length > 15) return '';
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+${defaultCountryCode}${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function maskEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskPhone(phone = '') {
  const norm = normalizePhoneNumber(phone) || String(phone || '').trim();
  if (!norm) return '***';
  const digits = norm.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  const last4 = digits.slice(-4);
  const cc = digits.length >= 11 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  return `${cc}••• ••• ${last4}`;
}

function getHeader(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(name) || '').trim();
  }
  const lower = name.toLowerCase();
  const val = headers[lower] ?? headers[name];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(headers = {}) {
  const auth = getHeader(headers, 'authorization');
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim();
  }
  const cookies = parseCookies(getHeader(headers, 'cookie'));
  return cookies[SESSION_COOKIE_NAME] || '';
}

export function isSecureRequest(headers = {}) {
  const proto = getHeader(headers, 'x-forwarded-proto').toLowerCase();
  if (proto === 'https') return true;
  const origin = getHeader(headers, 'origin').toLowerCase();
  if (origin.startsWith('https://')) return true;
  return process.env.CONTEXT === 'production';
}

export function buildSessionCookieHeader(token, { secure = false, maxAgeSeconds = SESSION_TTL_SECONDS } = {}) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

export function buildClearSessionCookieHeader({ secure = false } = {}) {
  return buildSessionCookieHeader('', { secure, maxAgeSeconds: 0 });
}
