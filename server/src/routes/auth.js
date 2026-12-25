/**
 * JWT Authentication & 2-Way Authentication (2FA) Portal API routes
 * (compatible with Express & Netlify Functions + Netlify Blobs).
 *
 * Supports:
 * - Password registration/login (scrypt) with optional 2-way one-time code verification (Email or Phone SMS)
 * - Isolated short-lived `2fa_challenge` JWT before granting the `session` HttpOnly JWT cookie
 * - Member 2FA security settings (add phone, verify & toggle Email/SMS 2FA)
 * - Passwordless one-time code sign-in via Email OR Phone Number (SMS)
 * - Email verification & password reset via free transactional mailer (Brevo / Resend / Mailjet / Webhook)
 */

import crypto from 'node:crypto';
import { store } from '../db/store.js';
import { getMarket } from '../config/markets.js';
import {
  signJwt,
  verifyJwt,
  hashPassword,
  verifyPassword,
  generateSixDigitCode,
  hashOneTimeCode,
  normalizePhoneNumber,
  maskEmail,
  maskPhone,
  extractSessionToken,
  isSecureRequest,
  buildSessionCookieHeader,
  buildClearSessionCookieHeader,
  SESSION_TTL_SECONDS,
  EMAIL_TOKEN_TTL_SECONDS,
  TWO_FACTOR_TTL_SECONDS,
} from '../services/jwtAuth.js';
import { sendAuthEmail, getActiveMailerProvider, getMailerStatus } from '../services/mailer.js';
import { sendAuthSms, getActiveSmsProvider } from '../services/sms.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_COOLDOWN_SECONDS = 30;

function isProductionRuntime() {
  return process.env.CONTEXT === 'production' || process.env.NODE_ENV === 'production';
}

function resolvePublicOrigin(headers = {}) {
  const configured = String(process.env.SITE_ORIGIN || process.env.URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const origin =
    typeof headers?.get === 'function'
      ? headers.get('origin') || ''
      : headers?.origin || headers?.Origin || '';
  if (origin && /^https?:\/\//i.test(origin)) return origin.replace(/\/+$/, '');
  const host =
    typeof headers?.get === 'function'
      ? headers.get('host') || ''
      : headers?.host || headers?.Host || '';
  if (host) {
    const proto = isSecureRequest(headers) ? 'https' : 'http';
    return `${proto}://${host}`;
  }
  return 'https://bestclothingdeals.com';
}

function serializePublicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email || '',
    phone: user.phone || '',
    maskedPhone: user.phone ? maskPhone(user.phone) : '',
    name: user.name,
    verified: Boolean(user.verified),
    phoneVerified: Boolean(user.phoneVerified),
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    twoFactorChannel: user.twoFactorChannel === 'sms' && user.phone ? 'sms' : 'email',
    locale: user.locale || 'en-ca',
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
  };
}

function getAvailableChannels(user) {
  const channels = [];
  if (user?.email) channels.push('email');
  if (user?.phone) channels.push('sms');
  return channels;
}

function issueSessionForUser(user, headers = {}) {
  const token = signJwt(
    {
      sub: user.id,
      email: user.email || '',
      phone: user.phone || '',
      name: user.name,
      verified: Boolean(user.verified),
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      purpose: 'session',
    },
    { expiresInSeconds: SESSION_TTL_SECONDS }
  );
  const secure = isSecureRequest(headers);
  return {
    token,
    cookieHeader: buildSessionCookieHeader(token, {
      secure,
      maxAgeSeconds: SESSION_TTL_SECONDS,
    }),
  };
}

function getAuthenticatedUserFromHeaders(headers = {}) {
  const token = extractSessionToken(headers);
  if (!token) return null;
  const verified = verifyJwt(token, { expectedPurpose: 'session' });
  if (!verified.valid) return null;
  const user =
    store.getUserById(verified.payload.sub) ||
    (verified.payload.email ? store.getUserByEmail(verified.payload.email) : null) ||
    (verified.payload.phone ? store.getUserByPhone(verified.payload.phone) : null);
  return user || null;
}

