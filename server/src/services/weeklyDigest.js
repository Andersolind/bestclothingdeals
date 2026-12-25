/**
 * Personalized Weekly Deals & Fresh Drops Mailing List Service.
 *
 * Matches in-stock clothing deals & price drops to each subscriber's followed
 * categories, brands, boutiques/shops, discount threshold, and market/currency,
 * renders responsive HTML + plain-text emails with signed Manage & One-Click
 * Unsubscribe links (RFC 8058), dispatches via Resend (or active mailer), and
 * records every delivery in `store.state.emailLogs`.
 */

import { store } from '../db/store.js';
import { getMarket, FX_TO_CAD } from '../config/markets.js';
import { signJwt } from './jwtAuth.js';
import { sendEmail, getActiveMailerProvider, getSender } from './mailer.js';

const MANAGE_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days for email footer links

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatMoney(cadAmount, locale = 'en-ca') {
  const market = getMarket(locale);
  const fx = FX_TO_CAD[market.currency] || 1;
  const converted = Number(cadAmount || 0) / fx;
  const num = Number.isFinite(converted) ? converted : 0;
  try {
    return new Intl.NumberFormat(market.hreflang, {
      style: 'currency',
      currency: market.currency,
      maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${market.currency} ${Math.round(num)}`;
  }
}

export function buildMailingTokens(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const manageToken = signJwt(
    { email: cleanEmail, purpose: 'mailing_manage' },
    { expiresInSeconds: MANAGE_TOKEN_TTL_SECONDS }
  );
  const unsubscribeToken = signJwt(
    { email: cleanEmail, purpose: 'mailing_unsubscribe' },
    { expiresInSeconds: MANAGE_TOKEN_TTL_SECONDS }
  );
  return { manageToken, unsubscribeToken };
}

/**
 * Selects and ranks personalized deals & drops for a subscriber based on their
 * followed categories, brands, shops, minimum discount %, frequency, and market.
 */
export function matchDealsForSubscriber(subscriber = {}, { maxDeals = 10 } = {}) {
  const market = getMarket(subscriber?.locale || 'en-ca');
  const activeCountry = String(market.country || 'CA').toUpperCase();
  const lang = market.lang || 'en';

  const followedCategories = new Set(
    (subscriber?.followedCategories || []).map((s) => String(s).toLowerCase())
  );
  const followedBrands = new Set(
    (subscriber?.followedBrands || []).map((s) => String(s).toLowerCase())
  );
  const followedShops = new Set(
    (subscriber?.followedShops || []).map((s) => String(s).toLowerCase())
  );
  const hasExplicitFollows =
    followedCategories.size > 0 || followedBrands.size > 0 || followedShops.size > 0;

  const minDiscount = Number.isFinite(Number(subscriber?.minDiscountPct))
    ? Number(subscriber.minDiscountPct)
    : 20;
  const dropsOnly = subscriber?.frequency === 'drops_only';
  const includeRecordLows = subscriber?.includeRecordLows !== false;

  const catNameBySlug = new Map(
    store.categories.map((c) => [c.slug, c.name?.[lang] || c.name?.en || c.slug])
  );

  // Scope to products available in / shipping to the subscriber's country
  const marketPool = store.products.filter((p) => {
    if (!p || !p.inStock) return false;
    return (p.offers || []).some((o) => {
      const shop = store.shopMap.get(o.shopSlug);
      const cc = shop?.country || o.country || 'CA';
      const shipsTo = shop?.shipsTo || [cc];
      return cc === activeCountry || shipsTo.includes(activeCountry);
    });
  });

  const pool = marketPool.length >= 6 ? marketPool : store.products.filter((p) => p && p.inStock);

  const scored = [];
  for (const p of pool) {
    const isRecordLow = p.bestPrice <= p.allTimeLow * 1.01;
    const isFreshDrop = Boolean(p.isTodaysDrop || Number(p.dailyDropDollars) > 0);
    if (dropsOnly && !isFreshDrop && !(includeRecordLows && isRecordLow)) {
      continue;
    }
    if (p.discountPct < minDiscount && !(includeRecordLows && isRecordLow && p.discountPct >= 10)) {
      continue;
    }

    const reasons = [];
    let followBoost = 0;

    if (followedBrands.has(String(p.brandSlug || '').toLowerCase())) {
      followBoost += 45;
      reasons.push(`Brand: ${p.brandName}`);
    }
    if (followedCategories.has(String(p.categorySlug || '').toLowerCase())) {
      followBoost += 28;
      reasons.push(`Category: ${catNameBySlug.get(p.categorySlug) || p.categorySlug}`);
    }
    const matchingShopOffer = (p.offers || []).find((o) =>
      followedShops.has(String(o.shopSlug || '').toLowerCase())
    );
    if (matchingShopOffer) {
      const shop = store.shopMap.get(matchingShopOffer.shopSlug);
      followBoost += 28;
      reasons.push(`Boutique: ${shop?.name || matchingShopOffer.shopSlug}`);
    }

    const matchedFollow = !hasExplicitFollows || followBoost > 0;
    const dealScore = store.computeDealScore(p);
    const totalScore =
      followBoost +
      dealScore +
      (isRecordLow && includeRecordLows ? 18 : 0) +
      (isFreshDrop ? 14 : 0) +
      Number(p.dailyDropPct || 0) * 0.6 +
      Number(p.discountPct || 0) * 0.4;

    scored.push({
      product: p,
      matchedFollow,
      reasons,
      isRecordLow,
      isFreshDrop,
      totalScore,
    });
  }

  scored.sort((a, b) => b.totalScore - a.totalScore);

  const strictMatches = scored.filter((item) => item.matchedFollow);
  const chosen = strictMatches.length
    ? strictMatches.slice(0, maxDeals)
    : scored.slice(0, Math.min(6, maxDeals));

  const serializeMatched = (item) => {
    const card = store.serializeCard(item.product, activeCountry);
    return {
      slug: card.slug,
      brandSlug: card.brandSlug,
      brandName: card.brandName,
      categorySlug: card.categorySlug,
      name: card.name,
      image: card.image,
      bestPrice: card.bestPrice,
      regularPrice: card.regularPrice,
      discountPct: card.discountPct,
      dailyDropDollars: card.dailyDropDollars,
      dailyDropPct: card.dailyDropPct,
      bestShopName: card.bestShopName,
      bestShopSlug: card.bestShopSlug,
      isRecordLow: item.isRecordLow,
      isFreshDrop: item.isFreshDrop,
      matchedFollow: item.matchedFollow,
      matchReasons: item.reasons,
      formattedPrice: formatMoney(card.bestPrice, market.locale),
      formattedRegularPrice: formatMoney(card.regularPrice, market.locale),
    };
  };

  const deals = chosen.map(serializeMatched);
  const freshDrops = deals.filter((d) => d.isFreshDrop || d.isRecordLow);

  return {
    locale: market.locale,
    currency: market.currency,
    hasExplicitFollows,
    strictMatchCount: strictMatches.length,
    usedMarketFallback: hasExplicitFollows && strictMatches.length === 0,
    deals,
    freshDrops,
  };
}

function summarizeFollows(subscriber, lang = 'en') {
  const parts = [];
  const catMap = new Map(store.categories.map((c) => [c.slug, c.name?.[lang] || c.name?.en || c.slug]));
  for (const slug of subscriber.followedCategories || []) {
    parts.push(catMap.get(slug) || slug);
  }
  for (const slug of subscriber.followedBrands || []) {
    const b = store.brandMap.get(slug);
    parts.push(b?.name || slug);
  }
  for (const slug of subscriber.followedShops || []) {
    const s = store.shopMap.get(slug);
    parts.push(s?.name || slug);
  }
  return parts;
}

const DIGEST_COPY = {
  en: {
    eyebrow: 'BEST CLOTHING DEALS · WEEKLY DROPS DIGEST',
    heading: 'Your Weekly Clothing Deals & Price Drops',
    intro: 'Fresh markdowns and verified record lows matched to the brands, categories, and boutiques you follow.',
    followingLabel: 'Following',
    allMarketLabel: 'All top deals in your market',
    shopDealCta: 'Compare deal →',
    manageCta: 'Update what you follow',
    unsubCta: 'One-click unsubscribe',
    welcomeSubject: 'You’re on the Best Clothing Deals Weekly Drops List',
    welcomeHeading: 'Weekly Deals & Drops Activated',
    welcomeIntro: 'Every week we’ll send you the best verified clothing markdowns and record lows matching your follows. Here is a quick preview of live deals matching your preferences right now:',
  },
  fr: {
    eyebrow: 'BEST CLOTHING DEALS · INFOLETTRE HEBDOMADAIRE',
    heading: 'Vos rabais mode et baisses de prix de la semaine',
    intro: 'Nouvelles baisses de prix et planchers historiques sélectionnés selon vos marques, catégories et boutiques suivies.',
    followingLabel: 'Vos suivis',
    allMarketLabel: 'Meilleurs rabais de votre marché',
    shopDealCta: 'Voir le rabais →',
    manageCta: 'Modifier mes préférences',
    unsubCta: 'Se désabonner en un clic',
    welcomeSubject: 'Vous êtes inscrit aux baisses hebdomadaires — Best Clothing Deals',
    welcomeHeading: 'Infolettre hebdomadaire activée',
    welcomeIntro: 'Chaque semaine, recevez les meilleurs rabais vêtements et chaussures correspondant à vos suivis. Voici un aperçu des aubaines en cours :',
  },
  pt: {
    eyebrow: 'BEST CLOTHING DEALS · RESUMO SEMANAL',
    heading: 'As suas promoções e descidas de preço da semana',
    intro: 'Novos descontos e mínimos históricos selecionados de acordo com as marcas, categorias e lojas que segue.',
    followingLabel: 'A seguir',
    allMarketLabel: 'Melhores ofertas do seu mercado',
    shopDealCta: 'Ver oferta →',
    manageCta: 'Gerir preferências',
    unsubCta: 'Cancelar subscrição',
    welcomeSubject: 'Subscrição semanal confirmada — Best Clothing Deals',
    welcomeHeading: 'Lista semanal de ofertas ativada',
    welcomeIntro: 'Todas as semanas enviaremos os melhores descontos e descidas de preço de acordo com os seus interesses:',
  },
  it: {
    eyebrow: 'BEST CLOTHING DEALS · AGGIORNAMENTO SETTIMANALE',
    heading: 'Le tue offerte e i ribassi della settimana',
    intro: 'Nuovi sconti e minimi storici selezionati in base ai brand, categorie e boutique che segui.',
    followingLabel: 'Seguiti',
    allMarketLabel: 'Migliori offerte del tuo mercato',
    shopDealCta: 'Vedi offerta →',
    manageCta: 'Gestisci preferenze',
    unsubCta: 'Disiscriviti in un clic',
    welcomeSubject: 'Iscrizione settimanale confermata — Best Clothing Deals',
    welcomeHeading: 'Lista settimanale attiva',
    welcomeIntro: 'Ogni settimana riceverai i migliori sconti e ribassi in base ai tuoi interessi:',
  },
};

export function buildWeeklyDigestEmail({
  subscriber,
  matched,
  origin = 'https://bestclothingdeals.com',
  isWelcome = false,
}) {
  const market = getMarket(subscriber?.locale || 'en-ca');
  const lang = ['en', 'fr', 'pt', 'it'].includes(market.lang) ? market.lang : 'en';
  const copy = DIGEST_COPY[lang] || DIGEST_COPY.en;
  const cleanOrigin = String(origin || 'https://bestclothingdeals.com').replace(/\/+$/, '');
  const { manageToken, unsubscribeToken } = buildMailingTokens(subscriber.email);

  const manageUrl = `${cleanOrigin}/${market.locale}/mailing-list?token=${encodeURIComponent(manageToken)}`;
  const unsubscribeUrl = `${cleanOrigin}/${market.locale}/mailing-list?unsubscribe=${encodeURIComponent(unsubscribeToken)}`;
  const oneClickApiUnsub = `${cleanOrigin}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

  const follows = summarizeFollows(subscriber, lang);
  const followsSummary = follows.length ? follows.slice(0, 10).join(' · ') : copy.allMarketLabel;

  const deals = (matched?.deals || []).slice(0, isWelcome ? 4 : 8);
  const topDiscount = deals.reduce((m, d) => Math.max(m, Number(d.discountPct || 0)), 0);

  const subject = isWelcome
    ? copy.welcomeSubject
    : `${deals.length} Weekly Clothing Drops${topDiscount > 0 ? ` (up to -${topDiscount}% off)` : ''} — Best Clothing Deals`;

  const dealRowsHtml = deals
    .map((deal) => {
      const title = deal.name?.[lang] || deal.name?.en || deal.slug;
      const productUrl = `${cleanOrigin}/${market.locale}/product/${encodeURIComponent(deal.slug)}?utm_source=weekly_digest&utm_medium=email`;
      const badges = [
        deal.discountPct > 0 ? `-${deal.discountPct}%` : '',
        deal.isRecordLow ? 'RECORD LOW' : '',
        ...(deal.matchReasons || []).slice(0, 1),
      ]
        .filter(Boolean)
        .map(
          (b) =>
            `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:rgba(240,196,77,0.16);color:#f0c44d;font-size:11px;font-weight:700;margin-right:6px;">${escapeHtml(b)}</span>`
        )
        .join('');

      return `<tr>
        <td style="padding:14px;border-bottom:1px solid rgba(255,255,255,0.08);">
          <div style="margin-bottom:6px;">${badges}</div>
          <div style="font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#34d399;font-weight:700;">${escapeHtml(deal.brandName)}</div>
          <div style="font-size:16px;font-weight:700;color:#f4f5f7;margin:3px 0 6px;">
            <a href="${escapeHtml(productUrl)}" style="color:#f4f5f7;text-decoration:none;">${escapeHtml(title)}</a>
          </div>
          <div style="font-size:14px;color:#9ca3af;margin-bottom:10px;">
            <strong style="font-size:18px;color:#f0c44d;">${escapeHtml(deal.formattedPrice)}</strong>
            ${deal.regularPrice > deal.bestPrice ? `<span style="text-decoration:line-through;margin-left:8px;color:#6b7280;">${escapeHtml(deal.formattedRegularPrice)}</span>` : ''}
            <span style="margin-left:8px;">at ${escapeHtml(deal.bestShopName)}</span>
          </div>
          <a href="${escapeHtml(productUrl)}" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#f0c44d;color:#08090d;font-weight:700;font-size:13px;text-decoration:none;">
            ${escapeHtml(copy.shopDealCta)}
          </a>
        </td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="${lang}">
  <body style="margin:0;padding:20px;background:#08090d;color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#10121a;border:1px solid rgba(240,196,77,0.35);border-radius:18px;overflow:hidden;">
      <div style="padding:26px 26px 18px;border-bottom:1px solid rgba(255,255,255,0.09);">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#f0c44d;margin-bottom:8px;">
          ${escapeHtml(copy.eyebrow)}
        </div>
        <h1 style="margin:0 0 10px;font-size:24px;line-height:1.2;color:#f4f5f7;">
          ${escapeHtml(isWelcome ? copy.welcomeHeading : copy.heading)}
        </h1>
        <p style="margin:0 0 12px;font-size:14.5px;line-height:1.55;color:#9ca3af;">
          ${escapeHtml(isWelcome ? copy.welcomeIntro : copy.intro)}
        </p>
        <div style="padding:10px 12px;border-radius:10px;background:#050609;border:1px solid rgba(255,255,255,0.1);font-size:12.5px;color:#d1d5db;">
          <strong style="color:#f0c44d;">${escapeHtml(copy.followingLabel)}:</strong> ${escapeHtml(followsSummary)} · Min -${Number(subscriber.minDiscountPct || 0)}% · ${escapeHtml(market.currency)}
        </div>
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${dealRowsHtml || `<tr><td style="padding:20px;color:#9ca3af;">Visit Best Clothing Deals to explore live markdowns.</td></tr>`}
      </table>
      <div style="padding:20px 26px;background:#050609;border-top:1px solid rgba(255,255,255,0.08);font-size:12.5px;color:#9ca3af;">
        <div style="margin-bottom:10px;">
          <a href="${escapeHtml(manageUrl)}" style="color:#f0c44d;font-weight:700;text-decoration:none;margin-right:16px;">${escapeHtml(copy.manageCta)}</a>
          <a href="${escapeHtml(unsubscribeUrl)}" style="color:#9ca3af;text-decoration:underline;">${escapeHtml(copy.unsubCta)}</a>
        </div>
        <div>Best Clothing Deals · Personalized Weekly Deals &amp; Drops Digest</div>
      </div>
    </div>
  </body>
</html>`;

  const textLines = [
    isWelcome ? copy.welcomeHeading : copy.heading,
    '',
    isWelcome ? copy.welcomeIntro : copy.intro,
    `${copy.followingLabel}: ${followsSummary}`,
    '',
    ...deals.map((d) => {
      const title = d.name?.[lang] || d.name?.en || d.slug;
      return `- ${d.brandName} ${title}: ${d.formattedPrice} (-${d.discountPct}%) at ${d.bestShopName} — ${cleanOrigin}/${market.locale}/product/${d.slug}`;
    }),
    '',
    `${copy.manageCta}: ${manageUrl}`,
    `${copy.unsubCta}: ${unsubscribeUrl}`,
  ];

  return {
    subject,
    html,
    text: textLines.join('\n'),
    manageUrl,
    unsubscribeUrl,
    headers: {
      'List-Unsubscribe': `<${oneClickApiUnsub}>, <${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

export async function sendSubscriberDigestEmail({
  subscriber,
  origin = 'https://bestclothingdeals.com',
  isWelcome = false,
}) {
  const matched = matchDealsForSubscriber(subscriber, { maxDeals: isWelcome ? 4 : 8 });
  const emailPayload = buildWeeklyDigestEmail({ subscriber, matched, origin, isWelcome });
  const kind = isWelcome ? 'mailing_welcome' : 'weekly_digest';
  const idempotencyKey = `${kind}-${subscriber.id}-${new Date().toISOString().slice(0, 10)}`;

  let mailResult;
  try {
    mailResult = await sendEmail({
      to: subscriber.email,
      toName: subscriber.name || '',
      subject: emailPayload.subject,
      html: emailPayload.html,
      text: emailPayload.text,
      meta: {
        kind,
        actionUrl: emailPayload.manageUrl,
        idempotencyKey,
        headers: emailPayload.headers,
      },
    });
  } catch (err) {
    const provider = getActiveMailerProvider();
    const sender = getSender(provider);
    store.recordEmailLog({
      messageId: null,
      direction: 'outbound',
      kind,
      from: sender.email,
      to: subscriber.email,
      subject: emailPayload.subject,
      provider,
      userId: subscriber.userId || '',
      status: 'failed',
      error: err.message,
    });
    throw err;
  }

  const emailLog = store.recordEmailLog({
    messageId: mailResult.messageId || null,
    direction: 'outbound',
    kind,
    from: mailResult.from || getSender(mailResult.provider).email,
    to: subscriber.email,
    subject: emailPayload.subject,
    provider: mailResult.provider,
    userId: subscriber.userId || '',
    status: 'sent',
    detail: isWelcome
      ? `Mailing list welcome sent (${matched.deals.length} matching preview deals)`
      : `Weekly digest sent (${matched.deals.length} matched deals)`,
  });

  if (!isWelcome) {
    store.recordDigestSent({
      email: subscriber.email,
      dealsCount: matched.deals.length,
    });
  }

  return {
    ok: true,
    provider: mailResult.provider,
    messageId: mailResult.messageId || null,
    emailLogId: emailLog.id,
    dealsCount: matched.deals.length,
    manageUrl: emailPayload.manageUrl,
    unsubscribeUrl: emailPayload.unsubscribeUrl,
    matched,
  };
}

/**
 * Runs a personalized weekly digest campaign across all active mailing list subscribers
 * (or a single test recipient when `testRecipient` is specified).
 */
export async function runWeeklyDigestBatch({
  origin = 'https://bestclothingdeals.com',
  triggeredBy = 'schedule',
  testRecipient = null,
  force = false,
  minIntervalDays = 6,
} = {}) {
  if (testRecipient) {
    const existing = store.getNewsletterSubscriber(testRecipient.email);
    const sub = existing || {
      id: `test-${Date.now().toString(36)}`,
      email: testRecipient.email,
      name: testRecipient.name || 'Admin',
      userId: testRecipient.userId || '',
      locale: testRecipient.locale || 'en-ca',
      frequency: 'weekly',
      minDiscountPct: 20,
      includeTodaysDrops: true,
      includeRecordLows: true,
      followedCategories: [],
      followedBrands: store.state.followedBrands || [],
      followedShops: [],
    };
    const res = await sendSubscriberDigestEmail({ subscriber: sub, origin, isWelcome: false });
    const run = store.recordDigestRun({
      triggeredBy,
      testOnly: true,
      totalSubscribers: 1,
      sentCount: 1,
      skippedCount: 0,
      failedCount: 0,
    });
    return {
      ok: true,
      testOnly: true,
      run,
      results: [{ email: sub.email, ok: true, dealsCount: res.dealsCount, messageId: res.messageId, provider: res.provider }],
    };
  }

  const subscribers = store.getActiveNewsletterSubscribers();
  const minIntervalMs = Math.max(0, Number(minIntervalDays) || 6) * 86_400_000;
  const nowMs = Date.now();

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const results = [];

  for (const sub of subscribers) {
    if (!force && sub.lastDigestSentAt) {
      const lastTs = Date.parse(sub.lastDigestSentAt);
      if (Number.isFinite(lastTs) && nowMs - lastTs < minIntervalMs) {
        skippedCount += 1;
        results.push({ email: sub.email, skipped: true, reason: 'Already sent within last 6 days' });
        continue;
      }
    }

    try {
      const res = await sendSubscriberDigestEmail({ subscriber: sub, origin, isWelcome: false });
      sentCount += 1;
      results.push({
        email: sub.email,
        ok: true,
        dealsCount: res.dealsCount,
        messageId: res.messageId,
        provider: res.provider,
      });
    } catch (err) {
      failedCount += 1;
      results.push({ email: sub.email, ok: false, error: err.message });
    }
  }

  const run = store.recordDigestRun({
    triggeredBy,
    testOnly: false,
    totalSubscribers: subscribers.length,
    sentCount,
    skippedCount,
    failedCount,
  });

  return {
    ok: true,
    testOnly: false,
    run,
    results,
  };
}
