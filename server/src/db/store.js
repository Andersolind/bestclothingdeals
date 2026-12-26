import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BRANDS,
  CATEGORIES,
  INITIAL_ALERTS,
  SHOPS,
  buildSeedProducts,
  buildHistory,
} from './seedData.js';
import { LIVE_CATALOG_SNAPSHOT } from './liveCatalogData.js';
import { buildSearchIndex } from '../services/searchEngine.js';
import { normalizePhoneNumber, timingSafeEqualHex } from '../services/jwtAuth.js';

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY ||
  process.env.NETLIFY_LOCAL ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT ||
  process.env.AWS_EXECUTION_ENV
);

function resolveStatePaths() {
  let baseDir = null;
  try {
    const metaUrl = import.meta?.url;
    if (typeof metaUrl === 'string' && metaUrl.startsWith('file:')) {
      baseDir = path.dirname(fileURLToPath(metaUrl));
    }
  } catch {
    baseDir = null;
  }
  if (!baseDir) {
    baseDir = path.resolve(process.cwd(), 'server/src/db');
  }
  const dataDir = path.resolve(baseDir, '../../data');
  return {
    dataDir,
    stateFile: path.join(dataDir, 'state.json'),
  };
}

const DEFAULT_FOLLOWED_BRANDS = ['reigning-champ', 'nike'];
const DEFAULT_SAVED_SLUGS = [];

const VENDOR_PRODUCT_QUERIES = {};

function buildVendorSearchUrl(shop, product, lang = 'en') {
  if (!shop) return '';
  const template = lang === 'fr' && shop.searchUrlFr ? shop.searchUrlFr : shop.searchUrl;
  if (!template) return shop.website || '';
  const query =
    VENDOR_PRODUCT_QUERIES[product.slug] ||
    `${product.brandName || ''} ${product.name?.en || ''}`.trim();
  const encoded = template.includes('{queryPlus}')
    ? encodeURIComponent(query).replace(/%20/g, '+')
    : encodeURIComponent(query);
  return template.replace('{queryPlus}', encoded).replace('{query}', encoded);
}

function buildVendorProductUrl(shop, product, offer, lang = 'en') {
  if (lang === 'fr' && offer?.urlFr && /^https?:\/\//i.test(offer.urlFr)) {
    return offer.urlFr;
  }
  if (offer?.url && /^https?:\/\//i.test(offer.url)) {
    return offer.url;
  }
  return buildVendorSearchUrl(shop, product, lang);
}

export function createInitialState(seedCatalog = []) {
  const inStockDeals = (seedCatalog || []).filter((p) => p && p.inStock && p.bestPrice > 20);
  const sampleSlugs = inStockDeals.slice(0, 3);
  const dynamicAlerts =
    INITIAL_ALERTS.length
      ? INITIAL_ALERTS.map((a) => ({ ...a }))
      : sampleSlugs.map((p, i) => ({
          id: `alrt-${1001 + i}`,
          productId: p.id,
          productSlug: p.slug,
          variantLabel: p.sizes?.[0]?.label || 'M',
          targetPrice:
            i === 0
              ? Math.round((p.bestPrice + 15) * 100) / 100
              : Math.max(10, Math.round(p.bestPrice * 0.85 * 100) / 100),
          email: 'info@bestclothingdeals.ca',
          status: i === 0 ? 'triggered' : i === 1 ? 'armed' : 'paused',
          paused: i === 2,
          createdAt: '2026-12-20T15:00:00Z',
        }));
  const dynamicSaved = DEFAULT_SAVED_SLUGS.length
    ? [...DEFAULT_SAVED_SLUGS]
    : sampleSlugs.slice(0, 2).map((p) => p.slug);

  return {
    alerts: dynamicAlerts,
    followedBrands: [...DEFAULT_FOLLOWED_BRANDS],
    savedSlugs: dynamicSaved,
    newsletter: [],
    shopSuggestions: [],
    users: [],
    authCodes: [],
    signupEvents: [],
    emailLogs: [],
    approvedChallenges: [],
    digestRuns: [],
    lastNightlyScan: new Date().toISOString(),
    priceOverrides: {},
  };
}

function normalizeNewsletterEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const email = String(entry.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) return null;
  const now = new Date().toISOString();
  const minDisc = Number(entry.minDiscountPct);
  return {
    id: String(entry.id || `sub-${Buffer.from(email).toString('hex').slice(0, 10)}`),
    email,
    name: String(entry.name || '').trim().slice(0, 80),
    userId: String(entry.userId || ''),
    status: entry.status === 'unsubscribed' ? 'unsubscribed' : 'active',
    locale: String(entry.locale || 'en-ca').toLowerCase(),
    frequency:
      entry.frequency === 'drops_only' || entry.frequency === 'weekly' || entry.frequency === 'daily'
        ? entry.frequency
        : 'daily',
    minDiscountPct: Number.isFinite(minDisc) && minDisc >= 0 && minDisc <= 90 ? Math.round(minDisc) : 20,
    includeTodaysDrops: entry.includeTodaysDrops !== false,
    includeRecordLows: entry.includeRecordLows !== false,
    followedCategories: Array.isArray(entry.followedCategories)
      ? [...new Set(entry.followedCategories.map((s) => String(s).trim().toLowerCase()).filter(Boolean))]
      : [],
    followedBrands: Array.isArray(entry.followedBrands)
      ? [...new Set(entry.followedBrands.map((s) => String(s).trim().toLowerCase()).filter(Boolean))]
      : [],
    followedShops: Array.isArray(entry.followedShops)
      ? [...new Set(entry.followedShops.map((s) => String(s).trim().toLowerCase()).filter(Boolean))]
      : [],
    lastDigestSentAt: entry.lastDigestSentAt || null,
    lastDigestDealsCount: Number(entry.lastDigestDealsCount || 0) || 0,
    digestsSentCount: Number(entry.digestsSentCount || 0) || 0,
    createdAt: entry.createdAt || now,
    updatedAt: entry.updatedAt || entry.createdAt || now,
    unsubscribedAt: entry.unsubscribedAt || null,
  };
}