function findUserByIdentifier(identifier = '') {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  if (EMAIL_RE.test(raw.toLowerCase())) {
    return store.getUserByEmail(raw.toLowerCase());
  }
  const phone = normalizePhoneNumber(raw);
  if (phone) {
    return store.getUserByPhone(phone);
  }
  return null;
}

async function dispatchAuthEmail({ kind, user, locale, headers }) {
  const market = getMarket(locale || user.locale || 'en-ca');
  const code = generateSixDigitCode();
  const codeHash = hashOneTimeCode(code, user.email);
  store.createAuthCode({
    target: user.email,
    purpose: kind,
    codeHash,
    ttlSeconds: EMAIL_TOKEN_TTL_SECONDS,
  });

  const emailToken = signJwt(
    {
      sub: user.id,
      email: user.email,
      purpose: kind,
    },
    { expiresInSeconds: EMAIL_TOKEN_TTL_SECONDS }
  );

  const origin = resolvePublicOrigin(headers);
  const actionUrl = `${origin}/${market.locale}/signin?mode=${encodeURIComponent(kind)}&token=${encodeURIComponent(emailToken)}`;

  const mailResult = await sendAuthEmail({
    kind,
    to: user.email,
    toName: user.name,
    code,
    actionUrl,
    lang: market.lang,
  });

  // Never expose preview OTP/links in production deployments
  const devPreview =
    !isProductionRuntime() && mailResult.provider === 'preview'
      ? { channel: 'email', destination: user.email, code, actionUrl, token: emailToken }
      : undefined;

  return {
    provider: mailResult.provider,
    delivered: Boolean(mailResult.ok),
    devPreview,
  };
}

/**
 * Generates and dispatches a 6-digit one-time code to either Email or Phone (SMS),
 * and returns a short-lived `2fa_challenge` JWT when issuing a login challenge.
 */
async function dispatchOneTimeCode({
  user,
  channel,
  destination,
  purpose = '2fa_login',
  locale,
  meta = null,
  headers = {},
  includeApprovalLink = false,
}) {
  const market = getMarket(locale || user?.locale || 'en-ca');
  const normalizedChannel = channel === 'sms' ? 'sms' : 'email';
  const cleanDest =
    normalizedChannel === 'sms'
      ? normalizePhoneNumber(destination)
      : String(destination || '').trim().toLowerCase();

  if (!cleanDest) {
    throw new Error(
      normalizedChannel === 'sms'
        ? 'Please enter a valid phone number (e.g. +1 905-555-0199).'
        : 'Please enter a valid email address.'
    );
  }

  const code = generateSixDigitCode();
  const codeHash = hashOneTimeCode(code, cleanDest);
  const nonce = crypto.randomBytes(12).toString('hex');
  store.createAuthCode({
    target: cleanDest,
    purpose,
    codeHash,
    nonce,
    ttlSeconds: TWO_FACTOR_TTL_SECONDS,
    meta: { channel: normalizedChannel, destination: cleanDest, ...(meta || {}) },
  });

  let approveToken = '';
  let actionUrl = '';
  if (normalizedChannel === 'email' && includeApprovalLink && user?.id) {
    approveToken = signJwt(
      {
        sub: user.id,
        channel: 'email',
        destination: cleanDest,
        nonce,
        purpose: '2fa_approve',
      },
      { expiresInSeconds: TWO_FACTOR_TTL_SECONDS }
    );
    const origin = resolvePublicOrigin(headers);
    actionUrl = `${origin}/${market.locale}/signin?mode=2fa&token=${encodeURIComponent(approveToken)}`;
  }

  let deliveryResult;
  if (normalizedChannel === 'sms') {
    deliveryResult = await sendAuthSms({
      kind: purpose,
      to: cleanDest,
      code,
      lang: market.lang,
    });
  } else {
    deliveryResult = await sendAuthEmail({
      kind: purpose === 'magic' ? 'magic' : 'twoFactor',
      to: cleanDest,
      toName: user?.name || '',
      code,
      actionUrl,
      lang: market.lang,
      idempotencyKey: `${purpose}-${nonce}`,
    });
  }

  const devPreview =
    !isProductionRuntime() && deliveryResult.provider === 'preview'
      ? {
          channel: normalizedChannel,
          destination: cleanDest,
          code,
          ...(actionUrl ? { actionUrl, token: approveToken } : {}),
        }
      : undefined;

  return {
    channel: normalizedChannel,
    destination: cleanDest,
    maskedDestination: normalizedChannel === 'sms' ? maskPhone(cleanDest) : maskEmail(cleanDest),
    provider: deliveryResult.provider,
    delivered: Boolean(deliveryResult.ok),
    devPreview,
  };
}

