/**
 * Personalized Daily Drops & Deal Intelligence Newsletter API routes.
 *
 * Supports:
 * - Direct email signup (no account required) with daily (default), drops-only, or weekly cadence
 * - Custom followed categories, brands, boutiques & discount floor
 * - Live preview of both matched drop details AND the exact rendered HTML/plain-text email
 * - Loading & updating preferences (via signed-in JWT session OR signed email manage token)
 * - One-click unsubscribe & resubscribe (RFC 8058 compatible)
 */

import { store } from '../db/store.js';
import { getMarket } from '../config/markets.js';
import { verifyJwt } from '../services/jwtAuth.js';
import { getAuthenticatedUserFromHeaders, resolvePublicOrigin } from './auth.js';
import {
  normalizeNewsletterFrequency,
  matchDealsForSubscriber,
  buildDailyNewsletterEmail,
  sendSubscriberDigestEmail,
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

function resolveTargetEmail({ query = {}, body = {}, headers = {}, allowUnsubscribeToken = false } = {}) {
  const token = String(body?.token || query?.token || body?.unsubscribe || query?.unsubscribe || '').trim();
  if (token) {
    const checkManage = verifyJwt(token, { expectedPurpose: 'mailing_manage' });
    if (checkManage.valid && checkManage.payload?.email) {
      return { email: String(checkManage.payload.email).toLowerCase(), via: 'token', user: null };
    }
    if (allowUnsubscribeToken) {
      const checkUnsub = verifyJwt(token, { expectedPurpose: 'mailing_unsubscribe' });
      if (checkUnsub.valid && checkUnsub.payload?.email) {
        return { email: String(checkUnsub.payload.email).toLowerCase(), via: 'unsubscribe_token', user: null };
      }
    }
    return { email: '', error: 'This mailing list link is invalid or has expired.' };
  }

  const user = getAuthenticatedUserFromHeaders(headers);
  if (user?.email) {
    return { email: user.email.toLowerCase(), via: 'session', user };
  }

  return { email: '', via: 'guest', user: null };
}

function buildOptionsCatalog(locale = 'en-ca') {
  const market = getMarket(locale);
  const country = market.country || 'CA';

  const categories = store.getCategoryCounts().map((c) => ({
    slug: c.slug,
    name: c.name,
    dealCount: c.dealCount,
  }));

  const brands = store.brands
    .map((b) => ({
      slug: b.slug,
      name: b.name,
      country: b.country || 'Canada',
      marquee: Boolean(b.marquee),
      dealCount: store.products.filter((p) => p.brandSlug === b.slug && p.inStock).length,
    }))
    .filter((b) => b.dealCount > 0)
    .sort((a, b) => Number(b.marquee) - Number(a.marquee) || b.dealCount - a.dealCount || a.name.localeCompare(b.name))
    .slice(0, 60);

  const shops = store.shops
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      city: s.city || '',
      country: s.country || 'CA',
      partner: Boolean(s.partner),
      dealCount: store.products.filter((p) => p.inStock && p.offers.some((o) => o.shopSlug === s.slug)).length,
    }))
    .filter((s) => s.dealCount > 0)
    .sort(
      (a, b) =>
        Number(b.country === country) - Number(a.country === country) ||
        Number(b.partner) - Number(a.partner) ||
        b.dealCount - a.dealCount ||
        a.name.localeCompare(b.name)
    )
    .slice(0, 40);

  return { categories, brands, shops };
}