function normalizeState(raw, seedCatalog = []) {
  const base = createInitialState(seedCatalog);
  if (!raw || typeof raw !== 'object') return base;
  return {
    alerts: Array.isArray(raw.alerts) ? raw.alerts : base.alerts,
    followedBrands: Array.isArray(raw.followedBrands)
      ? raw.followedBrands
      : base.followedBrands,
    savedSlugs: Array.isArray(raw.savedSlugs) ? raw.savedSlugs : base.savedSlugs,
    newsletter: Array.isArray(raw.newsletter)
      ? raw.newsletter.map(normalizeNewsletterEntry).filter(Boolean)
      : [],
    shopSuggestions: Array.isArray(raw.shopSuggestions) ? raw.shopSuggestions : [],
    users: Array.isArray(raw.users) ? raw.users : [],
    authCodes: Array.isArray(raw.authCodes) ? raw.authCodes : [],
    signupEvents: Array.isArray(raw.signupEvents) ? raw.signupEvents : [],
    emailLogs: Array.isArray(raw.emailLogs) ? raw.emailLogs : [],
    approvedChallenges: Array.isArray(raw.approvedChallenges) ? raw.approvedChallenges : [],
    digestRuns: Array.isArray(raw.digestRuns) ? raw.digestRuns : [],
    lastNightlyScan:
      typeof raw.lastNightlyScan === 'string'
        ? raw.lastNightlyScan
        : base.lastNightlyScan,
    priceOverrides:
      raw.priceOverrides && typeof raw.priceOverrides === 'object'
        ? raw.priceOverrides
        : {},
  };
}

function ensureStateFile(dataDir, stateFile, seedCatalog = []) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(stateFile)) {
    fs.writeFileSync(stateFile, JSON.stringify(createInitialState(seedCatalog), null, 2), 'utf8');
  }
}

function hydrateLiveProducts(rawList = [], seedSlugs = new Set()) {
  const hydrated = [];
  for (const r of rawList) {
    if (!r || !r.slug || seedSlugs.has(r.slug)) continue;
    const offers = Array.isArray(r.offers) ? r.offers : [];
    if (!offers.length) continue;
    const bestPrice = Number(r.bestPrice || offers[0].price || 0);
    const regularPrice = Math.max(bestPrice, Number(r.regularPrice || bestPrice));
    const discountPct =
      regularPrice > bestPrice ? Math.round(((regularPrice - bestPrice) / regularPrice) * 100) : 0;
    const savings = Math.max(0, Math.round((regularPrice - bestPrice) * 100) / 100);
    const inStockShopCount = offers.filter((o) => o.inStock).length;
    const allTimeLow = Number.isFinite(Number(r.allTimeLow))
      ? Math.min(bestPrice, Number(r.allTimeLow))
      : discountPct >= 15
        ? bestPrice
        : Math.round(bestPrice * 0.96 * 100) / 100;
    const allTimeHigh = Number.isFinite(Number(r.allTimeHigh))
      ? Math.max(regularPrice, Number(r.allTimeHigh))
      : regularPrice;
    const hasRealDailyDrop = Boolean(r.isTodaysDrop && Number(r.dailyDropDollars) > 0);
    const dailyDropDollars = hasRealDailyDrop
      ? Number(r.dailyDropDollars)
      : discountPct >= 20
        ? Math.max(1, Math.round(savings * 0.25))
        : 0;
    const dailyDropPct = hasRealDailyDrop
      ? Number(r.dailyDropPct || 0)
      : discountPct >= 20
        ? Math.min(25, Math.round(discountPct * 0.35))
        : 0;
    const primaryCurrency = offers[0]?.currency || 'CAD';

    hydrated.push({
      id: r.id,
      slug: r.slug,
      sku: r.sku || r.slug.slice(0, 16).toUpperCase(),
      upc: r.upc || '',
      brandSlug: r.brandSlug,
      brandName: r.brandName,
      brandCountry: r.brandCountry || 'Canada',
      categorySlug: r.categorySlug,
      subCategorySlug: r.subCategorySlug,
      name: r.name,
      summary: r.summary,
      image: r.image,
      regularPrice,
      bestPrice,
      allTimeLow,
      allTimeHigh,
      discountPct,
      dailyDropDollars,
      dailyDropPct,
      weeklyDropDollars: Math.max(savings, dailyDropDollars),
      isTodaysDrop: hasRealDailyDrop || (discountPct >= 25 && inStockShopCount > 0),
      inStock: inStockShopCount > 0,
      shopCount: offers.length,
      inStockShopCount,
      watchersCount: 6 + (Number(r.id || 1) % 38) + (offers.length > 1 ? 14 : 0),
      colors: Array.isArray(r.colors) ? r.colors : [],
      sizes: Array.isArray(r.sizes) ? r.sizes : [],
      specs: {
        en: {
          Source: 'Live verified clothing boutique feed',
          Currency: primaryCurrency,
          Availability: inStockShopCount > 0 ? `${inStockShopCount} shop(s) in stock` : 'Out of stock',
        },
        fr: {
          Source: 'Flux boutiques mode vérifiées',
          Devise: primaryCurrency,
          Disponibilité: inStockShopCount > 0 ? `${inStockShopCount} boutique(s) en stock` : 'Rupture de stock',
        },
      },
      offers,
      countries: Array.isArray(r.countries)
        ? r.countries
        : [...new Set(offers.map((o) => o.country || 'CA'))],
      realPoints: Array.isArray(r.realPoints) ? r.realPoints : null,
      priceHistory: null, // Computed lazily via store.getPriceHistory()
      isLiveIngested: true,
    });
  }
  return hydrated;
}

class Store {
  constructor() {
    this.categories = CATEGORIES;
    this.shops = SHOPS;
    this.shopMap = new Map(SHOPS.map((s) => [s.slug, s]));
    this.seedProducts = buildSeedProducts();
    this.seedSlugSet = new Set(this.seedProducts.map((p) => p.slug));
    this.liveSyncedAt = LIVE_CATALOG_SNAPSHOT?.syncedAt || null;
    this.liveProducts = hydrateLiveProducts(
      LIVE_CATALOG_SNAPSHOT?.products || [],
      this.seedSlugSet
    );
    this.baseProducts = [...this.seedProducts, ...this.liveProducts];
    this.brands = [];
    this.brandMap = new Map();
    this.searchIndex = [];
    this.filePersistenceEnabled = !IS_SERVERLESS;
    this.dataDir = null;
    this.stateFile = null;
    this.isDirty = false;

    if (this.filePersistenceEnabled) {
      try {
        const { dataDir, stateFile } = resolveStatePaths();
        this.dataDir = dataDir;
        this.stateFile = stateFile;
        ensureStateFile(dataDir, stateFile, this.baseProducts);
        const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        const needsSavedInit = !Array.isArray(parsed?.savedSlugs);
        this.state = normalizeState(parsed, this.baseProducts);
        if (needsSavedInit) {
          this.saveState();
        }
      } catch (_err) {
        this.filePersistenceEnabled = false;
        this.state = createInitialState(this.baseProducts);
      }
    } else {
      this.state = createInitialState(this.baseProducts);
    }

    this.syncProducts();
  }

