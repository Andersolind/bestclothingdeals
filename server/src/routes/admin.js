/**
 * Admin Sign-Up Tracking, CSV Export & 2-Way Email Delivery Diagnostics API.
 *
 * Protected by `ADMIN_EMAILS` env allowlist: requires an authenticated,
 * 2-way verified user session whose email matches `ADMIN_EMAILS`.
 */

import crypto from 'node:crypto';
import { store } from '../db/store.js';
import { getMarket } from '../config/markets.js';
import {
  getAuthenticatedUserFromHeaders,
  getConfiguredAdminEmails,
  isAdminUser,
  resolvePublicOrigin,
} from './auth.js';
import {
  signJwt,
  verifyJwt,
  generateSixDigitCode,
  hashOneTimeCode,
  EMAIL_TOKEN_TTL_SECONDS,
} from '../services/jwtAuth.js';
import {
  sendAuthEmail,
  getActiveMailerProvider,
  getMailerStatus,
  getSender,
  fetchResendEmailStatus,
  fetchResendDomains,
} from '../services/mailer.js';
import {
  matchDealsForSubscriber,
  runDailyNewsletterBatch,
} from '../services/dailyNewsletter.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isTestPreviewEnabled() {
  return (
    process.env.BCD_ENABLE_TEST_PREVIEW === '1' &&
    process.env.CONTEXT !== 'production' &&
    process.env.NODE_ENV !== 'production' &&
    !process.env.NETLIFY
  );
}

function requireAdmin(headers = {}) {
  const user = getAuthenticatedUserFromHeaders(headers);
  if (!user) {
    return {
      ok: false,
      response: { status: 401, data: { error: 'Please sign in first.' } },
    };
  }
  if (!isAdminUser(user)) {
    const configured = getConfiguredAdminEmails().length > 0;
    return {
      ok: false,
      response: {
        status: 403,
        data: {
          error: configured
            ? 'Admin access restricted. Your account email is not listed in ADMIN_EMAILS.'
            : 'ADMIN_EMAILS is not configured yet. Add ADMIN_EMAILS=info@bestclothingdeals.ca in Netlify environment variables.',
          adminConfigured: configured,
          yourEmail: user.email || '',
        },
      },
    };
  }
  return { ok: true, user };
}

function serializeAdminUser(user) {
  return {
    id: user.id,
    name: user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    verified: Boolean(user.verified || user.phoneVerified),
    emailVerified: Boolean(user.verified),
    phoneVerified: Boolean(user.phoneVerified),
    verifiedAt: user.verifiedAt || null,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    twoFactorChannel: user.twoFactorChannel === 'sms' && user.phone ? 'sms' : 'email',
    locale: user.locale || 'en-ca',
    signupMethod: user.signupMethod || 'password_2fa',
    signupSource: user.signupSource || 'direct',
    lastEmailStatus: user.lastEmailStatus || null,
    lastEmailMessageId: user.lastEmailMessageId || null,
    createdAt: user.createdAt || null,
    lastLoginAt: user.lastLoginAt || null,
  };
}