async function createTwoFactorLoginChallenge({ user, requestedChannel, locale, headers = {} }) {
  const availableChannels = getAvailableChannels(user);
  let channel =
    requestedChannel === 'sms' || requestedChannel === 'email'
      ? requestedChannel
      : user.twoFactorChannel || 'email';

  if (channel === 'sms' && !user.phone) channel = 'email';
  if (channel === 'email' && !user.email && user.phone) channel = 'sms';

  const destination = channel === 'sms' ? user.phone : user.email;
  const dispatch = await dispatchOneTimeCode({
    user,
    channel,
    destination,
    purpose: '2fa_login',
    locale,
    headers,
    includeApprovalLink: channel === 'email',
  });

  const challengeToken = signJwt(
    {
      sub: user.id,
      channel: dispatch.channel,
      destination: dispatch.destination,
      purpose: '2fa_challenge',
    },
    { expiresInSeconds: TWO_FACTOR_TTL_SECONDS }
  );

  return {
    requiresTwoFactor: true,
    challengeToken,
    channel: dispatch.channel,
    maskedDestination: dispatch.maskedDestination,
    availableChannels,
    expiresInSeconds: TWO_FACTOR_TTL_SECONDS,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    mailerProvider: getActiveMailerProvider(),
    mailerStatus: getMailerStatus(),
    smsProvider: getActiveSmsProvider(),
    deliveryProvider: dispatch.provider,
    ...(dispatch.devPreview ? { devPreview: dispatch.devPreview } : {}),
  };
}