  applyLiveCatalog(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.products) || !snapshot.products.length) return;
    if (this.liveSyncedAt && snapshot.syncedAt && snapshot.syncedAt <= this.liveSyncedAt) return;
    this.liveSyncedAt = snapshot.syncedAt || new Date().toISOString();
    this.liveProducts = hydrateLiveProducts(snapshot.products, this.seedSlugSet);
    this.baseProducts = [...this.seedProducts, ...this.liveProducts];
    this.syncProducts();
  }

  applyState(nextState) {
    this.state = normalizeState(nextState, this.baseProducts);
    this.isDirty = false;
    this.syncProducts();
  }

  saveState() {
    this.isDirty = true;
    if (!this.filePersistenceEnabled || !this.stateFile) {
      return;
    }
    try {
      fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf8');
      this.isDirty = false;
    } catch (_err) {
      this.filePersistenceEnabled = false;
    }
  }

  rebuildBrands() {
    const map = new Map(BRANDS.map((b) => [b.slug, { ...b }]));
    for (const p of this.products) {
      if (!p.brandSlug) continue;
      if (!map.has(p.brandSlug)) {
        map.set(p.brandSlug, {
          slug: p.brandSlug,
          name: p.brandName || p.brandSlug,
          country: p.brandCountry || 'Canada',
          marquee: false,
        });
      }
    }
    this.brandMap = map;
    this.brands = [...map.values()];
  }

  syncProducts() {
    const overrides = this.state.priceOverrides || {};
    this.products = this.baseProducts.map((p) => {
      const override = overrides[p.slug];
      if (!override) return p;

      const offers = p.offers.map((o, idx) =>
        idx === 0 ? { ...o, price: override.bestPrice, checkedAgo: 'just now' } : o
      );
      const bestPrice = override.bestPrice;
      const discountPct = Math.round(((p.regularPrice - bestPrice) / p.regularPrice) * 100);
      const allTimeLow = Math.min(p.allTimeLow, bestPrice);
      const priceHistory = p.priceHistory ? { ...p.priceHistory } : null;
      const firstShop = offers[0]?.shopSlug;
      if (priceHistory && firstShop && priceHistory[firstShop]) {
        const pts = [...priceHistory[firstShop]];
        pts[pts.length - 1] = { ...pts[pts.length - 1], price: bestPrice };
        priceHistory[firstShop] = pts;
      }
      return {
        ...p,
        bestPrice,
        discountPct,
        allTimeLow,
        dailyDropDollars: override.dailyDropDollars ?? p.dailyDropDollars,
        dailyDropPct: override.dailyDropPct ?? p.dailyDropPct,
        isTodaysDrop: true,
        offers,
        priceHistory,
      };
    });
    this.rebuildBrands();
    this.searchIndex = buildSearchIndex(this.products, this.categories, this.shopMap);
  }

  getPriceHistory(product) {
    if (product.priceHistory) return product.priceHistory;
    const shopSlugs = (product.offers || []).map((o) => o.shopSlug);
    const generated = buildHistory(
      product.regularPrice,
      product.bestPrice,
      shopSlugs,
      Number(product.id || 1) % 17
    );
    // Pin each shop's final point to its exact live offer price
    for (const offer of product.offers || []) {
      const pts = generated[offer.shopSlug];
      if (pts && pts.length) {
        pts[pts.length - 1] = { ...pts[pts.length - 1], price: offer.price };
      }
    }
    // Overlay real accumulated nightly ledger snapshots onto the primary shop's series
    const primarySlug = product.offers?.[0]?.shopSlug;
    if (primarySlug && Array.isArray(product.realPoints) && product.realPoints.length >= 2 && generated[primarySlug]) {
      const byDate = new Map(generated[primarySlug].map((pt) => [pt.date, pt]));
      for (const real of product.realPoints) {
        if (real?.d && Number.isFinite(Number(real.p))) {
          byDate.set(real.d, { date: real.d, price: Number(real.p) });
        }
      }
      generated[primarySlug] = [...byDate.values()]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-180);
    }
    return generated;
  }

  getEnrichedOffers(product) {
    return product.offers.map((offer) => {
      const shop = this.shopMap.get(offer.shopSlug);
      const offerDiscount = Math.max(
        0,
        Math.round(((offer.regularPrice - offer.price) / offer.regularPrice) * 100)
      );
      const productUrl = buildVendorProductUrl(shop, product, offer, 'en');
      const productUrlFr = buildVendorProductUrl(shop, product, offer, 'fr');
      const fallbackUrl = buildVendorSearchUrl(shop, product, 'en');
      const fallbackUrlFr = buildVendorSearchUrl(shop, product, 'fr');
      const country = shop?.country || offer.country || 'CA';
      const currency = offer.currency || shop?.currency || 'CAD';
      return {
        ...offer,
        discountPct: offerDiscount,
        shopName: shop?.name || offer.shopSlug,
        city: shop?.city || 'Toronto',
        province: shop?.province || 'ON',
        country,
        currency,
        nativePrice: offer.nativePrice ?? offer.price,
        nativeRegularPrice: offer.nativeRegularPrice ?? offer.regularPrice,
        shipsTo: shop?.shipsTo || [country],
        platform: shop?.platform || 'custom',
        website: shop?.website || '',
        productUrl,
        productUrlFr,
        fallbackUrl,
        fallbackUrlFr,
        isDirectProductLink: Boolean(offer?.url && /^https?:\/\//i.test(offer.url)),
        verified: Boolean(shop?.verified),
        partner: Boolean(shop?.partner),
        freeShippingMin: shop?.freeShippingMin ?? 125,
        shippingNote: shop?.shippingNote || { en: 'Standard shipping', fr: 'Livraison standard' },
      };
    });
  }

  computeDealScore(product) {
    const discountPart = Math.min(48, product.discountPct * 0.85);
    const lowBonus = product.bestPrice <= product.allTimeLow * 1.01 ? 26 : 12;
    const stockBonus = Math.min(16, (product.inStockShopCount || 0) * 4);
    const dropBonus = Math.min(10, (product.dailyDropPct || 0) * 0.5);
    return Math.min(99, Math.max(42, Math.round(discountPart + lowBonus + stockBonus + dropBonus)));
  }

  getSparkline(product) {
    const firstShop = product.offers?.[0]?.shopSlug;
    const history = this.getPriceHistory(product);
    const pts = (firstShop && history?.[firstShop]) || [];
    if (pts.length <= 12) return pts.map((p) => p.price);
    const step = (pts.length - 1) / 11;
    const sampled = [];
    for (let i = 0; i < 12; i++) {
      sampled.push(pts[Math.round(i * step)].price);
    }
    return sampled;
  }

  serializeCard(p, preferredCountry = '') {
    const enrichedOffers = this.getEnrichedOffers(p);
    const pref = String(preferredCountry || '').toUpperCase();
    const bestOffer =
      (pref && enrichedOffers.find((o) => o.country === pref && o.inStock)) ||
      (pref && enrichedOffers.find((o) => o.country === pref)) ||
      enrichedOffers[0];
    const countries = [...new Set(enrichedOffers.map((o) => o.country || 'CA'))];
    const shipsTo = [...new Set(enrichedOffers.flatMap((o) => o.shipsTo || [o.country || 'CA']))];
    return {
      id: p.id,
      slug: p.slug,
      sku: p.sku,
      upc: p.upc,
      brandSlug: p.brandSlug,
      brandName: p.brandName,
      categorySlug: p.categorySlug,
      subCategorySlug: p.subCategorySlug,
      name: p.name,
      summary: p.summary,
      image: p.image,
      regularPrice: p.regularPrice,
      bestPrice: p.bestPrice,
      allTimeLow: p.allTimeLow,
      discountPct: p.discountPct,
      dailyDropDollars: p.dailyDropDollars,
      dailyDropPct: p.dailyDropPct,
      weeklyDropDollars: p.weeklyDropDollars,
      inStock: p.inStock,
      shopCount: p.shopCount,
      inStockShopCount: p.inStockShopCount,
      watchersCount: p.watchersCount,
      colors: p.colors || [],
      sizes: p.sizes || [],
      specs: p.specs || {},
      countries,
      shipsTo,
      bestShopSlug: bestOffer?.shopSlug || 'best-clothing-deals',
      bestShopName: bestOffer?.shopName || 'Best Clothing Deals',
      bestShopCountry: bestOffer?.country || 'CA',
      bestShopCurrency: bestOffer?.currency || 'CAD',
      bestNativePrice: bestOffer?.nativePrice ?? p.bestPrice,
      bestNativeRegularPrice: bestOffer?.nativeRegularPrice ?? p.regularPrice,
      bestShopFreeShipMin: bestOffer?.freeShippingMin ?? 99,
      isRecordLow: p.bestPrice <= p.allTimeLow,
      dealScore: this.computeDealScore(p),
      sparkline: this.getSparkline(p),
    };
  }

  toggleSaved(slug) {
    const prod = this.getProductBySlug(slug);
    if (!prod) throw new Error('Product not found');
    const set = new Set(this.state.savedSlugs || []);
    let saved = false;
    if (set.has(prod.slug)) {
      set.delete(prod.slug);
      saved = false;
    } else {
      set.add(prod.slug);
      saved = true;
    }
    this.state.savedSlugs = [...set];
    this.saveState();
    return { slug: prod.slug, saved, savedSlugs: this.state.savedSlugs };
  }

  getSavedDetailed() {
    const slugs = this.state.savedSlugs || [];
    return slugs
      .map((s) => this.getProductBySlug(s))
      .filter(Boolean)
      .map((p) => this.serializeCard(p));
  }

  getCategoryCounts(productList = null) {
    const source = Array.isArray(productList) ? productList : this.products;
    const counts = {};
    const subCounts = {};
    for (const p of source) {
      counts[p.categorySlug] = (counts[p.categorySlug] || 0) + 1;
      subCounts[p.subCategorySlug] = (subCounts[p.subCategorySlug] || 0) + 1;
    }
    return this.categories.map((cat) => ({
      ...cat,
      dealCount: counts[cat.slug] || 0,
      subcategories: cat.subcategories.map((sub) => ({
        ...sub,
        dealCount: subCounts[sub.slug] || 0,
      })),
    }));
  }

  getSummaryStats() {
    const onSale = this.products.filter((p) => p.discountPct > 0);
    const avgDiscount = onSale.length
      ? Math.round(onSale.reduce((sum, p) => sum + p.discountPct, 0) / onSale.length)
      : 0;
    const totalOffers = this.products.reduce((sum, p) => sum + p.offers.length, 0);
    return {
      dealsCount: onSale.length,
      totalProducts: this.products.length,
      totalOffers,
      shopsCount: this.shops.length,
      avgDiscount,
      lastNightlyScan: this.liveSyncedAt || this.state.lastNightlyScan,
    };
  }

  getProductBySlug(slug) {
    return this.products.find((p) => p.slug === slug || String(p.id) === String(slug));
  }

  evaluateAlerts() {
    let changed = false;
    this.state.alerts = this.state.alerts.map((alert) => {
      if (alert.paused) {
        return { ...alert, status: 'paused' };
      }
      const prod = this.getProductBySlug(alert.productSlug);
      if (!prod) return alert;
      const nextStatus = prod.bestPrice <= alert.targetPrice ? 'triggered' : 'armed';
      if (nextStatus !== alert.status) changed = true;
      return { ...alert, status: nextStatus };
    });
    if (changed) this.saveState();
  }

  getAlertsDetailed() {
    this.evaluateAlerts();
    return this.state.alerts.map((alert) => {
      const prod = this.getProductBySlug(alert.productSlug);
      return {
        ...alert,
        product: prod
          ? {
              id: prod.id,
              slug: prod.slug,
              name: prod.name,
              brandName: prod.brandName,
              image: prod.image,
              bestPrice: prod.bestPrice,
              regularPrice: prod.regularPrice,
              discountPct: prod.discountPct,
              inStock: prod.inStock,
              bestShopName: this.shopMap.get(prod.offers[0]?.shopSlug)?.name || 'Best Clothing Deals',
            }
          : null,
      };
    });
  }

  createAlert({ productSlug, variantLabel, targetPrice, email }) {
    const prod = this.getProductBySlug(productSlug);
    if (!prod) {
      throw new Error('Product not found');
    }
    const price = Number(targetPrice);
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Invalid target price');
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      throw new Error('Invalid email address');
    }

    const alert = {
      id: `alrt-${Date.now().toString(36)}`,
      productId: prod.id,
      productSlug: prod.slug,
      variantLabel: variantLabel || prod.sizes?.[0]?.label || 'Default',
      targetPrice: Math.round(price * 100) / 100,
      email: cleanEmail,
      status: prod.bestPrice <= price ? 'triggered' : 'armed',
      paused: false,
      createdAt: new Date().toISOString(),
    };
    this.state.alerts.unshift(alert);
    this.saveState();
    return this.getAlertsDetailed().find((a) => a.id === alert.id);
  }

  updateAlert(id, patch) {
    const idx = this.state.alerts.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const current = this.state.alerts[idx];
    const next = { ...current };
    if (typeof patch.paused === 'boolean') {
      next.paused = patch.paused;
    }
    if (patch.targetPrice !== undefined) {
      const val = Number(patch.targetPrice);
      if (Number.isFinite(val) && val > 0) {
        next.targetPrice = Math.round(val * 100) / 100;
      }
    }
    this.state.alerts[idx] = next;
    this.evaluateAlerts();
    this.saveState();
    return this.getAlertsDetailed().find((a) => a.id === id);
  }

  deleteAlert(id) {
    const before = this.state.alerts.length;
    this.state.alerts = this.state.alerts.filter((a) => a.id !== id);
    if (this.state.alerts.length !== before) {
      this.saveState();
      return true;
    }
    return false;
  }

  simulateNightlyScan() {
    // Drops 3 random armed-alert or popular products by 4%–8% so users can watch alerts trigger live!
    const armedSlugs = this.state.alerts
      .filter((a) => !a.paused && a.status === 'armed')
      .map((a) => a.productSlug);
    const targets = armedSlugs.length
      ? armedSlugs.slice(0, 2)
      : this.products.filter((p) => p.inStock).slice(0, 2).map((p) => p.slug);

    const dropped = [];
    for (const slug of targets) {
      const prod = this.getProductBySlug(slug);
      if (!prod) continue;
      const alertForProd = this.state.alerts.find((a) => a.productSlug === slug && !a.paused);
      const nextBest = alertForProd
        ? Math.max(10, Math.round(Math.min(prod.bestPrice * 0.94, alertForProd.targetPrice - 1) * 100) / 100)
        : Math.max(10, Math.round(prod.bestPrice * 0.94 * 100) / 100);
      const dropDollars = Math.max(1, Math.round(prod.bestPrice - nextBest));
      const dropPct = Math.max(1, Math.round((dropDollars / prod.bestPrice) * 100));
      this.state.priceOverrides[slug] = {
        bestPrice: nextBest,
        dailyDropDollars: dropDollars,
        dailyDropPct: dropPct,
      };
      dropped.push({ slug, name: prod.name, oldPrice: prod.bestPrice, newPrice: nextBest });
    }
    this.state.lastNightlyScan = new Date().toISOString();
    this.syncProducts();
    this.evaluateAlerts();
    this.saveState();
    return {
      scannedAt: this.state.lastNightlyScan,
      dropped,
      alerts: this.getAlertsDetailed(),
    };
  }

  toggleFollowBrand(brandSlug) {
    const set = new Set(this.state.followedBrands || []);
    let following = false;
    if (set.has(brandSlug)) {
      set.delete(brandSlug);
      following = false;
    } else {
      set.add(brandSlug);
      following = true;
    }
    this.state.followedBrands = [...set];
    this.saveState();
    return { brandSlug, following, followedBrands: this.state.followedBrands };
  }

  getNewsletterSubscriber(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    return (this.state.newsletter || []).find((n) => n.email === clean) || null;
  }

  getActiveNewsletterSubscribers() {
    return (this.state.newsletter || []).filter((n) => n && n.status !== 'unsubscribed');
  }

  upsertNewsletterSubscription({
    email,
    name,
    userId,
    locale = 'en-ca',
    frequency,
    minDiscountPct,
    includeTodaysDrops,
    includeRecordLows,
    followedCategories,
    followedBrands,
    followedShops,
    status = 'active',
  } = {}) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) throw new Error('Invalid email');
    if (!Array.isArray(this.state.newsletter)) this.state.newsletter = [];

    const now = new Date().toISOString();
    const existingIdx = this.state.newsletter.findIndex((n) => n.email === clean);
    const existing = existingIdx >= 0 ? normalizeNewsletterEntry(this.state.newsletter[existingIdx]) : null;
    const linkedUser = this.getUserByEmail(clean);

    const validCatSlugs = new Set(this.categories.map((c) => c.slug));
    const validBrandSlugs = new Set(this.brands.map((b) => b.slug));
    const validShopSlugs = new Set(this.shops.map((s) => s.slug));

    const cleanSlugList = (arr, validSet) => {
      if (!Array.isArray(arr)) return null;
      return [...new Set(arr.map((s) => String(s || '').trim().toLowerCase()).filter((s) => validSet.has(s)))].slice(0, 40);
    };

    const nextCategories = cleanSlugList(followedCategories, validCatSlugs);
    const nextBrands = cleanSlugList(followedBrands, validBrandSlugs);
    const nextShops = cleanSlugList(followedShops, validShopSlugs);

    const parsedMinDisc =
      minDiscountPct !== undefined && minDiscountPct !== null && minDiscountPct !== ''
        ? Number(minDiscountPct)
        : null;

    const record = normalizeNewsletterEntry({
      ...(existing || {}),
      id: existing?.id || `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      email: clean,
      name: name !== undefined ? String(name || '').trim().slice(0, 80) : existing?.name || linkedUser?.name || '',
      userId: userId || existing?.userId || linkedUser?.id || '',
      status: status === 'unsubscribed' ? 'unsubscribed' : 'active',
      locale: String(locale || existing?.locale || linkedUser?.locale || 'en-ca').toLowerCase(),
      frequency:
        frequency === 'daily' || frequency === 'drops_only' || frequency === 'weekly'
          ? frequency
          : existing?.frequency || 'daily',
      minDiscountPct:
        parsedMinDisc !== null && Number.isFinite(parsedMinDisc)
          ? Math.max(0, Math.min(80, Math.round(parsedMinDisc)))
          : existing?.minDiscountPct ?? 20,
      includeTodaysDrops:
        typeof includeTodaysDrops === 'boolean'
          ? includeTodaysDrops
          : existing?.includeTodaysDrops ?? true,
      includeRecordLows:
        typeof includeRecordLows === 'boolean'
          ? includeRecordLows
          : existing?.includeRecordLows ?? true,
      followedCategories: nextCategories ?? existing?.followedCategories ?? [],
      followedBrands: nextBrands ?? existing?.followedBrands ?? [],
      followedShops: nextShops ?? existing?.followedShops ?? [],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      unsubscribedAt: status === 'unsubscribed' ? now : null,
    });

    if (existingIdx >= 0) {
      this.state.newsletter[existingIdx] = record;
    } else {
      this.state.newsletter.push(record);
      this.recordSignupEvent({
        type: 'newsletter_subscribed',
        userId: record.userId,
        email: clean,
        name: record.name,
        locale: record.locale,
        channel: 'newsletter',
        meta: {
          frequency: record.frequency,
          followedCount:
            record.followedCategories.length +
            record.followedBrands.length +
            record.followedShops.length,
        },
      });
    }
    this.saveState();
    return {
      ok: true,
      email: clean,
      alreadySubscribed: Boolean(existing && existing.status === 'active'),
      subscriber: record,
    };
  }

  unsubscribeNewsletter(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const idx = (this.state.newsletter || []).findIndex((n) => n.email === clean);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    const updated = normalizeNewsletterEntry({
      ...this.state.newsletter[idx],
      status: 'unsubscribed',
      unsubscribedAt: now,
      updatedAt: now,
    });
    this.state.newsletter[idx] = updated;
    this.recordSignupEvent({
      type: 'newsletter_unsubscribed',
      userId: updated.userId,
      email: clean,
      name: updated.name,
      locale: updated.locale,
      channel: 'newsletter',
    });
    this.saveState();
    return updated;
  }

  recordDigestSent({ email, dealsCount = 0 } = {}) {
    const sub = this.getNewsletterSubscriber(email);
    if (!sub) return null;
    const now = new Date().toISOString();
    sub.lastDigestSentAt = now;
    sub.lastDigestDealsCount = Number(dealsCount) || 0;
    sub.digestsSentCount = (Number(sub.digestsSentCount) || 0) + 1;
    sub.updatedAt = now;
    this.saveState();
    return sub;
  }

  recordDigestRun(run = {}) {
    if (!Array.isArray(this.state.digestRuns)) this.state.digestRuns = [];
    const entry = {
      id: `dig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      triggeredBy: String(run.triggeredBy || 'manual'),
      cadence: String(run.cadence || 'daily'),
      testOnly: Boolean(run.testOnly),
      totalSubscribers: Number(run.totalSubscribers || 0),
      sentCount: Number(run.sentCount || 0),
      skippedCount: Number(run.skippedCount || 0),
      failedCount: Number(run.failedCount || 0),
      sentAt: new Date().toISOString(),
    };
    this.state.digestRuns.unshift(entry);
    if (this.state.digestRuns.length > 50) {
      this.state.digestRuns = this.state.digestRuns.slice(0, 50);
    }
    this.saveState();
    return entry;
  }

  subscribeNewsletter(email, locale = 'en-ca', prefs = {}) {
    return this.upsertNewsletterSubscription({
      email,
      locale,
      ...prefs,
      status: 'active',
    });
  }

  suggestShop({
    name,
    website,
    city,
    province,
    country,
    email,
    notes,
    finalUrl,
    verifiedHttpStatus,
    platform,
    ingestable,
    searchUrl,
  }) {
    if (!name || !website) throw new Error('Shop name and website are required');
    const entry = {
      id: `sug-${Date.now().toString(36)}`,
      name: String(name).trim(),
      website: String(website).trim(),
      finalUrl: finalUrl ? String(finalUrl).trim() : String(website).trim(),
      verifiedHttpStatus: Number.isFinite(Number(verifiedHttpStatus)) ? Number(verifiedHttpStatus) : null,
      city: String(city || '').trim(),
      province: String(province || 'ON').trim(),
      country: String(country || 'CA').trim().toUpperCase(),
      platform: String(platform || 'unknown'),
      ingestable: Boolean(ingestable),
      searchUrl: searchUrl ? String(searchUrl).trim() : '',
      email: String(email || '').trim(),
      notes: String(notes || '').trim(),
      createdAt: new Date().toISOString(),
    };
    this.state.shopSuggestions.unshift(entry);
    this.saveState();
    return entry;
  }

  getUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    return (this.state.users || []).find((u) => u.email === clean) || null;
  }

  getUserByPhone(phone) {
    const clean = normalizePhoneNumber(phone);
    if (!clean) return null;
    return (this.state.users || []).find((u) => u.phone && u.phone === clean) || null;
  }

  getUserById(id) {
    const clean = String(id || '').trim();
    if (!clean) return null;
    return (this.state.users || []).find((u) => u.id === clean) || null;
  }

  createUser({
    email = '',
    phone = '',
    name,
    passwordHash = '',
    locale = 'en-ca',
    twoFactorEnabled = true,
    twoFactorChannel = 'email',
    signupMethod = 'password_2fa',
    signupSource = '',
    wantsDailyNewsletter = false,
  }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = normalizePhoneNumber(phone);
    if (!Array.isArray(this.state.users)) this.state.users = [];
    const now = new Date().toISOString();
    const resolvedChannel = twoFactorChannel === 'sms' && cleanPhone ? 'sms' : 'email';
    const user = {
      id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      email: cleanEmail,
      phone: cleanPhone,
      name: String(name || '').trim() || 'Shopper',
      passwordHash,
      verified: false,
      verifiedAt: null,
      phoneVerified: false,
      twoFactorEnabled: Boolean(twoFactorEnabled),
      twoFactorChannel: resolvedChannel,
      locale,
      signupMethod: String(signupMethod || 'password_2fa').slice(0, 40),
      signupSource: String(signupSource || '').trim().slice(0, 120),
      wantsDailyNewsletter: Boolean(wantsDailyNewsletter),
      lastEmailStatus: null,
      lastEmailMessageId: null,
      createdAt: now,
      lastLoginAt: now,
    };
    this.state.users.push(user);
    this.saveState();
    return user;
  }

  deleteUser(id) {
    if (!Array.isArray(this.state.users)) return false;
    const before = this.state.users.length;
    this.state.users = this.state.users.filter((u) => u.id !== id);
    if (this.state.users.length !== before) {
      this.saveState();
      return true;
    }
    return false;
  }

  touchUserLogin(id) {
    const user = this.getUserById(id);
    if (!user) return null;
    user.lastLoginAt = new Date().toISOString();
    this.saveState();
    return user;
  }

  markUserVerified(id, { emailVerified = false, phoneVerified = false } = {}) {
    const user = this.getUserById(id);
    if (!user) return null;
    const now = new Date().toISOString();
    if (emailVerified || (!emailVerified && !phoneVerified)) {
      user.verified = true;
      if (!user.verifiedAt) user.verifiedAt = now;
    }
    if (phoneVerified) {
      user.phoneVerified = true;
      if (!user.verifiedAt) user.verifiedAt = now;
    }
    user.lastLoginAt = now;
    this.saveState();
    return user;
  }

  updateUserEmailDelivery(userIdOrEmail, { status, messageId = null } = {}) {
    if (!userIdOrEmail || !status) return null;
    const user =
      this.getUserById(userIdOrEmail) ||
      this.getUserByEmail(userIdOrEmail);
    if (!user) return null;
    user.lastEmailStatus = String(status);
    if (messageId) user.lastEmailMessageId = String(messageId);
    this.saveState();
    return user;
  }

  recordSignupEvent({
    type,
    userId = '',
    email = '',
    phone = '',
    name = '',
    locale = 'en-ca',
    channel = 'email',
    provider = '',
    messageId = null,
    meta = null,
  }) {
    if (!Array.isArray(this.state.signupEvents)) this.state.signupEvents = [];
    const entry = {
      id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      type: String(type || 'signup_started'),
      userId: String(userId || ''),
      email: String(email || '').trim().toLowerCase(),
      phone: String(phone || '').trim(),
      name: String(name || '').trim().slice(0, 80),
      locale: String(locale || 'en-ca').toLowerCase(),
      channel: String(channel || 'email'),
      provider: String(provider || ''),
      messageId: messageId ? String(messageId) : null,
      meta: meta && typeof meta === 'object' ? meta : null,
      createdAt: new Date().toISOString(),
    };
    this.state.signupEvents.unshift(entry);
    if (this.state.signupEvents.length > 2000) {
      this.state.signupEvents = this.state.signupEvents.slice(0, 2000);
    }
    this.saveState();
    return entry;
  }

  recordEmailLog({
    messageId = null,
    direction = 'outbound',
    kind = 'twoFactor',
    from = '',
    to = '',
    subject = '',
    provider = 'preview',
    userId = '',
    challengeNonce = '',
    status = 'sent',
    error = '',
    detail = '',
  }) {
    if (!Array.isArray(this.state.emailLogs)) this.state.emailLogs = [];
    const now = new Date().toISOString();
    const cleanTo = String(to || '').trim().toLowerCase();
    const entry = {
      id: `eml-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      messageId: messageId ? String(messageId) : null,
      direction: direction === 'inbound' ? 'inbound' : 'outbound',
      kind: String(kind || 'twoFactor'),
      from: String(from || '').trim(),
      to: cleanTo,
      subject: String(subject || '').slice(0, 200),
      provider: String(provider || 'preview'),
      userId: String(userId || ''),
      challengeNonce: String(challengeNonce || ''),
      status: String(status || 'sent'),
      error: String(error || '').slice(0, 300),
      events: [
        {
          type: direction === 'inbound' ? 'email.received' : error ? 'send.failed' : 'api.accepted',
          at: now,
          detail: detail || error || `Accepted by ${provider}`,
        },
      ],
      createdAt: now,
      updatedAt: now,
      deliveredAt: status === 'delivered' ? now : null,
      confirmedAt: status === 'confirmed' ? now : null,
    };
    this.state.emailLogs.unshift(entry);
    if (this.state.emailLogs.length > 2000) {
      this.state.emailLogs = this.state.emailLogs.slice(0, 2000);
    }
    if (direction === 'outbound' && (userId || cleanTo)) {
      this.updateUserEmailDelivery(userId || cleanTo, { status: entry.status, messageId: entry.messageId });
    } else {
      this.saveState();
    }
    return entry;
  }

  getEmailLogById(id) {
    const clean = String(id || '').trim();
    if (!clean) return null;
    return (this.state.emailLogs || []).find((e) => e.id === clean) || null;
  }

  getEmailLogByMessageId(messageId) {
    const clean = String(messageId || '').trim();
    if (!clean) return null;
    return (this.state.emailLogs || []).find((e) => e.messageId && e.messageId === clean) || null;
  }

  getEmailLogByChallengeNonce(nonce) {
    const clean = String(nonce || '').trim();
    if (!clean) return null;
    return (this.state.emailLogs || []).find((e) => e.challengeNonce && e.challengeNonce === clean) || null;
  }

  updateEmailLogEvent({
    id = '',
    messageId = '',
    challengeNonce = '',
    eventType = '',
    status = '',
    detail = '',
    error = '',
    timestamp = '',
  }) {
    const entry =
      (id ? this.getEmailLogById(id) : null) ||
      (messageId ? this.getEmailLogByMessageId(messageId) : null) ||
      (challengeNonce ? this.getEmailLogByChallengeNonce(challengeNonce) : null);
    if (!entry) return null;

    const at = timestamp || new Date().toISOString();
    const STATUS_RANK = {
      queued: 1,
      sent: 2,
      delivery_delayed: 2,
      delivered: 3,
      opened: 4,
      clicked: 4,
      confirmed: 5,
      received: 5,
      bounced: 6,
      complained: 6,
      failed: 6,
    };

    const nextStatus = String(status || '').trim();
    if (nextStatus) {
      const currentRank = STATUS_RANK[entry.status] || 0;
      const nextRank = STATUS_RANK[nextStatus] || 0;
      // Preserve 'confirmed' over later open/click/delivered webhooks, but always surface bounce/complaint/failure
      if (
        nextStatus === 'confirmed' ||
        nextStatus === 'bounced' ||
        nextStatus === 'complained' ||
        nextStatus === 'failed' ||
        (entry.status !== 'confirmed' && nextRank >= currentRank)
      ) {
        entry.status = nextStatus;
      }
    }

    if (nextStatus === 'delivered' && !entry.deliveredAt) {
      entry.deliveredAt = at;
    }
    if (nextStatus === 'confirmed') {
      entry.confirmedAt = at;
      if (!entry.deliveredAt) entry.deliveredAt = at;
    }
    if (error) {
      entry.error = String(error).slice(0, 300);
    }

    if (!Array.isArray(entry.events)) entry.events = [];
    const lastEvt = entry.events[entry.events.length - 1];
    if (!lastEvt || lastEvt.type !== eventType || lastEvt.detail !== detail) {
      entry.events.push({
        type: String(eventType || nextStatus || 'status.updated'),
        at,
        detail: String(detail || error || '').slice(0, 240),
      });
      if (entry.events.length > 25) {
        entry.events = entry.events.slice(-25);
      }
    }
    entry.updatedAt = at;

    if (entry.direction === 'outbound' && (entry.userId || entry.to)) {
      this.updateUserEmailDelivery(entry.userId || entry.to, {
        status: entry.status,
        messageId: entry.messageId,
      });
    } else {
      this.saveState();
    }
    return entry;
  }

  pruneApprovedChallenges() {
    const now = Date.now();
    if (!Array.isArray(this.state.approvedChallenges)) {
      this.state.approvedChallenges = [];
      return;
    }
    this.state.approvedChallenges = this.state.approvedChallenges.filter(
      (c) => c && c.expiresAt > now
    );
  }

  recordApprovedChallenge({ nonce, userId, ttlSeconds = 90 }) {
    const cleanNonce = String(nonce || '').trim();
    const cleanUserId = String(userId || '').trim();
    if (!cleanNonce || !cleanUserId) return null;
    this.pruneApprovedChallenges();
    this.state.approvedChallenges = this.state.approvedChallenges.filter(
      (c) => c.nonce !== cleanNonce
    );
    const now = Date.now();
    const record = {
      nonce: cleanNonce,
      userId: cleanUserId,
      approvedAt: new Date(now).toISOString(),
      expiresAt: now + Math.max(15, Number(ttlSeconds) || 90) * 1000,
    };
    this.state.approvedChallenges.push(record);
    this.saveState();
    return record;
  }

  claimApprovedChallenge({ nonce, userId }) {
    const cleanNonce = String(nonce || '').trim();
    const cleanUserId = String(userId || '').trim();
    if (!cleanNonce || !cleanUserId) return null;
    this.pruneApprovedChallenges();
    const idx = this.state.approvedChallenges.findIndex(
      (c) => timingSafeEqualHex(c.nonce, cleanNonce) && c.userId === cleanUserId
    );
    if (idx === -1) return null;
    const [claimed] = this.state.approvedChallenges.splice(idx, 1);
    this.saveState();
    return claimed;
  }

  hasActiveAuthCode({ target, email, purpose, nonce = '' }) {
    const cleanTarget = String(target || email || '').trim().toLowerCase();
    this.pruneAuthCodes();
    return (this.state.authCodes || []).find((c) => {
      if ((c.target || c.email) !== cleanTarget || c.purpose !== purpose) return false;
      if (nonce) return Boolean(c.nonce && timingSafeEqualHex(c.nonce, nonce));
      return true;
    }) || null;
  }

  updateUserTwoFactor(id, { phone, phoneVerified, twoFactorEnabled, twoFactorChannel } = {}) {
    const user = this.getUserById(id);
    if (!user) return null;
    if (phone !== undefined) {
      const normalized = phone ? normalizePhoneNumber(phone) : '';
      if (normalized !== user.phone) {
        user.phone = normalized;
        user.phoneVerified = false;
      }
    }
    if (typeof phoneVerified === 'boolean') {
      user.phoneVerified = phoneVerified;
    }
    if (twoFactorChannel === 'email' || twoFactorChannel === 'sms') {
      user.twoFactorChannel = twoFactorChannel;
    }
    if (typeof twoFactorEnabled === 'boolean') {
      user.twoFactorEnabled = twoFactorEnabled;
    }
    this.saveState();
    return user;
  }

  updateUserPassword(id, passwordHash) {
    const user = this.getUserById(id);
    if (!user) return null;
    const now = new Date().toISOString();
    user.passwordHash = passwordHash;
    user.verified = true;
    if (!user.verifiedAt) user.verifiedAt = now;
    user.lastLoginAt = now;
    this.saveState();
    return user;
  }

  pruneAuthCodes() {
    const now = Date.now();
    if (!Array.isArray(this.state.authCodes)) {
      this.state.authCodes = [];
      return;
    }
    this.state.authCodes = this.state.authCodes.filter(
      (c) => c && c.expiresAt > now && (c.attempts || 0) < 5
    );
  }

  createAuthCode({ target, email, purpose, codeHash, ttlSeconds = 900, meta = null, nonce = '' }) {
    const cleanTarget = String(target || email || '').trim().toLowerCase();
    this.pruneAuthCodes();
    // Replace any previous unused code for the same destination + purpose
    this.state.authCodes = this.state.authCodes.filter(
      (c) => !((c.target || c.email) === cleanTarget && c.purpose === purpose)
    );
    const now = Date.now();
    this.state.authCodes.push({
      target: cleanTarget,
      email: cleanTarget,
      purpose,
      codeHash,
      nonce: String(nonce || ''),
      meta: meta && typeof meta === 'object' ? meta : null,
      attempts: 0,
      createdAt: now,
      expiresAt: now + ttlSeconds * 1000,
    });
    this.saveState();
  }

  consumeAuthCodeByNonce({ target, email, purpose, nonce }) {
    const cleanTarget = String(target || email || '').trim().toLowerCase();
    const cleanNonce = String(nonce || '').trim();
    if (!cleanTarget || !cleanNonce) return { valid: false, meta: null };
    this.pruneAuthCodes();
    const idx = this.state.authCodes.findIndex(
      (c) => (c.target || c.email) === cleanTarget && c.purpose === purpose
    );
    if (idx === -1) return { valid: false, meta: null };
    const entry = this.state.authCodes[idx];
    if (!entry.nonce || !timingSafeEqualHex(entry.nonce, cleanNonce)) {
      return { valid: false, meta: null };
    }
    const meta = entry.meta || null;
    const entryNonce = entry.nonce || '';
    this.state.authCodes.splice(idx, 1);
    this.saveState();
    return { valid: true, meta, nonce: entryNonce };
  }

  consumeAuthCodeRecord({ target, email, purpose, codeHash }) {
    const cleanTarget = String(target || email || '').trim().toLowerCase();
    this.pruneAuthCodes();
    const idx = this.state.authCodes.findIndex(
      (c) => (c.target || c.email) === cleanTarget && c.purpose === purpose
    );
    if (idx === -1) return { valid: false, meta: null, nonce: '' };
    const entry = this.state.authCodes[idx];
    if (!timingSafeEqualHex(entry.codeHash, codeHash)) {
      entry.attempts = (entry.attempts || 0) + 1;
      if (entry.attempts >= 5) {
        this.state.authCodes.splice(idx, 1);
      }
      this.saveState();
      return { valid: false, meta: null, nonce: '' };
    }
    const meta = entry.meta || null;
    const entryNonce = entry.nonce || '';
    this.state.authCodes.splice(idx, 1);
    this.saveState();
    return { valid: true, meta, nonce: entryNonce };
  }

  consumeAuthCode({ target, email, purpose, codeHash }) {
    return this.consumeAuthCodeRecord({ target, email, purpose, codeHash }).valid;
  }
}

export const store = globalThis.__bcdStore || (globalThis.__bcdStore = new Store());
