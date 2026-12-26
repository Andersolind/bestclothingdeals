/**
 * Personalized Daily Clothing Drops & Deal Intelligence Newsletter Service.
 *
 * Builds rich, detailed daily (and optional weekly / drops-only) newsletter
 * emails containing:
 * - Daily Market Briefing (edition date, today's drops, 180-day record lows,
 *   average discount, tracked boutiques)
 * - Detailed Drop Cards (thumbnail, discount %, 24h price drop, 180-day record
 *   low & range, Deal Score, price verdict, exact dollar savings, product
 *   summary, best boutique + city + shipping note, multi-shop comparison,
 *   in-stock sizes, colors, SKU, and direct CTAs)
 * - Signed Manage Preferences & RFC 8058 One-Click Unsubscribe links
 */

import { store } from '../db/store.js';
import { getMarket, FX_TO_CAD } from '../config/markets.js';
import { signJwt } from './jwtAuth.js';
import { sendEmail, getActiveMailerProvider, getSender } from './mailer.js';

const MANAGE_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days for email footer links

export function normalizeNewsletterFrequency(raw, fallback = 'daily') {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'daily' || val === 'drops_only' || val === 'weekly') return val;
  return fallback;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function safeHttpsUrl(url) {
  const raw = String(url || '').trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(raw) ? raw : '';
}