export function getAuthMe({ headers = {} } = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  return {
    status: 200,
    data: {
      authenticated: Boolean(user),
      user: serializePublicUser(user),
      mailerProvider: getActiveMailerProvider(),
      mailerStatus: getMailerStatus(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export async function registerUser({ body = {}, headers = {} } = {}) {
  const name = String(body?.name || '').trim().slice(0, 80);
  const email = String(body?.email || '').trim().toLowerCase();
  const rawPhone = String(body?.phone || '').trim();
  const phone = rawPhone ? normalizePhoneNumber(rawPhone) : '';
  const password = String(body?.password || '');
  const locale = String(body?.locale || 'en-ca').toLowerCase();
  const twoFactorEnabled = Boolean(body?.twoFactorEnabled);
  const requestedChannel = String(body?.twoFactorChannel || 'email').toLowerCase() === 'sms' ? 'sms' : 'email';

  if (name.length < 2) {
    return { status: 400, data: { error: 'Please enter your name (at least 2 characters).' } };
  }
  if (!EMAIL_RE.test(email)) {
    return { status: 400, data: { error: 'Please enter a valid email address.' } };
  }
  if (rawPhone && !phone) {
    return { status: 400, data: { error: 'Please enter a valid phone number (10–15 digits, e.g. +1 905-555-0199).' } };
  }
  if (twoFactorEnabled && requestedChannel === 'sms' && !phone) {
    return { status: 400, data: { error: 'Enter a phone number to receive 2-way authentication codes by SMS.' } };
  }
  if (password.length < 8) {
    return { status: 400, data: { error: 'Password must be at least 8 characters long.' } };
  }
  if (store.getUserByEmail(email)) {
    return {
      status: 409,
      data: { error: 'An account with this email already exists. Please sign in or reset your password.' },
    };
  }
  if (phone && store.getUserByPhone(phone)) {
    return {
      status: 409,
      data: { error: 'An account with this phone number already exists. Please sign in instead.' },
    };
  }

  const passwordHash = hashPassword(password);
  const user = store.createUser({
    email,
    phone,
    name,
    passwordHash,
    locale: getMarket(locale).locale,
    twoFactorEnabled,
    twoFactorChannel: requestedChannel,
  });

  // If 2-Way Authentication was opted in at registration, require the 6-digit OTP or Resend approval link before issuing the session cookie
  if (twoFactorEnabled) {
    try {
      const challenge = await createTwoFactorLoginChallenge({
        user,
        requestedChannel,
        locale,
        headers,
      });
      return {
        status: 201,
        data: {
          ok: true,
          ...challenge,
        },
      };
    } catch (err) {
      store.deleteUser(user.id);
      return { status: 502, data: { error: `Unable to send 2-way verification code: ${err.message}` } };
    }
  }

  let mail;
  try {
    mail = await dispatchAuthEmail({ kind: 'verify', user, locale, headers });
  } catch (err) {
    mail = { provider: getActiveMailerProvider(), delivered: false, error: err.message };
  }

  const { token, cookieHeader } = issueSessionForUser(user, headers);
  return {
    status: 201,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(user),
      token,
      mailerProvider: mail.provider,
      smsProvider: getActiveSmsProvider(),
      emailSent: mail.delivered,
      ...(mail.devPreview ? { devPreview: mail.devPreview } : {}),
    },
  };
}

export async function loginUser({ body = {}, headers = {} } = {}) {
  const identifier = String(body?.identifier || body?.email || body?.phone || '').trim();
  const password = String(body?.password || '');
  const locale = String(body?.locale || 'en-ca').toLowerCase();
  const requestedChannel = String(body?.channel || '').trim().toLowerCase();

  if (!identifier || !password) {
    return { status: 400, data: { error: 'Email or phone number and password are required.' } };
  }

  const user = findUserByIdentifier(identifier);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return { status: 401, data: { error: 'Invalid credentials.' } };
  }

  // Enforce 2-Way Authentication: issue a short-lived challenge JWT & send 6-digit OTP + Resend approval link before granting a session cookie
  if (user.twoFactorEnabled) {
    try {
      const challenge = await createTwoFactorLoginChallenge({
        user,
        requestedChannel,
        locale: locale || user.locale,
        headers,
      });
      return {
        status: 200,
        data: {
          ok: true,
          ...challenge,
        },
      };
    } catch (err) {
      return { status: 502, data: { error: `Unable to send 2-way verification code: ${err.message}` } };
    }
  }

  const updated = store.touchUserLogin(user.id) || user;
  const { token, cookieHeader } = issueSessionForUser(updated, headers);

  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export function verifyTwoFactorLogin({ body = {}, headers = {} } = {}) {
  const approveToken = String(body?.token || '').trim();
  const challengeToken = String(body?.challengeToken || '').trim();
  const code = String(body?.code || '').trim();

  // Mode A: One-click approval link delivered via Resend email (?mode=2fa&token=...)
  if (approveToken) {
    const verified = verifyJwt(approveToken, { expectedPurpose: '2fa_approve' });
    if (!verified.valid) {
      return {
        status: 401,
        data: { error: 'This 2-way approval link is invalid or has expired. Please sign in again.' },
      };
    }
    const { sub, channel, destination, nonce } = verified.payload;
    const user = store.getUserById(sub);
    if (!user) {
      return { status: 404, data: { error: 'Account not found.' } };
    }
    const consumed = store.consumeAuthCodeByNonce({
      target: destination,
      purpose: '2fa_login',
      nonce,
    });
    if (!consumed.valid) {
      return {
        status: 400,
        data: { error: 'This 2-way approval link has already been used or expired. Please sign in again.' },
      };
    }
    const updated =
      store.markUserVerified(user.id, {
        emailVerified: channel === 'email',
        phoneVerified: channel === 'sms',
      }) || user;

    const { token, cookieHeader } = issueSessionForUser(updated, headers);
    return {
      status: 200,
      headers: { 'Set-Cookie': cookieHeader },
      data: {
        ok: true,
        user: serializePublicUser(updated),
        token,
        mailerProvider: getActiveMailerProvider(),
        mailerStatus: getMailerStatus(),
        smsProvider: getActiveSmsProvider(),
      },
    };
  }

  // Mode B: 6-digit one-time code paired with the isolated 2fa_challenge JWT
  if (!challengeToken || !/^\d{6}$/.test(code)) {
    return { status: 400, data: { error: 'Please enter the 6-digit one-time verification code.' } };
  }

  const verified = verifyJwt(challengeToken, { expectedPurpose: '2fa_challenge' });
  if (!verified.valid) {
    return { status: 401, data: { error: 'Your 2-way sign-in session expired. Please sign in again.' } };
  }

  const { sub, channel, destination } = verified.payload;
  const user = store.getUserById(sub);
  if (!user) {
    return { status: 404, data: { error: 'Account not found.' } };
  }

  const codeHash = hashOneTimeCode(code, destination);
  const consumed = store.consumeAuthCode({
    target: destination,
    purpose: '2fa_login',
    codeHash,
  });
  if (!consumed) {
    return { status: 400, data: { error: 'Invalid or expired 6-digit code. Please try again.' } };
  }

  const updated =
    store.markUserVerified(user.id, {
      emailVerified: channel === 'email',
      phoneVerified: channel === 'sms',
    }) || user;

  const { token, cookieHeader } = issueSessionForUser(updated, headers);
  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      mailerStatus: getMailerStatus(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export async function resendTwoFactorLogin({ body = {}, headers = {} } = {}) {
  const challengeToken = String(body?.challengeToken || '').trim();
  const requestedChannel = String(body?.channel || '').trim().toLowerCase();
  const locale = String(body?.locale || 'en-ca').toLowerCase();

  const verified = verifyJwt(challengeToken, { expectedPurpose: '2fa_challenge' });
  if (!verified.valid) {
    return { status: 401, data: { error: 'Your 2-way sign-in session expired. Please sign in again.' } };
  }

  const user = store.getUserById(verified.payload.sub);
  if (!user) {
    return { status: 404, data: { error: 'Account not found.' } };
  }

  const nextChannel = requestedChannel || verified.payload.channel || user.twoFactorChannel || 'email';
  if (nextChannel === 'sms' && !user.phone) {
    return { status: 400, data: { error: 'No phone number is registered on this account.' } };
  }
  if (nextChannel === 'email' && !user.email) {
    return { status: 400, data: { error: 'No email address is registered on this account.' } };
  }

  try {
    const challenge = await createTwoFactorLoginChallenge({
      user,
      requestedChannel: nextChannel,
      locale: locale || user.locale,
      headers,
    });
    return {
      status: 200,
      data: {
        ok: true,
        ...challenge,
      },
    };
  } catch (err) {
    return { status: 502, data: { error: `Unable to resend verification code: ${err.message}` } };
  }
}

export async function setupTwoFactor({ body = {}, headers = {} } = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  if (!user) {
    return { status: 401, data: { error: 'Please sign in first.' } };
  }

  const channel = String(body?.channel || 'email').trim().toLowerCase() === 'sms' ? 'sms' : 'email';
  const rawPhone = String(body?.phone ?? user.phone ?? '').trim();
  const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : '';
  const locale = String(body?.locale || user.locale || 'en-ca').toLowerCase();

  if (channel === 'sms') {
    if (!normalizedPhone) {
      return { status: 400, data: { error: 'Please enter a valid phone number (10–15 digits, e.g. +1 905-555-0199).' } };
    }
    const existingOwner = store.getUserByPhone(normalizedPhone);
    if (existingOwner && existingOwner.id !== user.id) {
      return { status: 409, data: { error: 'This phone number is already linked to another account.' } };
    }
  } else if (!user.email) {
    return { status: 400, data: { error: 'Your account does not have an email address on file.' } };
  }

  const destination = channel === 'sms' ? normalizedPhone : user.email;
  try {
    const dispatch = await dispatchOneTimeCode({
      user,
      channel,
      destination,
      purpose: '2fa_setup',
      locale,
      meta: { userId: user.id, channel, phone: normalizedPhone || user.phone || '' },
    });
    return {
      status: 200,
      data: {
        ok: true,
        channel: dispatch.channel,
        maskedDestination: dispatch.maskedDestination,
        destination: normalizedPhone || user.email,
        mailerProvider: getActiveMailerProvider(),
        smsProvider: getActiveSmsProvider(),
        deliveryProvider: dispatch.provider,
        ...(dispatch.devPreview ? { devPreview: dispatch.devPreview } : {}),
      },
    };
  } catch (err) {
    return { status: 502, data: { error: `Unable to send confirmation code: ${err.message}` } };
  }
}

export function confirmTwoFactorSetup({ body = {}, headers = {} } = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  if (!user) {
    return { status: 401, data: { error: 'Please sign in first.' } };
  }

  const code = String(body?.code || '').trim();
  const channel = String(body?.channel || 'email').trim().toLowerCase() === 'sms' ? 'sms' : 'email';
  const rawPhone = String(body?.phone ?? user.phone ?? '').trim();
  const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : '';

  if (!/^\d{6}$/.test(code)) {
    return { status: 400, data: { error: 'Please enter the 6-digit confirmation code.' } };
  }

  const target = channel === 'sms' ? normalizedPhone : user.email;
  if (!target) {
    return { status: 400, data: { error: 'Missing destination for 2-way authentication confirmation.' } };
  }

  const codeHash = hashOneTimeCode(code, target);
  const result = store.consumeAuthCodeRecord({
    target,
    purpose: '2fa_setup',
    codeHash,
  });

  if (!result.valid || (result.meta?.userId && result.meta.userId !== user.id)) {
    return { status: 400, data: { error: 'Invalid or expired 6-digit confirmation code.' } };
  }

  const updated =
    store.updateUserTwoFactor(user.id, {
      phone: channel === 'sms' ? normalizedPhone : user.phone,
      phoneVerified: channel === 'sms' ? true : user.phoneVerified,
      twoFactorEnabled: true,
      twoFactorChannel: channel,
    }) || user;

  if (channel === 'email' && !updated.verified) {
    store.markUserVerified(updated.id, { emailVerified: true });
  }

  const { token, cookieHeader } = issueSessionForUser(updated, headers);
  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export function disableTwoFactor({ headers = {} } = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  if (!user) {
    return { status: 401, data: { error: 'Please sign in first.' } };
  }

  const updated =
    store.updateUserTwoFactor(user.id, {
      twoFactorEnabled: false,
    }) || user;

  const { token, cookieHeader } = issueSessionForUser(updated, headers);
  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export async function requestMagicLink({ body = {}, headers = {} } = {}) {
  const locale = String(body?.locale || 'en-ca').toLowerCase();
  const explicitChannel = String(body?.channel || '').trim().toLowerCase();
  const rawPhone = String(body?.phone || '').trim();
  const rawEmail = String(body?.email || '').trim().toLowerCase();
  const rawIdentifier = String(body?.identifier || '').trim();

  // Support SMS one-time code sign-in by phone number OR Email magic link + 6-digit code
  const isSmsRequest =
    explicitChannel === 'sms' ||
    Boolean(rawPhone) ||
    (!rawEmail && rawIdentifier && !EMAIL_RE.test(rawIdentifier.toLowerCase()));

  if (isSmsRequest) {
    const phone = normalizePhoneNumber(rawPhone || rawIdentifier);
    if (!phone) {
      return { status: 400, data: { error: 'Please enter a valid phone number (e.g. +1 905-555-0199).' } };
    }
    let user = store.getUserByPhone(phone);
    if (!user) {
      user = store.createUser({
        email: '',
        phone,
        name: `Shopper ${phone.slice(-4)}`,
        passwordHash: '',
        locale: getMarket(locale).locale,
        twoFactorEnabled: false,
        twoFactorChannel: 'sms',
      });
    }
    try {
      const dispatch = await dispatchOneTimeCode({
        user,
        channel: 'sms',
        destination: phone,
        purpose: 'magic',
        locale,
      });
      return {
        status: 200,
        data: {
          ok: true,
          channel: 'sms',
          phone,
          maskedDestination: dispatch.maskedDestination,
          smsProvider: dispatch.provider,
          mailerProvider: getActiveMailerProvider(),
          ...(dispatch.devPreview ? { devPreview: dispatch.devPreview } : {}),
        },
      };
    } catch (err) {
      return { status: 502, data: { error: `Unable to send SMS sign-in code: ${err.message}` } };
    }
  }

  const email = rawEmail || rawIdentifier.toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: 400, data: { error: 'Please enter a valid email address.' } };
  }

  let user = store.getUserByEmail(email);
  if (!user) {
    const inferredName = email.split('@')[0].replace(/[._-]+/g, ' ').trim() || 'Shopper';
    user = store.createUser({
      email,
      name: inferredName.slice(0, 60),
      passwordHash: '',
      locale: getMarket(locale).locale,
    });
  }

  let mail;
  try {
    mail = await dispatchAuthEmail({ kind: 'magic', user, locale, headers });
  } catch (err) {
    return { status: 502, data: { error: `Unable to send sign-in email: ${err.message}` } };
  }

  return {
    status: 200,
    data: {
      ok: true,
      channel: 'email',
      email,
      maskedDestination: maskEmail(email),
      mailerProvider: mail.provider,
      smsProvider: getActiveSmsProvider(),
      ...(mail.devPreview ? { devPreview: mail.devPreview } : {}),
    },
  };
}

export function verifyAuthTokenOrCode({ body = {}, headers = {} } = {}) {
  const rawToken = String(body?.token || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const phone = normalizePhoneNumber(body?.phone || '');
  const code = String(body?.code || '').trim();
  const purpose = String(body?.purpose || '').trim().toLowerCase();

  let user = null;
  let verifiedPhone = false;

  if (rawToken) {
    const check = verifyJwt(rawToken);
    if (!check.valid || (check.payload.purpose !== 'verify' && check.payload.purpose !== 'magic')) {
      return { status: 400, data: { error: 'This link is invalid or has expired. Please request a new one.' } };
    }
    user = store.getUserById(check.payload.sub) || store.getUserByEmail(check.payload.email);
  } else if (phone && /^\d{6}$/.test(code)) {
    const allowedPurposes = purpose === 'verify' || purpose === 'magic' ? [purpose] : ['magic', 'verify'];
    const codeHash = hashOneTimeCode(code, phone);
    let matched = false;
    for (const p of allowedPurposes) {
      if (store.consumeAuthCode({ target: phone, purpose: p, codeHash })) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      return { status: 400, data: { error: 'Invalid or expired 6-digit SMS code.' } };
    }
    user = store.getUserByPhone(phone);
    verifiedPhone = true;
  } else if (EMAIL_RE.test(email) && /^\d{6}$/.test(code)) {
    const allowedPurposes = purpose === 'verify' || purpose === 'magic' ? [purpose] : ['verify', 'magic'];
    const codeHash = hashOneTimeCode(code, email);
    let matched = false;
    for (const p of allowedPurposes) {
      if (store.consumeAuthCode({ target: email, purpose: p, codeHash })) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      return { status: 400, data: { error: 'Invalid or expired 6-digit code.' } };
    }
    user = store.getUserByEmail(email);
  } else {
    return { status: 400, data: { error: 'Provide a verification token, or an email/phone number with a 6-digit code.' } };
  }

  if (!user) {
    return { status: 404, data: { error: 'Account not found.' } };
  }

  const updated =
    store.markUserVerified(user.id, {
      emailVerified: !verifiedPhone,
      phoneVerified: verifiedPhone,
    }) || user;
  const { token, cookieHeader } = issueSessionForUser(updated, headers);

  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export async function resendVerificationEmail({ headers = {}, body = {} } = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  if (!user) {
    return { status: 401, data: { error: 'Please sign in first.' } };
  }
  if (!user.email) {
    return { status: 400, data: { error: 'No email address is linked to this account.' } };
  }
  if (user.verified) {
    return { status: 200, data: { ok: true, alreadyVerified: true, user: serializePublicUser(user) } };
  }
  const locale = String(body?.locale || user.locale || 'en-ca').toLowerCase();
  try {
    const mail = await dispatchAuthEmail({ kind: 'verify', user, locale, headers });
    return {
      status: 200,
      data: {
        ok: true,
        mailerProvider: mail.provider,
        ...(mail.devPreview ? { devPreview: mail.devPreview } : {}),
      },
    };
  } catch (err) {
    return { status: 502, data: { error: `Unable to send verification email: ${err.message}` } };
  }
}

export async function forgotPassword({ body = {}, headers = {} } = {}) {
  const email = String(body?.email || '').trim().toLowerCase();
  const locale = String(body?.locale || 'en-ca').toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: 400, data: { error: 'Please enter a valid email address.' } };
  }

  const user = store.getUserByEmail(email);
  if (!user) {
    // Non-enumerating response so attackers cannot probe registered emails
    return {
      status: 200,
      data: {
        ok: true,
        mailerProvider: getActiveMailerProvider(),
      },
    };
  }

  try {
    const mail = await dispatchAuthEmail({ kind: 'reset', user, locale, headers });
    return {
      status: 200,
      data: {
        ok: true,
        mailerProvider: mail.provider,
        ...(mail.devPreview ? { devPreview: mail.devPreview } : {}),
      },
    };
  } catch (err) {
    return { status: 502, data: { error: `Unable to send reset email: ${err.message}` } };
  }
}

export function resetPassword({ body = {}, headers = {} } = {}) {
  const rawToken = String(body?.token || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const code = String(body?.code || '').trim();
  const newPassword = String(body?.password || '');

  if (newPassword.length < 8) {
    return { status: 400, data: { error: 'New password must be at least 8 characters long.' } };
  }

  let user = null;
  if (rawToken) {
    const check = verifyJwt(rawToken, { expectedPurpose: 'reset' });
    if (!check.valid) {
      return { status: 400, data: { error: 'This reset link is invalid or has expired.' } };
    }
    user = store.getUserById(check.payload.sub) || store.getUserByEmail(check.payload.email);
  } else if (EMAIL_RE.test(email) && /^\d{6}$/.test(code)) {
    const codeHash = hashOneTimeCode(code, email);
    if (!store.consumeAuthCode({ target: email, purpose: 'reset', codeHash })) {
      return { status: 400, data: { error: 'Invalid or expired 6-digit reset code.' } };
    }
    user = store.getUserByEmail(email);
  } else {
    return { status: 400, data: { error: 'Provide a reset token or email with 6-digit code.' } };
  }

  if (!user) {
    return { status: 404, data: { error: 'Account not found.' } };
  }

  const updated = store.updateUserPassword(user.id, hashPassword(newPassword)) || user;
  const { token, cookieHeader } = issueSessionForUser(updated, headers);

  return {
    status: 200,
    headers: { 'Set-Cookie': cookieHeader },
    data: {
      ok: true,
      user: serializePublicUser(updated),
      token,
      mailerProvider: getActiveMailerProvider(),
      smsProvider: getActiveSmsProvider(),
    },
  };
}

export function logoutUser({ headers = {} } = {}) {
  const secure = isSecureRequest(headers);
  return {
    status: 200,
    headers: { 'Set-Cookie': buildClearSessionCookieHeader({ secure }) },
    data: { ok: true },
  };
}