export async function subscribeNewsletter({ body = {}, headers = {} } = {}) {
  try {
    const authUser = getAuthenticatedUserFromHeaders(headers);
    const email = String(body?.email || authUser?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return { status: 400, data: { error: 'Please enter a valid email address.' } };
    }

    const locale = getMarket(body?.locale || authUser?.locale || 'en-ca').locale;
    const result = store.upsertNewsletterSubscription({
      email,
      name: body?.name ?? authUser?.name,
      userId: authUser?.id || '',
      locale,
      frequency: normalizeNewsletterFrequency(body?.frequency, 'daily'),
      minDiscountPct: body?.minDiscountPct,
      includeTodaysDrops: body?.includeTodaysDrops,
      includeRecordLows: body?.includeRecordLows,
      followedCategories: body?.followedCategories,
      followedBrands: body?.followedBrands,
      followedShops: body?.followedShops,
      status: 'active',
    });

    const origin = resolvePublicOrigin(headers);
    const matched = matchDealsForSubscriber(result.subscriber, { maxDeals: 8 });
    const emailDraft = buildDailyNewsletterEmail({
      subscriber: result.subscriber,
      matched,
      origin,
      isWelcome: false,
    });

    let emailSent = false;
    let deliveryProvider = null;
    let messageId = null;
    let devPreview;

    // Send instant welcome/confirmation email with today's detailed drops for fresh signups
    if (!result.alreadySubscribed || body?.sendWelcomeEmail === true) {
      try {
        const sent = await sendSubscriberDigestEmail({
          subscriber: result.subscriber,
          origin,
          isWelcome: true,
        });
        emailSent = true;
        deliveryProvider = sent.provider;
        messageId = sent.messageId;
        if (isTestPreviewEnabled() && sent.provider === 'preview') {
          devPreview = {
            manageUrl: sent.manageUrl,
            unsubscribeUrl: sent.unsubscribeUrl,
            dealsCount: sent.dealsCount,
            subject: sent.subject,
          };
        }
      } catch {
        emailSent = false;
      }
    }

    return {
      status: 201,
      data: {
        ok: true,
        email: result.email,
        alreadySubscribed: result.alreadySubscribed,
        subscriber: result.subscriber,
        matchedDealsPreview: matched,
        emailPreview: {
          subject: emailDraft.subject,
          preheader: emailDraft.preheader,
          editionDate: emailDraft.editionDate,
          editionDateFormatted: emailDraft.editionDateFormatted,
          frequency: emailDraft.frequency,
          html: emailDraft.html,
          text: emailDraft.text,
        },
        emailSent,
        deliveryProvider,
        messageId,
        ...(devPreview ? { devPreview } : {}),
      },
    };
  } catch (err) {
    return { status: 400, data: { error: err.message } };
  }
}

export function getNewsletterPreferences({ query = {}, headers = {} } = {}) {
  const target = resolveTargetEmail({ query, headers, allowUnsubscribeToken: true });
  if (target.error) {
    return { status: 401, data: { error: target.error } };
  }

  const requestedLocale = String(query?.locale || target.user?.locale || 'en-ca').toLowerCase();
  const market = getMarket(requestedLocale);

  const existing = target.email ? store.getNewsletterSubscriber(target.email) : null;
  const subscriber = existing || {
    email: target.email || '',
    name: target.user?.name || '',
    status: 'not_subscribed',
    locale: market.locale,
    frequency: 'daily',
    minDiscountPct: 20,
    includeTodaysDrops: true,
    includeRecordLows: true,
    followedCategories: [],
    followedBrands: [...(store.state.followedBrands || [])],
    followedShops: [],
    lastDigestSentAt: null,
    digestsSentCount: 0,
  };

  const origin = resolvePublicOrigin(headers);
  const preview = matchDealsForSubscriber(subscriber, { maxDeals: 8 });
  const emailDraft = buildDailyNewsletterEmail({
    subscriber,
    matched: preview,
    origin,
    isWelcome: false,
  });
  const options = buildOptionsCatalog(subscriber.locale || market.locale);

  return {
    status: 200,
    data: {
      ok: true,
      subscribed: Boolean(existing && existing.status === 'active'),
      subscriber,
      matchedDealsPreview: preview,
      emailPreview: {
        subject: emailDraft.subject,
        preheader: emailDraft.preheader,
        editionDate: emailDraft.editionDate,
        editionDateFormatted: emailDraft.editionDateFormatted,
        frequency: emailDraft.frequency,
        html: emailDraft.html,
        text: emailDraft.text,
      },
      options,
      userFollowedBrands: store.state.followedBrands || [],
    },
  };
}

