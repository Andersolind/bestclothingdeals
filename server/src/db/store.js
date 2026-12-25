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
          email: 'shopper@bestclothingdeals.com',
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
    lastNightlyScan: new Date().toISOString(),
    priceOverrides: {},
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
    newsletter: Array.isArray(raw.newsletter) ? raw.newsletter : [],
    shopSuggestions: Array.isArray(raw.shopSuggestions) ? raw.shopSuggestions : [],
    users: Array.isArray(raw.users) ? raw.users : [],
    authCodes: Array.isArray(raw.authCodes) ? raw.authCodes : [],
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

  subscribeNewsletter(email, locale = 'en-ca') {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean.includes('@')) throw new Error('Invalid email');
    const exists = this.state.newsletter.some((n) => n.email === clean);
    if (!exists) {
      this.state.newsletter.push({ email: clean, locale, createdAt: new Date().toISOString() });
      this.saveState();
    }
    return { ok: true, email: clean, alreadySubscribed: exists };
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
    twoFactorEnabled = false,
    twoFactorChannel = 'email',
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
      phoneVerified: false,
      twoFactorEnabled: Boolean(twoFactorEnabled),
      twoFactorChannel: resolvedChannel,
      locale,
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
    if (emailVerified || (!emailVerified && !phoneVerified)) {
      user.verified = true;
    }
    if (phoneVerified) {
      user.phoneVerified = true;
    }
    user.lastLoginAt = new Date().toISOString();
    this.saveState();
    return user;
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
    user.passwordHash = passwordHash;
    user.verified = true;
    user.lastLoginAt = new Date().toISOString();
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
    this.state.authCodes.splice(idx, 1);
    this.saveState();
    return { valid: true, meta };
  }

  consumeAuthCodeRecord({ target, email, purpose, codeHash }) {
    const cleanTarget = String(target || email || '').trim().toLowerCase();
    this.pruneAuthCodes();
    const idx = this.state.authCodes.findIndex(
      (c) => (c.target || c.email) === cleanTarget && c.purpose === purpose
    );
    if (idx === -1) return { valid: false, meta: null };
    const entry = this.state.authCodes[idx];
    if (!timingSafeEqualHex(entry.codeHash, codeHash)) {
      entry.attempts = (entry.attempts || 0) + 1;
      if (entry.attempts >= 5) {
        this.state.authCodes.splice(idx, 1);
      }
      this.saveState();
      return { valid: false, meta: null };
    }
    const meta = entry.meta || null;
    this.state.authCodes.splice(idx, 1);
    this.saveState();
    return { valid: true, meta };
  }

  consumeAuthCode({ target, email, purpose, codeHash }) {
    return this.consumeAuthCodeRecord({ target, email, purpose, codeHash }).valid;
  }
}

export const store = new Store();