function truncateClean(text, maxLen = 150) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\-–—]+$/, '').trim()}…`;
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

function formatEditionDate(date = new Date(), locale = 'en-ca') {
  const market = getMarket(locale);
  try {
    return new Intl.DateTimeFormat(market.hreflang, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function formatShortDate(date = new Date(), locale = 'en-ca') {
  const market = getMarket(locale);
  try {
    return new Intl.DateTimeFormat(market.hreflang, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return date.toISOString().slice(5, 10);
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

function computeVerdict(product) {
  const span = Math.max(1, (product.allTimeHigh || product.regularPrice) - (product.allTimeLow || product.bestPrice));
  const positionPct = Math.round(((product.bestPrice - (product.allTimeLow || product.bestPrice)) / span) * 100);
  if (product.bestPrice <= (product.allTimeLow || product.bestPrice) * 1.01) {
    return { verdict: 'record', positionPct: 0 };
  }
  if (positionPct <= 35) return { verdict: 'good', positionPct };
  if (positionPct >= 75) return { verdict: 'high', positionPct };
  return { verdict: 'average', positionPct };
}

function extractInStockSizes(product) {
  const out = [];
  for (const s of product?.sizes || []) {
    if (s && typeof s === 'object') {
      if (s.inStock === false) continue;
      const lbl = String(s.label || '').trim();
      if (lbl && !out.includes(lbl)) out.push(lbl);
    } else {
      const lbl = String(s || '').trim();
      if (lbl && !out.includes(lbl)) out.push(lbl);
    }
    if (out.length >= 8) break;
  }
  return out;
}

function extractColorNames(product) {
  const out = [];
  for (const c of product?.colors || []) {
    const lbl = typeof c === 'string' ? c.trim() : String(c?.name || c?.label || '').trim();
    if (lbl && !out.includes(lbl)) out.push(lbl);
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Selects, ranks, and enriches personalized daily drops & deals for a subscriber,
 * along with a live market briefing snapshot for the subscriber's locale.
 */
export function matchDealsForSubscriber(subscriber = {}, { maxDeals = 10 } = {}) {
  const market = getMarket(subscriber?.locale || 'en-ca');
  const activeCountry = String(market.country || 'CA').toUpperCase();
  const lang = ['en', 'fr', 'pt', 'it'].includes(market.lang) ? market.lang : 'en';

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

  const frequency = normalizeNewsletterFrequency(subscriber?.frequency, 'daily');
  const minDiscount = Number.isFinite(Number(subscriber?.minDiscountPct))
    ? Number(subscriber.minDiscountPct)
    : 20;
  const dropsOnly = frequency === 'drops_only';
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

  // Market-wide daily briefing telemetry
  const onSalePool = pool.filter((p) => p.discountPct > 0);
  const freshDropsPool = pool.filter((p) => Boolean(p.isTodaysDrop || Number(p.dailyDropDollars) > 0));
  const recordLowsPool = pool.filter((p) => p.bestPrice <= p.allTimeLow * 1.01 && p.discountPct > 0);
  const avgDiscountPct = onSalePool.length
    ? Math.round(onSalePool.reduce((sum, p) => sum + Number(p.discountPct || 0), 0) / onSalePool.length)
    : 0;
  const topDiscountPct = onSalePool.reduce((m, p) => Math.max(m, Number(p.discountPct || 0)), 0);
  const biggestSavingsCad = pool.reduce(
    (m, p) => Math.max(m, Math.max(0, Number(p.regularPrice || 0) - Number(p.bestPrice || 0))),
    0
  );
  const domesticShopsCount = store.shops.filter((s) => (s.country || 'CA') === activeCountry).length;

  const now = new Date();
  const marketBriefing = {
    editionDate: now.toISOString().slice(0, 10),
    editionDateFormatted: formatEditionDate(now, market.locale),
    editionDateShort: formatShortDate(now, market.locale),
    locale: market.locale,
    country: activeCountry,
    currency: market.currency,
    marketLabel: market.heroLocation || `${activeCountry} · ${market.currency}`,
    totalInStock: pool.length,
    onSaleCount: onSalePool.length,
    freshDropsCount: freshDropsPool.length,
    recordLowsCount: recordLowsPool.length,
    avgDiscountPct,
    topDiscountPct,
    biggestSavingsFormatted: formatMoney(biggestSavingsCad, market.locale),
    trackedShopsCount: domesticShopsCount || store.shops.length,
    lastSyncedAt: store.liveSyncedAt || store.state.lastNightlyScan || now.toISOString(),
  };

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
    // Daily newsletter emphasizes fresh 24h drops and 180-day record lows
    const dailyDropBoost = frequency !== 'weekly' && isFreshDrop ? 20 : isFreshDrop ? 14 : 0;
    const totalScore =
      followBoost +
      dealScore +
      (isRecordLow && includeRecordLows ? 18 : 0) +
      dailyDropBoost +
      Number(p.dailyDropPct || 0) * 0.75 +
      Number(p.discountPct || 0) * 0.4;

    scored.push({
      product: p,
      matchedFollow,
      reasons,
      isRecordLow,
      isFreshDrop,
      dealScore,
      totalScore,
    });
  }

  scored.sort((a, b) => b.totalScore - a.totalScore);

  const strictMatches = scored.filter((item) => item.matchedFollow);
  const chosen = strictMatches.length
    ? strictMatches.slice(0, maxDeals)
    : scored.slice(0, Math.min(6, maxDeals));

  const serializeMatched = (item) => {
    const p = item.product;
    const card = store.serializeCard(p, activeCountry);
    const enrichedOffers = store
      .getEnrichedOffers(p)
      .sort(
        (a, b) =>
          Number(b.country === activeCountry && b.inStock) -
            Number(a.country === activeCountry && a.inStock) ||
          Number(b.inStock) - Number(a.inStock) ||
          a.price - b.price
      );

    const bestOffer = enrichedOffers[0] || null;
    const topOffers = enrichedOffers
      .filter((o) => o.inStock)
      .slice(0, 3)
      .map((o) => ({
        shopSlug: o.shopSlug,
        shopName: o.shopName,
        city: o.city || '',
        province: o.province || '',
        country: o.country || 'CA',
        price: o.price,
        formattedPrice: formatMoney(o.price, market.locale),
        discountPct: o.discountPct || 0,
        freeShippingMin: o.freeShippingMin ?? 125,
        url: safeHttpsUrl(lang === 'fr' ? o.productUrlFr || o.productUrl : o.productUrl),
      }));

    const savingsDollars = Math.max(0, Math.round((card.regularPrice - card.bestPrice) * 100) / 100);
    const allTimeLow = Number(p.allTimeLow || card.bestPrice);
    const allTimeHigh = Math.max(card.regularPrice, Number(p.allTimeHigh || card.regularPrice));
    const { verdict, positionPct } = computeVerdict(p);
    const rawShippingNote = bestOffer?.shippingNote;
    const bestShopShippingNote =
      typeof rawShippingNote === 'string'
        ? rawShippingNote
        : rawShippingNote?.[lang] || rawShippingNote?.en || '';
    const summaryText =
      typeof p.summary === 'string'
        ? p.summary
        : p.summary?.[lang] || p.summary?.en || '';

    return {
      slug: card.slug,
      sku: card.sku || '',
      brandSlug: card.brandSlug,
      brandName: card.brandName,
      categorySlug: card.categorySlug,
      categoryName: catNameBySlug.get(card.categorySlug) || card.categorySlug,
      name: card.name,
      summary: summaryText,
      image: safeHttpsUrl(card.image),
      bestPrice: card.bestPrice,
      regularPrice: card.regularPrice,
      allTimeLow,
      allTimeHigh,
      savingsDollars,
      discountPct: card.discountPct,
      dailyDropDollars: Number(card.dailyDropDollars || 0),
      dailyDropPct: Number(card.dailyDropPct || 0),
      weeklyDropDollars: Number(card.weeklyDropDollars || 0),
      dealScore: item.dealScore,
      priceVerdict: verdict,
      pricePositionPct: positionPct,
      bestShopName: bestOffer?.shopName || card.bestShopName,
      bestShopSlug: bestOffer?.shopSlug || card.bestShopSlug,
      bestShopCity: bestOffer?.city || '',
      bestShopProvince: bestOffer?.province || '',
      bestShopCountry: bestOffer?.country || card.bestShopCountry || activeCountry,
      bestShopFreeShipMin: bestOffer?.freeShippingMin ?? card.bestShopFreeShipMin ?? 125,
      bestShopShippingNote,
      bestOfferUrl: safeHttpsUrl(lang === 'fr' ? bestOffer?.productUrlFr || bestOffer?.productUrl : bestOffer?.productUrl),
      inStockShopCount: card.inStockShopCount || Math.max(1, topOffers.length),
      shopCount: card.shopCount || Math.max(1, enrichedOffers.length),
      topOffers,
      availableSizes: extractInStockSizes(p),
      colors: extractColorNames(p),
      isRecordLow: item.isRecordLow,
      isFreshDrop: item.isFreshDrop,
      matchedFollow: item.matchedFollow,
      matchReasons: item.reasons,
      formattedPrice: formatMoney(card.bestPrice, market.locale),
      formattedRegularPrice: formatMoney(card.regularPrice, market.locale),
      formattedSavings: formatMoney(savingsDollars, market.locale),
      formattedAllTimeLow: formatMoney(allTimeLow, market.locale),
      formattedAllTimeHigh: formatMoney(allTimeHigh, market.locale),
      formattedDailyDrop: formatMoney(card.dailyDropDollars || 0, market.locale),
      formattedFreeShipMin: formatMoney(bestOffer?.freeShippingMin ?? card.bestShopFreeShipMin ?? 125, market.locale),
    };
  };

  const deals = chosen.map(serializeMatched);
  const freshDrops = deals.filter((d) => d.isFreshDrop || d.isRecordLow);

  return {
    locale: market.locale,
    currency: market.currency,
    frequency,
    hasExplicitFollows,
    strictMatchCount: strictMatches.length,
    usedMarketFallback: hasExplicitFollows && strictMatches.length === 0,
    marketBriefing,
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

const NEWSLETTER_COPY = {
  en: {
    eyebrowDaily: 'BEST CLOTHING DEALS · DAILY DROPS NEWSLETTER',
    eyebrowDropsOnly: 'BEST CLOTHING DEALS · DAILY FRESH DROPS ALERT',
    eyebrowWeekly: 'BEST CLOTHING DEALS · WEEKLY DROPS DIGEST',
    headingDaily: 'Today’s Verified Clothing Drops & Deal Details',
    headingDropsOnly: 'Fresh Price Drops & 180-Day Record Lows Today',
    headingWeekly: 'Your Weekly Clothing Drops & Deal Details',
    introDaily:
      'Every morning after our 04:00 UTC boutique scan, we send you the sharpest verified markdowns with full price history, savings, sizes in stock, and boutique shipping details.',
    introDropsOnly:
      'Only sent when fresh price drops or 180-day record lows hit the brands, categories, and boutiques you follow.',
    introWeekly:
      'Your weekly curated roundup of verified clothing markdowns and record lows with full price telemetry and boutique availability.',
    welcomeSubjectDaily: 'Welcome to the Daily Clothing Drops Newsletter — Best Clothing Deals',
    welcomeSubjectWeekly: 'Welcome to the Weekly Clothing Drops Newsletter — Best Clothing Deals',
    welcomeHeadingDaily: 'You’re In — Daily Drops Newsletter Activated',
    welcomeHeadingWeekly: 'You’re In — Weekly Drops Newsletter Activated',
    welcomeIntroDaily:
      'Every morning you’ll receive a detailed breakdown of today’s biggest verified clothing drops, 180-day record lows, exact dollar savings, available sizes, and boutique shipping thresholds. Here is today’s live briefing:',
    welcomeIntroWeekly:
      'Every Monday you’ll receive a detailed breakdown of the week’s best verified clothing drops, 180-day record lows, exact dollar savings, and boutique shipping thresholds. Here is your live preview:',
    metricDrops: "Today's Drops",
    metricRecordLows: '180d Record Lows',
    metricAvgOff: 'Avg Discount',
    metricShops: 'Boutiques',
    followingLabel: 'Following',
    cadenceLabel: 'Cadence',
    cadenceDaily: 'Daily',
    cadenceDropsOnly: 'Daily (Drops Only)',
    cadenceWeekly: 'Weekly (Mondays)',
    allMarketLabel: 'All top drops in your market',
    droppedTodayPrefix: 'DROPPED',
    droppedTodaySuffix: 'TODAY',
    recordLowBadge: '180-DAY RECORD LOW',
    dealScoreLabel: 'Deal Score',
    youSaveLabel: 'You save',
    rangeLabel: '180-Day Range',
    lowLabel: 'Low',
    highLabel: 'High',
    verdictRecord: 'Record Low',
    verdictGood: 'Great Price',
    verdictAverage: 'Fair Price',
    verdictHigh: 'Near High',
    boutiqueLabel: 'Best Boutique',
    inStockAt: 'in stock at',
    boutiquesWord: 'boutiques',
    boutiqueWord: 'boutique',
    shippingLabel: 'Shipping',
    freeShipPrefix: 'Free shipping over',
    compareShopsLabel: 'Multi-shop prices',
    sizesLabel: 'Sizes in stock',
    colorsLabel: 'Colors',
    skuLabel: 'SKU',
    shopDealCta: 'Compare Prices & 180d Chart →',
    visitBoutiqueCta: 'Shop at',
    browseDropsCta: "See All Today's Drops →",
    browseAllCta: 'Browse All Deals →',
    openBrowseNote: 'No login required — browse any page on Best Clothing Deals anytime.',
    manageCta: 'Manage preferences',
    unsubCta: 'One-click unsubscribe',
    footerTagline: 'Best Clothing Deals · Daily Drops & Deal Intelligence Newsletter',
  },
  fr: {
    eyebrowDaily: 'BEST CLOTHING DEALS · INFOLETTRE QUOTIDIENNE DES BAISSES',
    eyebrowDropsOnly: 'BEST CLOTHING DEALS · ALERTE BAISSES DU JOUR',
    eyebrowWeekly: 'BEST CLOTHING DEALS · INFOLETTRE HEBDOMADAIRE',
    headingDaily: 'Les baisses mode vérifiées du jour et tous les détails',
    headingDropsOnly: 'Nouvelles baisses et planchers historiques du jour',
    headingWeekly: 'Vos rabais mode de la semaine et détails complets',
    introDaily:
      'Chaque matin après notre scan des boutiques à 04 h 00 UTC, recevez les meilleures baisses de prix avec historique 180 jours, économies exactes, tailles en stock et livraison.',
    introDropsOnly:
      'Envoyée uniquement lorsque des baisses fraîches ou des planchers sur 180 jours correspondent à vos suivis.',
    introWeekly:
      'Votre sélection hebdomadaire de rabais mode vérifiés avec historique des prix et disponibilité par boutique.',
    welcomeSubjectDaily: 'Bienvenue à l’infolettre quotidienne des baisses — Best Clothing Deals',
    welcomeSubjectWeekly: 'Bienvenue à l’infolettre hebdomadaire — Best Clothing Deals',
    welcomeHeadingDaily: 'Infolettre quotidienne des baisses activée',
    welcomeHeadingWeekly: 'Infolettre hebdomadaire activée',
    welcomeIntroDaily:
      'Chaque matin, recevez le détail complet des plus fortes baisses vérifiées : prix, économies, plancher 180 jours, tailles disponibles et frais de livraison. Voici le bulletin du jour :',
    welcomeIntroWeekly:
      'Chaque lundi, recevez le détail complet des meilleurs rabais mode de la semaine. Voici votre aperçu en direct :',
    metricDrops: 'Baisses du jour',
    metricRecordLows: 'Prix records 180j',
    metricAvgOff: 'Rabais moyen',
    metricShops: 'Boutiques',
    followingLabel: 'Suivis',
    cadenceLabel: 'Fréquence',
    cadenceDaily: 'Quotidienne',
    cadenceDropsOnly: 'Quotidienne (baisses)',
    cadenceWeekly: 'Hebdomadaire (lundi)',
    allMarketLabel: 'Meilleures baisses de votre marché',
    droppedTodayPrefix: 'BAISSE',
    droppedTodaySuffix: 'AUJOURD’HUI',
    recordLowBadge: 'PRIX RECORD 180J',
    dealScoreLabel: 'Score',
    youSaveLabel: 'Économie',
    rangeLabel: 'Écart 180 jours',
    lowLabel: 'Bas',
    highLabel: 'Haut',
    verdictRecord: 'Prix record',
    verdictGood: 'Très bon prix',
    verdictAverage: 'Prix moyen',
    verdictHigh: 'Prix élevé',
    boutiqueLabel: 'Meilleure boutique',
    inStockAt: 'en stock chez',
    boutiquesWord: 'boutiques',
    boutiqueWord: 'boutique',
    shippingLabel: 'Livraison',
    freeShipPrefix: 'Livraison gratuite dès',
    compareShopsLabel: 'Comparer les boutiques',
    sizesLabel: 'Tailles en stock',
    colorsLabel: 'Couleurs',
    skuLabel: 'SKU',
    shopDealCta: 'Comparer et voir l’historique 180j →',
    visitBoutiqueCta: 'Voir chez',
    browseDropsCta: 'Voir toutes les baisses du jour →',
    browseAllCta: 'Explorer tous les rabais →',
    openBrowseNote: 'Aucun compte requis — parcourez toutes les pages librement.',
    manageCta: 'Modifier mes préférences',
    unsubCta: 'Se désabonner en un clic',
    footerTagline: 'Best Clothing Deals · Infolettre quotidienne des baisses de prix',
  },
  pt: {
    eyebrowDaily: 'BEST CLOTHING DEALS · NEWSLETTER DIÁRIA DE DESCIDAS',
    eyebrowDropsOnly: 'BEST CLOTHING DEALS · ALERTA DIÁRIO DE DESCIDAS',
    eyebrowWeekly: 'BEST CLOTHING DEALS · RESUMO SEMANAL',
    headingDaily: 'Descidas de preço verificadas de hoje com todos os detalhes',
    headingDropsOnly: 'Novas descidas e mínimos de 180 dias hoje',
    headingWeekly: 'Resumo semanal de promoções de moda',
    introDaily:
      'Todas as manhãs enviamos os maiores descontos verificados com histórico de 180 dias, poupança exata, tamanhos disponíveis e informações de envio.',
    introDropsOnly:
      'Enviada apenas quando surgem descidas frescas ou mínimos históricos nas marcas e categorias que segue.',
    introWeekly:
      'A sua seleção semanal de descontos verificados com histórico de preços e stock por loja.',
    welcomeSubjectDaily: 'Bem-vindo à Newsletter Diária de Descidas — Best Clothing Deals',
    welcomeSubjectWeekly: 'Bem-vindo ao Resumo Semanal — Best Clothing Deals',
    welcomeHeadingDaily: 'Newsletter Diária de Descidas Ativada',
    welcomeHeadingWeekly: 'Newsletter Semanal Ativada',
    welcomeIntroDaily:
      'Todas as manhãs receberá o detalhe completo das melhores descidas do dia, mínimos históricos, tamanhos em stock e envio. Eis o boletim de hoje:',
    welcomeIntroWeekly:
      'Todas as segundas-feiras receberá os melhores descontos verificados da semana. Eis a sua pré-visualização:',
    metricDrops: 'Descidas de hoje',
    metricRecordLows: 'Mínimos 180d',
    metricAvgOff: 'Desconto médio',
    metricShops: 'Lojas',
    followingLabel: 'A seguir',
    cadenceLabel: 'Frequência',
    cadenceDaily: 'Diária',
    cadenceDropsOnly: 'Diária (só descidas)',
    cadenceWeekly: 'Semanal (segunda)',
    allMarketLabel: 'Melhores descidas do seu mercado',
    droppedTodayPrefix: 'BAIXOU',
    droppedTodaySuffix: 'HOJE',
    recordLowBadge: 'MÍNIMO 180 DIAS',
    dealScoreLabel: 'Pontuação',
    youSaveLabel: 'Poupa',
    rangeLabel: 'Intervalo 180d',
    lowLabel: 'Mín',
    highLabel: 'Máx',
    verdictRecord: 'Mínimo histórico',
    verdictGood: 'Ótimo preço',
    verdictAverage: 'Preço médio',
    verdictHigh: 'Preço alto',
    boutiqueLabel: 'Melhor loja',
    inStockAt: 'em stock em',
    boutiquesWord: 'lojas',
    boutiqueWord: 'loja',
    shippingLabel: 'Envio',
    freeShipPrefix: 'Envio grátis acima de',
    compareShopsLabel: 'Preços noutras lojas',
    sizesLabel: 'Tamanhos em stock',
    colorsLabel: 'Cores',
    skuLabel: 'SKU',
    shopDealCta: 'Comparar preços e gráfico 180d →',
    visitBoutiqueCta: 'Ver em',
    browseDropsCta: 'Ver todas as descidas de hoje →',
    browseAllCta: 'Explorar todas as ofertas →',
    openBrowseNote: 'Navegue livremente em qualquer página sem precisar de conta.',
    manageCta: 'Gerir preferências',
    unsubCta: 'Cancelar subscrição',
    footerTagline: 'Best Clothing Deals · Newsletter Diária de Descidas de Preço',
  },
  it: {
    eyebrowDaily: 'BEST CLOTHING DEALS · NEWSLETTER GIORNALIERA RIBASSI',
    eyebrowDropsOnly: 'BEST CLOTHING DEALS · AVVISO RIBASSI DEL GIORNO',
    eyebrowWeekly: 'BEST CLOTHING DEALS · AGGIORNAMENTO SETTIMANALE',
    headingDaily: 'I ribassi moda verificati di oggi con tutti i dettagli',
    headingDropsOnly: 'Nuovi ribassi e minimi a 180 giorni di oggi',
    headingWeekly: 'Il riepilogo settimanale dei migliori sconti moda',
    introDaily:
      'Ogni mattina ricevi i ribassi verificati con storico prezzi a 180 giorni, risparmio esatto, taglie disponibili e dettagli spedizione.',
    introDropsOnly:
      'Inviata solo quando nuovi ribassi o minimi storici corrispondono ai brand e alle categorie che segui.',
    introWeekly:
      'La selezione settimanale di sconti verificati con storico prezzi e disponibilità per boutique.',
    welcomeSubjectDaily: 'Benvenuto nella Newsletter Giornaliera Ribassi — Best Clothing Deals',
    welcomeSubjectWeekly: 'Benvenuto nella Newsletter Settimanale — Best Clothing Deals',
    welcomeHeadingDaily: 'Newsletter Giornaliera Attiva',
    welcomeHeadingWeekly: 'Newsletter Settimanale Attiva',
    welcomeIntroDaily:
      'Ogni mattina riceverai i dettagli completi dei ribassi del giorno, minimi storici, taglie disponibili e spedizione. Ecco il bollettino di oggi:',
    welcomeIntroWeekly:
      'Ogni lunedì riceverai i migliori sconti verificati della settimana. Ecco l’anteprima live:',
    metricDrops: 'Ribassi di oggi',
    metricRecordLows: 'Minimi 180g',
    metricAvgOff: 'Sconto medio',
    metricShops: 'Boutique',
    followingLabel: 'Seguiti',
    cadenceLabel: 'Frequenza',
    cadenceDaily: 'Giornaliera',
    cadenceDropsOnly: 'Giornaliera (solo ribassi)',
    cadenceWeekly: 'Settimanale (lunedì)',
    allMarketLabel: 'Migliori ribassi del tuo mercato',
    droppedTodayPrefix: 'CALATO',
    droppedTodaySuffix: 'OGGI',
    recordLowBadge: 'MINIMO 180 GIORNI',
    dealScoreLabel: 'Punteggio',
    youSaveLabel: 'Risparmi',
    rangeLabel: 'Range 180 giorni',
    lowLabel: 'Min',
    highLabel: 'Max',
    verdictRecord: 'Minimo storico',
    verdictGood: 'Ottimo prezzo',
    verdictAverage: 'Prezzo medio',
    verdictHigh: 'Vicino al massimo',
    boutiqueLabel: 'Miglior boutique',
    inStockAt: 'disponibile in',
    boutiquesWord: 'boutique',
    boutiqueWord: 'boutique',
    shippingLabel: 'Spedizione',
    freeShipPrefix: 'Spedizione gratuita oltre',
    compareShopsLabel: 'Confronto boutique',
    sizesLabel: 'Taglie disponibili',
    colorsLabel: 'Colori',
    skuLabel: 'SKU',
    shopDealCta: 'Confronta prezzi e grafico 180g →',
    visitBoutiqueCta: 'Vai su',
    browseDropsCta: 'Vedi tutti i ribassi di oggi →',
    browseAllCta: 'Esplora tutte le offerte →',
    openBrowseNote: 'Nessun account richiesto — naviga liberamente su ogni pagina.',
    manageCta: 'Gestisci preferenze',
    unsubCta: 'Disiscriviti in un clic',
    footerTagline: 'Best Clothing Deals · Newsletter Giornaliera Ribassi & Offerte',
  },
};

function verdictLabel(verdict, copy) {
  if (verdict === 'record') return copy.verdictRecord;
  if (verdict === 'good') return copy.verdictGood;
  if (verdict === 'high') return copy.verdictHigh;
  return copy.verdictAverage;
}

export function buildDailyNewsletterEmail({
  subscriber = {},
  matched,
  origin = 'https://bestclothingdeals.com',
  isWelcome = false,
}) {
  const market = getMarket(subscriber?.locale || matched?.locale || 'en-ca');
  const lang = ['en', 'fr', 'pt', 'it'].includes(market.lang) ? market.lang : 'en';
  const copy = NEWSLETTER_COPY[lang] || NEWSLETTER_COPY.en;
  const frequency = normalizeNewsletterFrequency(subscriber?.frequency || matched?.frequency, 'daily');
  const cleanOrigin = String(origin || 'https://bestclothingdeals.com').replace(/\/+$/, '');
  const cleanEmail = String(subscriber?.email || 'info@bestclothingdeals.ca').trim().toLowerCase();
  const { manageToken, unsubscribeToken } = buildMailingTokens(cleanEmail);

  const manageUrl = `${cleanOrigin}/${market.locale}/mailing-list?token=${encodeURIComponent(manageToken)}`;
  const unsubscribeUrl = `${cleanOrigin}/${market.locale}/mailing-list?unsubscribe=${encodeURIComponent(unsubscribeToken)}`;
  const oneClickApiUnsub = `${cleanOrigin}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
  const todaysDropsUrl = `${cleanOrigin}/${market.locale}/todays-drops?utm_source=daily_newsletter&utm_medium=email`;
  const allDealsUrl = `${cleanOrigin}/${market.locale}/deals?utm_source=daily_newsletter&utm_medium=email`;

  const follows = summarizeFollows(subscriber, lang);
  const followsSummary = follows.length ? follows.slice(0, 10).join(' · ') : copy.allMarketLabel;
  const cadenceLabel =
    frequency === 'weekly'
      ? copy.cadenceWeekly
      : frequency === 'drops_only'
        ? copy.cadenceDropsOnly
        : copy.cadenceDaily;

  const briefing = matched?.marketBriefing || {
    editionDate: new Date().toISOString().slice(0, 10),
    editionDateFormatted: formatEditionDate(new Date(), market.locale),
    editionDateShort: formatShortDate(new Date(), market.locale),
    currency: market.currency,
    marketLabel: market.heroLocation || market.currency,
    freshDropsCount: 0,
    recordLowsCount: 0,
    avgDiscountPct: 0,
    trackedShopsCount: store.shops.length,
    topDiscountPct: 0,
  };

  const deals = (matched?.deals || []).slice(0, isWelcome ? 5 : 8);
  const topDiscount = deals.reduce((m, d) => Math.max(m, Number(d.discountPct || 0)), 0);

  const eyebrow =
    frequency === 'weekly'
      ? copy.eyebrowWeekly
      : frequency === 'drops_only'
        ? copy.eyebrowDropsOnly
        : copy.eyebrowDaily;

  const heading = isWelcome
    ? frequency === 'weekly'
      ? copy.welcomeHeadingWeekly
      : copy.welcomeHeadingDaily
    : frequency === 'weekly'
      ? copy.headingWeekly
      : frequency === 'drops_only'
        ? copy.headingDropsOnly
        : copy.headingDaily;

  const intro = isWelcome
    ? frequency === 'weekly'
      ? copy.welcomeIntroWeekly
      : copy.welcomeIntroDaily
    : frequency === 'weekly'
      ? copy.introWeekly
      : frequency === 'drops_only'
        ? copy.introDropsOnly
        : copy.introDaily;

  const subject = isWelcome
    ? frequency === 'weekly'
      ? copy.welcomeSubjectWeekly
      : copy.welcomeSubjectDaily
    : frequency === 'weekly'
      ? `Weekly Clothing Drops (${briefing.editionDateShort}): ${deals.length} Deals${topDiscount > 0 ? ` up to -${topDiscount}% off` : ''} — Best Clothing Deals`
      : frequency === 'drops_only'
        ? `Fresh Price Drops (${briefing.editionDateShort}): ${deals.length} Verified Drops${topDiscount > 0 ? ` up to -${topDiscount}% off` : ''} — Best Clothing Deals`
        : `Daily Drops (${briefing.editionDateShort}): ${deals.length} Verified Markdowns${topDiscount > 0 ? ` up to -${topDiscount}% off` : ''} — Best Clothing Deals`;

  const preheader = `${briefing.freshDropsCount} ${copy.metricDrops.toLowerCase()} · ${briefing.recordLowsCount} ${copy.metricRecordLows.toLowerCase()} · ${topDiscount > 0 ? `-${topDiscount}% max off · ` : ''}${briefing.trackedShopsCount} ${copy.metricShops.toLowerCase()} (${market.currency})`;

  const utmSource = frequency === 'weekly' ? 'weekly_digest' : 'daily_newsletter';

  const dealRowsHtml = deals
    .map((deal) => {
      const title = deal.name?.[lang] || deal.name?.en || deal.slug;
      const productUrl = `${cleanOrigin}/${market.locale}/product/${encodeURIComponent(deal.slug)}?utm_source=${utmSource}&utm_medium=email`;
      const boutiqueLoc = [deal.bestShopCity, deal.bestShopProvince].filter(Boolean).join(', ');
      const shopsWord = deal.inStockShopCount === 1 ? copy.boutiqueWord : copy.boutiquesWord;
      const shippingSummary = deal.bestShopShippingNote
        ? deal.bestShopShippingNote
        : `${copy.freeShipPrefix} ${deal.formattedFreeShipMin}`;

      const badgeHtml = [
        deal.discountPct > 0
          ? `<span style="display:inline-block;padding:3px 8px;border-radius:0;background:#c80000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin-right:6px;margin-bottom:4px;">-${deal.discountPct}% OFF</span>`
          : '',
        deal.dailyDropDollars > 0
          ? `<span style="display:inline-block;padding:2px 8px;border-radius:0;background:#ffffff;border:1px solid #146c43;color:#146c43;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-right:6px;margin-bottom:4px;">${escapeHtml(copy.droppedTodayPrefix)} -${escapeHtml(deal.formattedDailyDrop)} ${escapeHtml(copy.droppedTodaySuffix)}</span>`
          : '',
        deal.isRecordLow
          ? `<span style="display:inline-block;padding:3px 8px;border-radius:0;background:#000000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;margin-right:6px;margin-bottom:4px;">${escapeHtml(copy.recordLowBadge)}</span>`
          : '',
        `<span style="display:inline-block;padding:2px 8px;border-radius:0;background:#f5f5f5;border:1px solid #e5e5e5;color:#000000;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;margin-right:6px;margin-bottom:4px;">${escapeHtml(copy.dealScoreLabel)} ${Number(deal.dealScore || 0)}/100</span>`,
        ...(deal.matchReasons || []).slice(0, 1).map(
          (r) =>
            `<span style="display:inline-block;padding:2px 8px;border-radius:0;background:#ffffff;border:1px solid #000000;color:#000000;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;margin-right:6px;margin-bottom:4px;">${escapeHtml(r)}</span>`
        ),
      ]
        .filter(Boolean)
        .join('');

      const thumbCell = deal.image
        ? `<td width="108" valign="top" style="padding-right:16px;">
            <a href="${escapeHtml(productUrl)}" style="display:block;text-decoration:none;background:#f5f5f5;border:1px solid #e5e5e5;padding:6px;">
              <img src="${escapeHtml(deal.image)}" alt="${escapeHtml(title)}" width="94" height="114" style="display:block;width:94px;height:114px;object-fit:contain;border-radius:0;background:#f5f5f5;" />
            </a>
          </td>`
        : '';

      const multiShopHtml =
        deal.topOffers && deal.topOffers.length > 1
          ? `<div style="font-size:12px;color:#525252;margin-top:4px;">
              <strong style="color:#000000;">${escapeHtml(copy.compareShopsLabel)}:</strong>
              ${deal.topOffers
                .map((o) => `${escapeHtml(o.shopName)} (${escapeHtml(o.formattedPrice)})`)
                .join(' · ')}
            </div>`
          : '';

      const sizesHtml =
        deal.availableSizes && deal.availableSizes.length
          ? `<div style="font-size:12px;color:#525252;margin-top:4px;">
              <strong style="color:#000000;">${escapeHtml(copy.sizesLabel)}:</strong> ${escapeHtml(deal.availableSizes.join(', '))}
            </div>`
          : '';

      const colorsAndSkuParts = [];
      if (deal.colors && deal.colors.length) {
        colorsAndSkuParts.push(`<strong style="color:#000000;">${escapeHtml(copy.colorsLabel)}:</strong> ${escapeHtml(deal.colors.join(', '))}`);
      }
      if (deal.sku) {
        colorsAndSkuParts.push(`<strong style="color:#000000;">${escapeHtml(copy.skuLabel)}:</strong> ${escapeHtml(deal.sku)}`);
      }
      const colorsAndSkuHtml = colorsAndSkuParts.length
        ? `<div style="font-size:12px;color:#525252;margin-top:4px;">${colorsAndSkuParts.join(' &nbsp;·&nbsp; ')}</div>`
        : '';

      const directBoutiqueBtn = deal.bestOfferUrl
        ? `<a href="${escapeHtml(deal.bestOfferUrl)}" style="display:inline-block;padding:9px 14px;border-radius:0;background:#ffffff;border:1px solid #000000;color:#000000;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:11.5px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;margin-left:8px;margin-top:4px;">${escapeHtml(copy.visitBoutiqueCta)} ${escapeHtml(deal.bestShopName)} ↗</a>`
        : '';

      return `<tr>
        <td style="padding:22px 24px;border-bottom:1px solid #e5e5e5;background:#ffffff;">
          <div style="margin-bottom:10px;">${badgeHtml}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
            <tr>
              ${thumbCell}
              <td valign="top">
                <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#000000;font-weight:700;">
                  ${escapeHtml(deal.brandName)}${deal.categoryName ? ` &nbsp;·&nbsp; <span style="color:#525252;font-weight:500;">${escapeHtml(deal.categoryName)}</span>` : ''}
                </div>
                <div style="font-size:17px;font-weight:700;letter-spacing:-0.015em;color:#000000;margin:4px 0 6px;line-height:1.25;">
                  <a href="${escapeHtml(productUrl)}" style="color:#000000;text-decoration:none;">${escapeHtml(title)}</a>
                </div>
                ${
                  deal.summary
                    ? `<div style="font-size:13px;line-height:1.45;color:#525252;margin-bottom:10px;">${escapeHtml(truncateClean(deal.summary, 150))}</div>`
                    : ''
                }

                <!-- Price & 180-Day Telemetry Box -->
                <div style="padding:10px 12px;border-radius:0;background:#f7f7f7;border:1px solid #e5e5e5;margin-bottom:10px;">
                  <div style="font-size:14px;color:#000000;">
                    <strong style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;color:#000000;">${escapeHtml(deal.formattedPrice)}</strong>
                    ${
                      deal.regularPrice > deal.bestPrice
                        ? `<span style="text-decoration:line-through;margin-left:8px;color:#525252;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;">${escapeHtml(deal.formattedRegularPrice)}</span>`
                        : ''
                    }
                    ${
                      deal.savingsDollars > 0
                        ? `<span style="margin-left:8px;color:#146c43;font-weight:700;font-size:12.5px;">${escapeHtml(copy.youSaveLabel)} ${escapeHtml(deal.formattedSavings)} (<span style="color:#c80000;">-${deal.discountPct}%</span>)</span>`
                        : ''
                    }
                  </div>
                  <div style="font-size:12px;color:#525252;margin-top:5px;">
                    <strong style="color:#000000;">${escapeHtml(copy.rangeLabel)}:</strong>
                    ${escapeHtml(copy.lowLabel)} ${escapeHtml(deal.formattedAllTimeLow)} · ${escapeHtml(copy.highLabel)} ${escapeHtml(deal.formattedAllTimeHigh)}
                    &nbsp;·&nbsp; <strong style="color:#000000;text-transform:uppercase;font-size:11px;letter-spacing:0.04em;">${escapeHtml(verdictLabel(deal.priceVerdict, copy))}</strong>
                  </div>
                </div>

                <!-- Boutique, Shipping & Stock Spec Details -->
                <div style="font-size:12.5px;color:#525252;line-height:1.5;margin-bottom:12px;">
                  <div>
                    <strong style="color:#000000;">${escapeHtml(copy.boutiqueLabel)}:</strong>
                    ${escapeHtml(deal.bestShopName)}${boutiqueLoc ? ` (${escapeHtml(boutiqueLoc)})` : ''}
                    &nbsp;·&nbsp; ${escapeHtml(copy.inStockAt)} ${deal.inStockShopCount} ${escapeHtml(shopsWord)}
                  </div>
                  <div style="margin-top:3px;">
                    <strong style="color:#000000;">${escapeHtml(copy.shippingLabel)}:</strong> ${escapeHtml(shippingSummary)}
                  </div>
                  ${multiShopHtml}
                  ${sizesHtml}
                  ${colorsAndSkuHtml}
                </div>

                <div>
                  <a href="${escapeHtml(productUrl)}" style="display:inline-block;padding:10px 15px;border-radius:0;background:#000000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:11.5px;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;margin-top:4px;">
                    ${escapeHtml(copy.shopDealCta)}
                  </a>
                  ${directBoutiqueBtn}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="${lang}">
  <body style="margin:0;padding:24px 14px;background:#f5f5f5;color:#000000;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #000000;border-radius:0;overflow:hidden;">
      <!-- Solid Black Ticker Top Bar (deadstock.ca monochrome header) -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#000000;">
        <tr>
          <td style="padding:12px 24px;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">
            <span style="display:inline-block;background:#ffffff;color:#000000;padding:2px 6px;font-weight:800;margin-right:8px;">B</span>BEST CLOTHING DEALS <span style="color:#c80000;">■</span>
          </td>
          <td align="right" style="padding:12px 24px;color:#d4d4d4;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;">
            ${escapeHtml(briefing.editionDateShort)} &nbsp;·&nbsp; ${escapeHtml(market.currency)}
          </td>
        </tr>
      </table>

      <!-- Masthead -->
      <div style="padding:26px 24px 22px;background:#ffffff;border-bottom:1px solid #000000;">
        <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#c80000;margin-bottom:6px;">
          ${escapeHtml(eyebrow)}
        </div>
        <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;color:#525252;margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em;">
          ${escapeHtml(briefing.editionDateFormatted)} &nbsp;·&nbsp; ${escapeHtml(briefing.marketLabel)}
        </div>
        <h1 style="margin:0 0 10px;font-size:25px;font-weight:800;letter-spacing:-0.02em;line-height:1.18;color:#000000;">
          ${escapeHtml(heading)}
        </h1>
        <p style="margin:0 0 18px;font-size:14.5px;line-height:1.55;color:#525252;">
          ${escapeHtml(intro)}
        </p>

        <!-- Daily Market Snapshot Telemetry -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:6px 0;margin:0 -6px 14px;">
          <tr>
            <td width="25%" style="padding:12px 8px;border-radius:0;background:#f7f7f7;border:1px solid #e5e5e5;text-align:center;">
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;font-weight:800;color:#c80000;">${briefing.freshDropsCount}</div>
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#525252;margin-top:3px;">${escapeHtml(copy.metricDrops)}</div>
            </td>
            <td width="25%" style="padding:12px 8px;border-radius:0;background:#f7f7f7;border:1px solid #e5e5e5;text-align:center;">
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;font-weight:800;color:#000000;">${briefing.recordLowsCount}</div>
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#525252;margin-top:3px;">${escapeHtml(copy.metricRecordLows)}</div>
            </td>
            <td width="25%" style="padding:12px 8px;border-radius:0;background:#f7f7f7;border:1px solid #e5e5e5;text-align:center;">
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;font-weight:800;color:#146c43;">-${briefing.avgDiscountPct}%</div>
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#525252;margin-top:3px;">${escapeHtml(copy.metricAvgOff)}</div>
            </td>
            <td width="25%" style="padding:12px 8px;border-radius:0;background:#f7f7f7;border:1px solid #e5e5e5;text-align:center;">
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;font-weight:800;color:#000000;">${briefing.trackedShopsCount}</div>
              <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10px;text-transform:uppercase;letter-spacing:0.06em;color:#525252;margin-top:3px;">${escapeHtml(copy.metricShops)}</div>
            </td>
          </tr>
        </table>

        <div style="padding:10px 12px;border-radius:0;background:#f5f5f5;border:1px solid #e5e5e5;font-size:12px;color:#525252;">
          <strong style="color:#000000;text-transform:uppercase;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;">${escapeHtml(copy.followingLabel)}:</strong> ${escapeHtml(followsSummary)}
          &nbsp;·&nbsp; <strong style="color:#000000;text-transform:uppercase;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;">${escapeHtml(copy.cadenceLabel)}:</strong> ${escapeHtml(cadenceLabel)}
          &nbsp;·&nbsp; Min -${Number(subscriber.minDiscountPct || 0)}% · ${escapeHtml(market.currency)}
        </div>
      </div>

      <!-- Detailed Drop Cards -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        ${dealRowsHtml || `<tr><td style="padding:22px;color:#525252;">Visit Best Clothing Deals to explore live markdowns.</td></tr>`}
      </table>

      <!-- Explore More Bar -->
      <div style="padding:22px 24px;background:#f7f7f7;border-top:1px solid #000000;text-align:center;">
        <a href="${escapeHtml(todaysDropsUrl)}" style="display:inline-block;padding:11px 18px;border-radius:0;background:#000000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:12px;letter-spacing:0.07em;text-transform:uppercase;text-decoration:none;margin:4px;">
          ${escapeHtml(copy.browseDropsCta)}
        </a>
        <a href="${escapeHtml(allDealsUrl)}" style="display:inline-block;padding:10px 18px;border-radius:0;background:#ffffff;border:1px solid #000000;color:#000000;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:12px;letter-spacing:0.07em;text-transform:uppercase;text-decoration:none;margin:4px;">
          ${escapeHtml(copy.browseAllCta)}
        </a>
        <div style="font-size:12px;color:#525252;margin-top:12px;">${escapeHtml(copy.openBrowseNote)}</div>
      </div>

      <!-- Footer -->
      <div style="padding:18px 24px;background:#ffffff;border-top:1px solid #e5e5e5;font-size:12px;color:#525252;">
        <div style="margin-bottom:8px;">
          <a href="${escapeHtml(manageUrl)}" style="color:#000000;font-weight:700;text-decoration:underline;margin-right:16px;">${escapeHtml(copy.manageCta)}</a>
          <a href="${escapeHtml(unsubscribeUrl)}" style="color:#525252;text-decoration:underline;">${escapeHtml(copy.unsubCta)}</a>
        </div>
        <div>${escapeHtml(copy.footerTagline)} &nbsp;·&nbsp; info@bestclothingdeals.ca</div>
      </div>
    </div>
  </body>
</html>`;

  const textLines = [
    `${eyebrow}`,
    `${briefing.editionDateFormatted} | ${briefing.marketLabel}`,
    heading,
    '',
    intro,
    '',
    `MARKET BRIEFING: ${briefing.freshDropsCount} ${copy.metricDrops} | ${briefing.recordLowsCount} ${copy.metricRecordLows} | -${briefing.avgDiscountPct}% ${copy.metricAvgOff} | ${briefing.trackedShopsCount} ${copy.metricShops}`,
    `${copy.followingLabel}: ${followsSummary} | ${copy.cadenceLabel}: ${cadenceLabel} | Min -${Number(subscriber.minDiscountPct || 0)}%`,
    '',
    ...deals.flatMap((d, idx) => {
      const title = d.name?.[lang] || d.name?.en || d.slug;
      const boutiqueLoc = [d.bestShopCity, d.bestShopProvince].filter(Boolean).join(', ');
      const lines = [
        `${idx + 1}. ${d.brandName} — ${title}`,
        `   Price: ${d.formattedPrice}${d.regularPrice > d.bestPrice ? ` (was ${d.formattedRegularPrice}, ${copy.youSaveLabel} ${d.formattedSavings} / -${d.discountPct}%)` : ''}${d.dailyDropDollars > 0 ? ` | ${copy.droppedTodayPrefix} -${d.formattedDailyDrop} ${copy.droppedTodaySuffix}` : ''}${d.isRecordLow ? ` | ${copy.recordLowBadge}` : ''}`,
        `   ${copy.rangeLabel}: ${copy.lowLabel} ${d.formattedAllTimeLow} - ${copy.highLabel} ${d.formattedAllTimeHigh} (${verdictLabel(d.priceVerdict, copy)}) | ${copy.dealScoreLabel} ${d.dealScore}/100`,
        `   ${copy.boutiqueLabel}: ${d.bestShopName}${boutiqueLoc ? ` (${boutiqueLoc})` : ''} | ${copy.shippingLabel}: ${d.bestShopShippingNote || `${copy.freeShipPrefix} ${d.formattedFreeShipMin}`}`,
      ];
      if (d.topOffers && d.topOffers.length > 1) {
        lines.push(`   ${copy.compareShopsLabel}: ${d.topOffers.map((o) => `${o.shopName} ${o.formattedPrice}`).join(' · ')}`);
      }
      if (d.availableSizes && d.availableSizes.length) {
        lines.push(`   ${copy.sizesLabel}: ${d.availableSizes.join(', ')}`);
      }
      if (d.colors && d.colors.length) {
        lines.push(`   ${copy.colorsLabel}: ${d.colors.join(', ')}`);
      }
      if (d.summary) {
        lines.push(`   Details: ${truncateClean(d.summary, 150)}`);
      }
      lines.push(`   Compare: ${cleanOrigin}/${market.locale}/product/${d.slug}`);
      if (d.bestOfferUrl) {
        lines.push(`   ${copy.visitBoutiqueCta} ${d.bestShopName}: ${d.bestOfferUrl}`);
      }
      lines.push('');
      return lines;
    }),
    `${copy.browseDropsCta} ${todaysDropsUrl}`,
    `${copy.manageCta}: ${manageUrl}`,
    `${copy.unsubCta}: ${unsubscribeUrl}`,
  ];

  return {
    subject,
    preheader,
    editionDate: briefing.editionDate,
    editionDateFormatted: briefing.editionDateFormatted,
    frequency,
    marketBriefing: briefing,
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

// Backwards-compatible alias
export const buildWeeklyDigestEmail = buildDailyNewsletterEmail;

export async function sendSubscriberDigestEmail({
  subscriber,
  origin = 'https://bestclothingdeals.ca',
  isWelcome = false,
}) {
  const frequency = normalizeNewsletterFrequency(subscriber?.frequency, 'daily');
  const matched = matchDealsForSubscriber(subscriber, { maxDeals: isWelcome ? 5 : 8 });
  const emailPayload = buildDailyNewsletterEmail({ subscriber, matched, origin, isWelcome });
  const kind = isWelcome
    ? 'newsletter_welcome'
    : frequency === 'weekly'
      ? 'weekly_digest'
      : 'daily_newsletter';
  const idempotencyStamp = isWelcome
    ? new Date().toISOString().slice(0, 16)
    : new Date().toISOString().slice(0, 10);
  const idempotencyKey = `${kind}-${subscriber.id}-${idempotencyStamp}`;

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
      ? `Daily newsletter welcome sent (${matched.deals.length} detailed drops)`
      : `${frequency === 'weekly' ? 'Weekly' : 'Daily'} newsletter sent (${matched.deals.length} detailed drops)`,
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
    subject: emailPayload.subject,
    manageUrl: emailPayload.manageUrl,
    unsubscribeUrl: emailPayload.unsubscribeUrl,
    matched,
  };
}

/**
 * Runs a personalized Daily (or Weekly) Newsletter batch across active subscribers
 * (or a single test recipient when `testRecipient` is specified).
 */
export async function runDailyNewsletterBatch({
  origin = 'https://bestclothingdeals.ca',
  triggeredBy = 'daily-schedule',
  testRecipient = null,
  force = false,
  cadences = null, // null = all active; e.g. ['daily', 'drops_only'] or ['weekly']
  minDailyIntervalHours = 20,
  minWeeklyIntervalDays = 6,
} = {}) {
  if (testRecipient) {
    const existing = store.getNewsletterSubscriber(testRecipient.email);
    const sub = existing || {
      id: `test-${Date.now().toString(36)}`,
      email: testRecipient.email,
      name: testRecipient.name || 'Admin',
      userId: testRecipient.userId || '',
      locale: testRecipient.locale || 'en-ca',
      frequency: normalizeNewsletterFrequency(testRecipient.frequency, 'daily'),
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
      cadence: sub.frequency || 'daily',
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
      results: [
        {
          email: sub.email,
          frequency: sub.frequency,
          ok: true,
          dealsCount: res.dealsCount,
          subject: res.subject,
          messageId: res.messageId,
          provider: res.provider,
        },
      ],
    };
  }

  const allowedCadences = Array.isArray(cadences) && cadences.length ? new Set(cadences) : null;
  const allActive = store.getActiveNewsletterSubscribers();
  const subscribers = allowedCadences
    ? allActive.filter((s) => allowedCadences.has(normalizeNewsletterFrequency(s.frequency, 'daily')))
    : allActive;

  const dailyCooldownMs = Math.max(0, Number(minDailyIntervalHours) || 20) * 3_600_000;
  const weeklyCooldownMs = Math.max(0, Number(minWeeklyIntervalDays) || 6) * 86_400_000;
  const nowMs = Date.now();

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const results = [];

  for (const sub of subscribers) {
    const freq = normalizeNewsletterFrequency(sub.frequency, 'daily');
    if (!force && sub.lastDigestSentAt) {
      const lastTs = Date.parse(sub.lastDigestSentAt);
      const cooldownMs = freq === 'weekly' ? weeklyCooldownMs : dailyCooldownMs;
      if (Number.isFinite(lastTs) && nowMs - lastTs < cooldownMs) {
        skippedCount += 1;
        results.push({
          email: sub.email,
          frequency: freq,
          skipped: true,
          reason:
            freq === 'weekly'
              ? `Already sent within last ${minWeeklyIntervalDays} days`
              : `Already sent within last ${minDailyIntervalHours} hours`,
        });
        continue;
      }
    }

    if (!force && freq === 'drops_only') {
      const preview = matchDealsForSubscriber(sub, { maxDeals: 8 });
      if (!preview.freshDrops.length) {
        skippedCount += 1;
        results.push({
          email: sub.email,
          frequency: freq,
          skipped: true,
          reason: 'No fresh drops or record lows matched today',
        });
        continue;
      }
    }

    try {
      const res = await sendSubscriberDigestEmail({ subscriber: sub, origin, isWelcome: false });
      sentCount += 1;
      results.push({
        email: sub.email,
        frequency: freq,
        ok: true,
        dealsCount: res.dealsCount,
        subject: res.subject,
        messageId: res.messageId,
        provider: res.provider,
      });
    } catch (err) {
      failedCount += 1;
      results.push({ email: sub.email, frequency: freq, ok: false, error: err.message });
    }
  }

  const runCadence = allowedCadences ? [...allowedCadences].join(',') : 'all';
  const run = store.recordDigestRun({
    triggeredBy,
    cadence: runCadence,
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

// Backwards-compatible alias
export const runWeeklyDigestBatch = runDailyNewsletterBatch;