export function updateNewsletterPreferences({ body = {}, headers = {} } = {}) {
  const target = resolveTargetEmail({ body, headers });
  if (target.error) {
    return { status: 401, data: { error: target.error } };
  }

  const email = target.email || String(body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { status: 400, data: { error: 'Please sign in or enter a valid email address.' } };
  }

  // Prevent unauthenticated modification of someone else's active preferences without a signed token or matching session
  if (!target.email && store.getNewsletterSubscriber(email)) {
    return {
      status: 401,
      data: { error: 'Please sign in or open the Manage Preferences link from your email to update an existing subscription.' },
    };
  }

  const locale = getMarket(body?.locale || target.user?.locale || 'en-ca').locale;
  const result = store.upsertNewsletterSubscription({
    email,
    name: body?.name ?? target.user?.name,
    userId: target.user?.id || '',
    locale,
    frequency: body?.frequency,
    minDiscountPct: body?.minDiscountPct,
    includeTodaysDrops: body?.includeTodaysDrops,
    includeRecordLows: body?.includeRecordLows,
    followedCategories: body?.followedCategories,
    followedBrands: body?.followedBrands,
    followedShops: body?.followedShops,
    status: body?.status === 'unsubscribed' ? 'unsubscribed' : 'active',
  });

  const origin = resolvePublicOrigin(headers);
  const matched = matchDealsForSubscriber(result.subscriber, { maxDeals: 8 });
  const emailDraft = buildDailyNewsletterEmail({
    subscriber: result.subscriber,
    matched,
    origin,
    isWelcome: false,
  });

  return {
    status: 200,
    data: {
      ok: true,
      subscribed: result.subscriber.status === 'active',
      subscriber: result.subscriber,
      matchedDealsPreview: matched,
      emailPreview: {
        subject: emailDraft.subject,
        preheader: emailDraft.preheader,
        editionDate: emailDraft.editionDate,
        editionDateFormatted: emailDraft.editionDateFormatted,
        frequency: emailDraft.frequency,
        html: emailDraft.html,
        text: emailDraft.text,
      },
    },
  };
}

export function previewNewsletterMatches({ body = {}, headers = {} } = {}) {
  const authUser = getAuthenticatedUserFromHeaders(headers);
  const locale = getMarket(body?.locale || authUser?.locale || 'en-ca').locale;
  const draft = {
    email: String(body?.email || authUser?.email || 'preview@bestclothingdeals.com').trim().toLowerCase(),
    locale,
    frequency: normalizeNewsletterFrequency(body?.frequency, 'daily'),
    minDiscountPct: Number.isFinite(Number(body?.minDiscountPct)) ? Number(body.minDiscountPct) : 20,
    includeTodaysDrops: body?.includeTodaysDrops !== false,
    includeRecordLows: body?.includeRecordLows !== false,
    followedCategories: Array.isArray(body?.followedCategories) ? body.followedCategories : [],
    followedBrands: Array.isArray(body?.followedBrands) ? body.followedBrands : [],
    followedShops: Array.isArray(body?.followedShops) ? body.followedShops : [],
  };
  const origin = resolvePublicOrigin(headers);
  const matched = matchDealsForSubscriber(draft, { maxDeals: 8 });
  const emailDraft = buildDailyNewsletterEmail({
    subscriber: draft,
    matched,
    origin,
    isWelcome: false,
  });
  return {
    status: 200,
    data: {
      ok: true,
      matchedDealsPreview: matched,
      emailPreview: {
        subject: emailDraft.subject,
        preheader: emailDraft.preheader,
        editionDate: emailDraft.editionDate,
        editionDateFormatted: emailDraft.editionDateFormatted,
        frequency: emailDraft.frequency,
        html: emailDraft.html,
        text: emailDraft.text,
      },
    },
  };
}

export function unsubscribeFromNewsletter({ body = {}, query = {}, headers = {} } = {}) {
  const target = resolveTargetEmail({ body, query, headers, allowUnsubscribeToken: true });
  if (target.error) {
    return { status: 400, data: { error: target.error } };
  }
  if (!target.email) {
    return {
      status: 400,
      data: { error: 'Please use the unsubscribe link from your email or sign in first.' },
    };
  }

  const updated = store.unsubscribeNewsletter(target.email);
  if (!updated) {
    return {
      status: 200,
      data: { ok: true, email: target.email, status: 'unsubscribed', alreadyUnsubscribed: true },
    };
  }

  return {
    status: 200,
    data: {
      ok: true,
      email: updated.email,
      status: updated.status,
      subscriber: updated,
    },
  };
}