function filterAdminUsers(allUsers, query = {}) {
  const q = String(query?.q || '').trim().toLowerCase();
  const status = String(query?.status || 'all').trim().toLowerCase();
  const locale = String(query?.locale || 'all').trim().toLowerCase();
  const daysRaw = String(query?.days || 'all').trim().toLowerCase();
  const days = Number.parseInt(daysRaw, 10);
  const cutoffMs = Number.isFinite(days) && days > 0 ? Date.now() - days * 86_400_000 : 0;

  return allUsers
    .filter((u) => {
      if (cutoffMs > 0) {
        const ts = Date.parse(u.createdAt || '');
        if (!Number.isFinite(ts) || ts < cutoffMs) return false;
      }
      if (locale && locale !== 'all' && (u.locale || 'en-ca').toLowerCase() !== locale) {
        return false;
      }
      const isVerified = Boolean(u.verified || u.phoneVerified);
      const isBounced =
        u.lastEmailStatus === 'bounced' ||
        u.lastEmailStatus === 'failed' ||
        u.lastEmailStatus === 'complained';
      if (status === 'verified' && !isVerified) return false;
      if (status === 'pending' && isVerified) return false;
      if (status === 'bounced' && !isBounced) return false;
      if (q) {
        const hay = `${u.name || ''} ${u.email || ''} ${u.phone || ''} ${u.signupSource || ''} ${u.locale || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

function buildDailySeries(users = [], events = [], daysCount = 14) {
  const days = [];
  const byDate = new Map();
  const now = new Date();
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    const bucket = { date: key, started: 0, verified: 0, failed: 0 };
    days.push(bucket);
    byDate.set(key, bucket);
  }

  for (const u of users) {
    const createdKey = String(u.createdAt || '').slice(0, 10);
    if (byDate.has(createdKey)) {
      byDate.get(createdKey).started += 1;
    }
    const verKey = String(u.verifiedAt || (u.verified ? u.createdAt : '') || '').slice(0, 10);
    if ((u.verified || u.phoneVerified) && byDate.has(verKey)) {
      byDate.get(verKey).verified += 1;
    }
  }

  for (const evt of events) {
    if (evt.type !== 'signup_failed') continue;
    const key = String(evt.createdAt || '').slice(0, 10);
    if (byDate.has(key)) {
      byDate.get(key).failed += 1;
    }
  }

  return days;
}

function computeEmailCounts(logs = []) {
  const counts = {
    total: logs.length,
    outbound: 0,
    inbound: 0,
    sent: 0,
    delivered: 0,
    confirmed: 0,
    bounced: 0,
    failed: 0,
    received: 0,
  };
  for (const l of logs) {
    if (l.direction === 'inbound') {
      counts.inbound += 1;
      if (l.status === 'received') counts.received += 1;
      continue;
    }
    counts.outbound += 1;
    if (l.status === 'confirmed') {
      counts.confirmed += 1;
      counts.delivered += 1;
      counts.sent += 1;
    } else if (l.status === 'delivered' || l.status === 'opened' || l.status === 'clicked') {
      counts.delivered += 1;
      counts.sent += 1;
    } else if (l.status === 'bounced' || l.status === 'complained') {
      counts.bounced += 1;
    } else if (l.status === 'failed') {
      counts.failed += 1;
    } else {
      counts.sent += 1;
    }
  }
  return counts;
}

function csvCell(val) {
  let str = String(val ?? '');
  // Prevent CSV spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

export function getAdminSignups({ query = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const allUsers = Array.isArray(store.state.users) ? store.state.users : [];
  const allEvents = Array.isArray(store.state.signupEvents) ? store.state.signupEvents : [];
  const allEmailLogs = Array.isArray(store.state.emailLogs) ? store.state.emailLogs : [];
  const newsletter = Array.isArray(store.state.newsletter) ? [...store.state.newsletter].reverse() : [];
  const activeNewsletter = newsletter.filter((n) => n.status !== 'unsubscribed');
  const activeNewsletterCount = activeNewsletter.length;
  const newsletterCadenceCounts = {
    daily: activeNewsletter.filter((n) => !n.frequency || n.frequency === 'daily').length,
    dropsOnly: activeNewsletter.filter((n) => n.frequency === 'drops_only').length,
    weekly: activeNewsletter.filter((n) => n.frequency === 'weekly').length,
  };
  const digestRuns = Array.isArray(store.state.digestRuns) ? store.state.digestRuns.slice(0, 20) : [];

  const nowMs = Date.now();
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const cutoff7d = nowMs - 7 * 86_400_000;
  const cutoff30d = nowMs - 30 * 86_400_000;

  let verifiedUsers = 0;
  let twoFactorUsers = 0;
  let signupsToday = 0;
  let signups7d = 0;
  let signups30d = 0;

  for (const u of allUsers) {
    if (u.verified || u.phoneVerified) verifiedUsers += 1;
    if (u.twoFactorEnabled) twoFactorUsers += 1;
    const createdStr = String(u.createdAt || '');
    if (createdStr.slice(0, 10) === todayStr) signupsToday += 1;
    const ts = Date.parse(createdStr);
    if (Number.isFinite(ts)) {
      if (ts >= cutoff7d) signups7d += 1;
      if (ts >= cutoff30d) signups30d += 1;
    }
  }

  const totalUsers = allUsers.length;
  const pendingUsers = Math.max(0, totalUsers - verifiedUsers);
  const verificationRatePct = totalUsers ? Math.round((verifiedUsers / totalUsers) * 100) : 0;
  const emailCounts = computeEmailCounts(allEmailLogs);

  const filteredUsers = filterAdminUsers(allUsers, query).map(serializeAdminUser);
  const origin = resolvePublicOrigin(headers);

  return {
    status: 200,
    data: {
      ok: true,
      summary: {
        totalUsers,
        verifiedUsers,
        pendingUsers,
        twoFactorUsers,
        verificationRatePct,
        signupsToday,
        signups7d,
        signups30d,
        newsletterCount: activeNewsletterCount,
        newsletterTotalCount: newsletter.length,
        newsletterCadenceCounts,
        emailCounts,
      },
      dailySeries: buildDailySeries(allUsers, allEvents, 14),
      users: filteredUsers,
      totalFiltered: filteredUsers.length,
      events: allEvents.slice(0, 150),
      newsletter: newsletter.slice(0, 200),
      digestRuns,
      mailerStatus: getMailerStatus(),
      webhookUrl: `${origin}/api/webhooks/resend`,
    },
  };
}

export function exportAdminSignupsCsv({ query = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const allUsers = Array.isArray(store.state.users) ? store.state.users : [];
  const filtered = filterAdminUsers(allUsers, query).map(serializeAdminUser);

  const headerRow = [
    'ID',
    'Name',
    'Email',
    'Phone',
    'Verified',
    'Verified At',
    '2FA Enabled',
    '2FA Channel',
    'Email Delivery Status',
    'Last Message ID',
    'Locale',
    'Signup Method',
    'Signup Source',
    'Created At',
    'Last Login At',
  ];

  const rows = [
    headerRow.map(csvCell).join(','),
    ...filtered.map((u) =>
      [
        u.id,
        u.name,
        u.email,
        u.phone,
        u.verified ? 'yes' : 'no',
        u.verifiedAt || '',
        u.twoFactorEnabled ? 'yes' : 'no',
        u.twoFactorChannel,
        u.lastEmailStatus || '',
        u.lastEmailMessageId || '',
        u.locale,
        u.signupMethod,
        u.signupSource,
        u.createdAt || '',
        u.lastLoginAt || '',
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  const today = new Date().toISOString().slice(0, 10);
  return {
    status: 200,
    rawBody: `${rows.join('\r\n')}\r\n`,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="bestclothingdeals-signups-${today}.csv"`,
    },
  };
}

export function getAdminEmailLogs({ query = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const allLogs = Array.isArray(store.state.emailLogs) ? store.state.emailLogs : [];
  const direction = String(query?.direction || 'all').trim().toLowerCase();
  const status = String(query?.status || 'all').trim().toLowerCase();
  const q = String(query?.q || '').trim().toLowerCase();

  const filtered = allLogs.filter((l) => {
    if (direction !== 'all' && l.direction !== direction) return false;
    if (status !== 'all' && l.status !== status) return false;
    if (q) {
      const hay = `${l.to || ''} ${l.from || ''} ${l.subject || ''} ${l.messageId || ''} ${l.kind || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const origin = resolvePublicOrigin(headers);
  return {
    status: 200,
    data: {
      ok: true,
      counts: computeEmailCounts(allLogs),
      logs: filtered.slice(0, 150),
      mailerStatus: getMailerStatus(),
      webhookUrl: `${origin}/api/webhooks/resend`,
    },
  };
}

export async function sendAdminTestEmail({ body = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const adminUser = guard.user;
  const to = String(body?.to || adminUser.email || '').trim().toLowerCase();
  const locale = String(body?.locale || adminUser.locale || 'en-ca').toLowerCase();
  if (!EMAIL_RE.test(to)) {
    return { status: 400, data: { error: 'Please enter a valid recipient email address.' } };
  }

  const market = getMarket(locale);
  const code = generateSixDigitCode();
  const codeHash = hashOneTimeCode(code, to);
  const nonce = crypto.randomBytes(12).toString('hex');

  store.createAuthCode({
    target: to,
    purpose: 'admin_email_test',
    codeHash,
    nonce,
    ttlSeconds: EMAIL_TOKEN_TTL_SECONDS,
    meta: { adminUserId: adminUser.id, to },
  });

  const confirmToken = signJwt(
    {
      sub: adminUser.id,
      to,
      nonce,
      purpose: 'admin_email_test',
    },
    { expiresInSeconds: EMAIL_TOKEN_TTL_SECONDS }
  );

  const origin = resolvePublicOrigin(headers);
  const actionUrl = `${origin}/${market.locale}/admin?confirmTest=${encodeURIComponent(confirmToken)}`;

  let mailResult;
  try {
    mailResult = await sendAuthEmail({
      kind: 'test',
      to,
      toName: adminUser.name,
      code,
      actionUrl,
      lang: market.lang,
      idempotencyKey: `admin-test-${nonce}`,
    });
  } catch (err) {
    const provider = getActiveMailerProvider();
    const sender = getSender(provider);
    const failedLog = store.recordEmailLog({
      messageId: null,
      direction: 'outbound',
      kind: 'test',
      from: sender.email,
      to,
      subject: '2-Way Email Delivery Test',
      provider,
      userId: adminUser.id,
      challengeNonce: nonce,
      status: 'failed',
      error: err.message,
    });
    const domains = await fetchResendDomains();
    return {
      status: 502,
      data: {
        error: `Test email failed to send: ${err.message}`,
        emailLog: failedLog,
        domains,
        mailerStatus: getMailerStatus(),
      },
    };
  }

  const emailLog = store.recordEmailLog({
    messageId: mailResult.messageId || null,
    direction: 'outbound',
    kind: 'test',
    from: mailResult.from || getSender(mailResult.provider).email,
    to,
    subject: mailResult.subject || '2-Way Email Delivery Test',
    provider: mailResult.provider,
    userId: adminUser.id,
    challengeNonce: nonce,
    status: 'sent',
    detail:
      mailResult.provider === 'preview'
        ? 'Local preview test email generated'
        : `Accepted by ${mailResult.provider} (awaiting inbox confirmation)`,
  });

  const domains = await fetchResendDomains();
  const devPreview =
    isTestPreviewEnabled() && mailResult.provider === 'preview'
      ? { destination: to, code, actionUrl, token: confirmToken }
      : undefined;

  return {
    status: 200,
    data: {
      ok: true,
      to,
      from: emailLog.from,
      provider: mailResult.provider,
      messageId: mailResult.messageId || null,
      emailLog,
      domains,
      mailerStatus: getMailerStatus(),
      ...(devPreview ? { devPreview } : {}),
    },
  };
}

export function confirmAdminTestEmail({ body = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const rawToken = String(body?.token || '').trim();
  const to = String(body?.to || guard.user.email || '').trim().toLowerCase();
  const code = String(body?.code || '').trim();

  let nonce = '';
  let method = 'code';

  if (rawToken) {
    const check = verifyJwt(rawToken, { expectedPurpose: 'admin_email_test' });
    if (!check.valid) {
      return { status: 400, data: { error: 'This test confirmation link is invalid or has expired.' } };
    }
    const consumed = store.consumeAuthCodeByNonce({
      target: check.payload.to,
      purpose: 'admin_email_test',
      nonce: check.payload.nonce,
    });
    if (!consumed.valid) {
      return { status: 400, data: { error: 'This test confirmation link has already been used or expired.' } };
    }
    nonce = check.payload.nonce;
    method = 'link';
  } else if (EMAIL_RE.test(to) && /^\d{6}$/.test(code)) {
    const codeHash = hashOneTimeCode(code, to);
    const consumed = store.consumeAuthCodeRecord({
      target: to,
      purpose: 'admin_email_test',
      codeHash,
    });
    if (!consumed.valid) {
      return { status: 400, data: { error: 'Invalid or expired 6-digit test confirmation code.' } };
    }
    nonce = consumed.nonce || '';
    method = 'code';
  } else {
    return { status: 400, data: { error: 'Provide the 6-digit test code or confirmation link token.' } };
  }

  const updatedLog = nonce
    ? store.updateEmailLogEvent({
        challengeNonce: nonce,
        eventType: method === 'link' ? 'admin.test_confirmed_link' : 'admin.test_confirmed_code',
        status: 'confirmed',
        detail: `Round-trip sending & receiving confirmed by admin via ${method}`,
      })
    : null;

  return {
    status: 200,
    data: {
      ok: true,
      method,
      confirmedAt: updatedLog?.confirmedAt || new Date().toISOString(),
      emailLog: updatedLog,
    },
  };
}

export async function refreshAdminEmailLogStatus({ id = '', headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const log = store.getEmailLogById(id);
  if (!log) {
    return { status: 404, data: { error: 'Email log entry not found.' } };
  }

  if (log.provider !== 'resend' || !log.messageId) {
    return {
      status: 200,
      data: {
        ok: true,
        emailLog: log,
        liveCheck: {
          checked: false,
          reason:
            log.provider === 'preview'
              ? 'Preview mode email — configure RESEND_API_KEY for live Resend status lookups.'
              : 'Live status lookup requires a Resend messageId.',
        },
      },
    };
  }

  const live = await fetchResendEmailStatus(log.messageId);
  let updated = log;
  if (live.ok && live.status) {
    updated =
      store.updateEmailLogEvent({
        id: log.id,
        eventType: `email.${live.lastEvent || live.status}`,
        status: live.status,
        detail: `Verified directly via Resend API (${live.lastEvent || live.status})`,
      }) || log;
  }

  return {
    status: 200,
    data: {
      ok: true,
      emailLog: updated,
      liveCheck: {
        checked: true,
        ok: live.ok,
        lastEvent: live.lastEvent || null,
        reason: live.reason || '',
      },
    },
  };
}

export function previewAdminWeeklyDigest({ query = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const email = String(query?.email || guard.user.email || '').trim().toLowerCase();
  const sub = store.getNewsletterSubscriber(email) || {
    email,
    locale: guard.user.locale || 'en-ca',
    frequency: 'daily',
    minDiscountPct: 20,
    includeTodaysDrops: true,
    includeRecordLows: true,
    followedCategories: [],
    followedBrands: store.state.followedBrands || [],
    followedShops: [],
  };

  return {
    status: 200,
    data: {
      ok: true,
      subscriber: sub,
      matched: matchDealsForSubscriber(sub, { maxDeals: 8 }),
    },
  };
}

export async function sendAdminWeeklyDigest({ body = {}, headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const testOnly = Boolean(body?.testOnly);
  const force = Boolean(body?.force);
  const cadenceParam = String(body?.cadence || 'all').trim().toLowerCase();
  const cadences =
    cadenceParam === 'daily'
      ? ['daily', 'drops_only']
      : cadenceParam === 'weekly'
        ? ['weekly']
        : null;
  const origin = resolvePublicOrigin(headers);

  if (testOnly) {
    const targetEmail = String(body?.to || guard.user.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(targetEmail)) {
      return { status: 400, data: { error: 'Please provide a valid test email address.' } };
    }
    try {
      const result = await runDailyNewsletterBatch({
        origin,
        triggeredBy: `admin:${guard.user.email}`,
        testRecipient: {
          email: targetEmail,
          name: guard.user.name,
          userId: guard.user.id,
          locale: guard.user.locale || 'en-ca',
          frequency: cadenceParam === 'weekly' ? 'weekly' : 'daily',
        },
      });
      return { status: 200, data: result };
    } catch (err) {
      return { status: 502, data: { error: `Failed to send test daily newsletter: ${err.message}` } };
    }
  }

  try {
    const result = await runDailyNewsletterBatch({
      origin,
      triggeredBy: `admin:${guard.user.email}`,
      cadences,
      force,
    });
    return { status: 200, data: result };
  } catch (err) {
    return { status: 502, data: { error: `Daily newsletter batch failed: ${err.message}` } };
  }
}

export function exportAdminMailingListCsv({ headers = {} } = {}) {
  const guard = requireAdmin(headers);
  if (!guard.ok) return guard.response;

  const subs = Array.isArray(store.state.newsletter) ? [...store.state.newsletter].reverse() : [];
  const headerRow = [
    'ID',
    'Email',
    'Name',
    'Status',
    'Locale',
    'Frequency',
    'Min Discount %',
    'Followed Categories',
    'Followed Brands',
    'Followed Shops',
    'Digests Sent',
    'Last Digest Sent At',
    'Subscribed At',
  ];

  const rows = [
    headerRow.map(csvCell).join(','),
    ...subs.map((s) =>
      [
        s.id || '',
        s.email || '',
        s.name || '',
        s.status || 'active',
        s.locale || 'en-ca',
        s.frequency || 'weekly',
        s.minDiscountPct ?? 20,
        (s.followedCategories || []).join('; '),
        (s.followedBrands || []).join('; '),
        (s.followedShops || []).join('; '),
        s.digestsSentCount || 0,
        s.lastDigestSentAt || '',
        s.createdAt || '',
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  const today = new Date().toISOString().slice(0, 10);
  return {
    status: 200,
    rawBody: `${rows.join('\r\n')}\r\n`,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="bestclothingdeals-mailing-list-${today}.csv"`,
    },
  };
}
