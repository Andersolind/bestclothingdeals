import { store } from '../db/store.js';
import { getMarket, toCad } from '../config/markets.js';
import { searchIndex, buildSuggestions } from '../services/searchEngine.js';

function parseList(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
  }
  return String(val).split(',').map((s) => s.trim()).filter(Boolean);
}

const GENDER_WOMEN_RE =
  /(?:^|[^a-z])(women'?s?|womens|woman|female|ladies|lady|femmes?|feminin[oa]?|donna|donne|wmns|w's|mulher(?:es)?|senhora)(?:[^a-z]|$)/i;
const GENDER_MEN_RE =
  /(?:^|[^a-z])(men'?s?|mens|male|hommes?|masculin[oa]?|uomo|uomini|homem|homens|m's)(?:[^a-z]|$)/i;
const HARDWARE_CONNECTOR_RE =
  /\b(connector|adapter|plug|cable|dynamo|thread|valve|nipple|bolt|screw)\b/i;

const STANDARD_SIZE_CODES = [
  'XXS',
  'XS',
  'XS/S',
  'S',
  'S/M',
  'M',
  'M/L',
  'L',
  'L/XL',
  'XL',
  'XL/XXL',
  'XXL',
];

function normalizeGenderParam(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v || v === 'all') return '';
  if (v === 'male' || v === 'men' || v === 'man' || v === 'm' || v === 'homme' || v === 'uomo') return 'male';
  if (v === 'female' || v === 'women' || v === 'woman' || v === 'w' || v === 'f' || v === 'femme' || v === 'donna') return 'female';
  return '';
}

function normalizeSizeParam(raw) {
  const v = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  if (/^(xxs|2xs|2xsmall|xx-?small)$/.test(v)) return 'XXS';
  if (/^(xs|x-?small|extrasmall)$/.test(v)) return 'XS';
  if (/^(xs\/s|xs-s|xsmall\/small)$/.test(v)) return 'XS/S';
  if (/^(s|sm|small)$/.test(v)) return 'S';
  if (/^(s\/m|s-m|small\/medium)$/.test(v)) return 'S/M';
  if (/^(m|md|med|medium)$/.test(v)) return 'M';
  if (/^(m\/l|m-l|medium\/large)$/.test(v)) return 'M/L';
  if (/^(l|lg|large)$/.test(v)) return 'L';
  if (/^(l\/xl|l-xl|lxl|large\/x-?large)$/.test(v)) return 'L/XL';
  if (/^(xl|x-?large|extralarge)$/.test(v)) return 'XL';
  if (/^(xl\/xxl|xl-xxl|xl\/2xl)$/.test(v)) return 'XL/XXL';
  if (/^(xxl|2xl|xx-?large)$/.test(v)) return 'XXL';
  return '';
}

const WOMENS_ONLY_BRANDS = new Set(['oak-and-fort', 'encircled', 'latitid', '38-graus']);

function detectProductGender(product) {
  if (!product) return '';
  if (WOMENS_ONLY_BRANDS.has(product.brandSlug)) return 'female';
  const raw = [product.name?.en, product.name?.fr, product.slug].filter(Boolean).join(' ');
  const folded = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const isW = GENDER_WOMEN_RE.test(folded);
  const isM = GENDER_MEN_RE.test(folded);
  if (isW && !isM) return 'female';
  if (isM && !isW) return 'male';
  return '';
}

function extractProductSizes(product, { onlyInStock = false } = {}) {
  const out = new Set();
  for (const entry of product?.sizes || []) {
    if (onlyInStock && entry && typeof entry === 'object' && entry.inStock === false) continue;
    const raw = String(typeof entry === 'string' ? entry : entry?.label || '').trim();
    if (!raw) continue;
    const cleaned = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\byouth\b/i.test(cleaned)) continue;
    const token = cleaned
      .replace(/\s+(?:hand|29|27\.5)$/i, '')
      .replace(/\s*-\s*(?:29|27\.5)$/i, '')
      .trim();
    const code = normalizeSizeParam(token);
    if (code) out.add(code);
  }
  return out;
}

function serializeCard(p) {
  return store.serializeCard(p);
}

function buildVendorFallbackLinks(rawQuery, { lang = 'en', country = 'CA' } = {}) {
  const q = String(rawQuery || '').trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);
  const encodedPlus = encoded.replace(/%20/g, '+');
  const targetCountry = String(country || 'CA').toUpperCase();

  const eligible = store.shops
    .filter((s) => s.searchUrl && s.website)
    .sort((a, b) => {
      const aDom = (a.country || 'CA') === targetCountry ? 2 : (a.shipsTo || []).includes(targetCountry) ? 1 : 0;
      const bDom = (b.country || 'CA') === targetCountry ? 2 : (b.shipsTo || []).includes(targetCountry) ? 1 : 0;
      return bDom - aDom;
    })
    .slice(0, 12);

  return eligible.map((shop) => {
    const tpl = lang === 'fr' && shop.searchUrlFr ? shop.searchUrlFr : shop.searchUrl;
    const url = tpl.replace('{queryPlus}', encodedPlus).replace('{query}', encoded);
    return {
      slug: shop.slug,
      name: shop.name,
      city: shop.city,
      province: shop.province,
      country: shop.country || 'CA',
      url,
    };
  });
}

export function compareProducts(query = {}) {
  const slugs = parseList(query.slugs).slice(0, 4);
  const items = slugs
    .map((s) => store.getProductBySlug(s))
    .filter(Boolean)
    .map((product) => {
      const offers = store.getEnrichedOffers(product);
      const span = Math.max(1, product.allTimeHigh - product.allTimeLow);
      const positionPct = Math.round(((product.bestPrice - product.allTimeLow) / span) * 100);
      const verdict =
        product.bestPrice <= product.allTimeLow * 1.01
          ? 'record'
          : positionPct <= 35
            ? 'good'
            : positionPct >= 75
              ? 'high'
              : 'average';
      return {
        ...store.serializeCard(product),
        offers,
        barometer: {
          verdict,
          positionPct,
          allTimeLow: product.allTimeLow,
          allTimeHigh: product.allTimeHigh,
        },
      };
    });
  return { status: 200, data: { items } };
}

export function suggestProducts(query = {}) {
  const rawQ = String(query.q || '');
  const locale = String(query.locale || '').toLowerCase();
  const market = getMarket(locale || (String(query.lang || query.l || 'en').startsWith('fr') ? 'fr-ca' : 'en-ca'));
  const rawLang = String(query.lang || query.l || market.lang || 'en').toLowerCase().slice(0, 2);
  const lang = ['en', 'fr', 'pt', 'it'].includes(rawLang) ? rawLang : 'en';
  const data = buildSuggestions(store, store.searchIndex, rawQ, lang, market.locale);
  return { status: 200, data };
}

export function listProducts(query = {}) {
  const rawQ = String(query.q || '').trim();
  const locale = String(query.locale || '').toLowerCase();
  const market = getMarket(locale || 'en-ca');
  const lang = String(query.lang || query.l || market.lang || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';
  const category = String(query.category || '').trim().toLowerCase();
  const countryFilter = String(query.country || '').trim().toUpperCase();
  const regionFilters = parseList(query.region || query.province).map((s) => s.toUpperCase());
  const domesticOnly = query.domesticOnly === '1' || query.domesticOnly === 'true';
  const brandFilters = parseList(query.brand).map((s) => s.toLowerCase());
  const shopFilters = parseList(query.shop).map((s) => s.toLowerCase());
  const genderFilters = [...new Set(parseList(query.gender).map(normalizeGenderParam).filter(Boolean))];
  const sizeFilters = [...new Set(parseList(query.size).map(normalizeSizeParam).filter(Boolean))];
  const saleOnly = query.sale === '1' || query.sale === 'true';
  const inStockOnly = query.inStock === '1' || query.inStock === 'true';
  const todaysDropsOnly = query.todaysDrops === '1' || query.todaysDrops === 'true';
  const rawMinPrice =
    query.minPrice !== undefined && query.minPrice !== null && String(query.minPrice).trim() !== ''
      ? Number(query.minPrice)
      : null;
  const rawMaxPrice =
    query.maxPrice !== undefined && query.maxPrice !== null && String(query.maxPrice).trim() !== ''
      ? Number(query.maxPrice)
      : null;
  const minPrice =
    rawMinPrice !== null && Number.isFinite(rawMinPrice) && rawMinPrice >= 0
      ? locale
        ? toCad(rawMinPrice, market.currency)
        : rawMinPrice
      : null;
  const maxPrice =
    rawMaxPrice !== null && Number.isFinite(rawMaxPrice) && rawMaxPrice >= 0
      ? locale
        ? toCad(rawMaxPrice, market.currency)
        : rawMaxPrice
      : null;
  const sort = String(query.sort || (rawQ ? 'relevance' : 'discount'));
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(48, Math.max(4, Number(query.limit || 16)));

  let relevanceScores = null;
  let matchMode = 'all';
  let baseMatches = store.products;

  if (rawQ) {
    const searchRes = searchIndex(store.searchIndex, rawQ);
    matchMode = searchRes.matchMode;
    relevanceScores = new Map(searchRes.items.map((item) => [item.product.slug, item.score]));
    baseMatches = searchRes.items.map((item) => item.product);
  }

  // Apply todaysDrops filter before facets
  const preCountryScoped = baseMatches.filter((p) => {
    if (todaysDropsOnly && !p.isTodaysDrop && p.dailyDropPct < 10) {
      return false;
    }
    return true;
  });

  // Compute country counts before country filter so country switcher always shows live totals
  const countryCountMap = {};
  for (const p of preCountryScoped) {
    const seenC = new Set();
    for (const o of p.offers) {
      const shop = store.shopMap.get(o.shopSlug);
      const cc = shop?.country || o.country || 'CA';
      if (!seenC.has(cc)) {
        seenC.add(cc);
        countryCountMap[cc] = (countryCountMap[cc] || 0) + 1;
      }
    }
  }

  // Country & domestic filter
  const activeCountryTarget =
    countryFilter && countryFilter !== 'ALL'
      ? countryFilter
      : domesticOnly
        ? market.country
        : '';

  const preCategoryScoped = preCountryScoped.filter((p) => {
    if (activeCountryTarget) {
      const matchesCountry = p.offers.some((o) => {
        const shop = store.shopMap.get(o.shopSlug);
        const cc = shop?.country || o.country || 'CA';
        if (domesticOnly) return cc === activeCountryTarget;
        const shipsTo = shop?.shipsTo || [cc];
        return cc === activeCountryTarget || shipsTo.includes(activeCountryTarget);
      });
      if (!matchesCountry) return false;
    }
    return true;
  });

  const scoped = preCategoryScoped.filter((p) => {
    if (category && category !== 'deals' && category !== 'all') {
      if (p.categorySlug !== category && p.subCategorySlug !== category) {
        return false;
      }
    }
    return true;
  });

  const matchesBaseFacets = (p) => {
    if (saleOnly && p.discountPct <= 0) return false;
    if (inStockOnly && !p.inStock) return false;
    if (minPrice !== null && Number.isFinite(minPrice) && p.bestPrice < minPrice) return false;
    if (maxPrice !== null && Number.isFinite(maxPrice) && p.bestPrice > maxPrice) return false;
    return true;
  };
  const matchesBrand = (p) => !brandFilters.length || brandFilters.includes(p.brandSlug);
  const matchesShop = (p) => !shopFilters.length || p.offers.some((o) => shopFilters.includes(o.shopSlug));
  const matchesRegion = (p) =>
    !regionFilters.length ||
    p.offers.some((o) => regionFilters.includes(String(store.shopMap.get(o.shopSlug)?.province || '').toUpperCase()));
  const genderCache = new Map();
  const getGender = (p) => {
    if (!genderCache.has(p.slug)) genderCache.set(p.slug, detectProductGender(p));
    return genderCache.get(p.slug);
  };
  const sizeCache = new Map();
  const getSizes = (p) => {
    if (!sizeCache.has(p.slug)) sizeCache.set(p.slug, extractProductSizes(p, { onlyInStock: inStockOnly }));
    return sizeCache.get(p.slug);
  };
  const matchesGender = (p) => !genderFilters.length || genderFilters.includes(getGender(p));
  const matchesSize = (p) => {
    if (!sizeFilters.length) return true;
    const pSizes = getSizes(p);
    return sizeFilters.some((code) => pSizes.has(code));
  };

  const baseFacetPool = scoped.filter(matchesBaseFacets);

  // Disjunctive facet counts so every active filter instantly updates counts across all other facets
  const genderCountMap = { male: 0, female: 0 };
  for (const p of baseFacetPool) {
    if (!matchesBrand(p) || !matchesShop(p) || !matchesRegion(p) || !matchesSize(p)) continue;
    const g = getGender(p);
    if (g === 'male' || g === 'female') genderCountMap[g] += 1;
  }

  const sizeCountMap = Object.fromEntries(STANDARD_SIZE_CODES.map((c) => [c, 0]));
  for (const p of baseFacetPool) {
    if (!matchesBrand(p) || !matchesShop(p) || !matchesRegion(p) || !matchesGender(p)) continue;
    for (const code of getSizes(p)) {
      if (code in sizeCountMap) sizeCountMap[code] += 1;
    }
  }

  const brandCountMap = {};
  for (const p of baseFacetPool) {
    if (!matchesShop(p) || !matchesRegion(p) || !matchesGender(p) || !matchesSize(p)) continue;
    brandCountMap[p.brandSlug] = (brandCountMap[p.brandSlug] || 0) + 1;
  }

  const shopCountMap = {};
  for (const p of baseFacetPool) {
    if (!matchesBrand(p) || !matchesRegion(p) || !matchesGender(p) || !matchesSize(p)) continue;
    const seenShops = new Set();
    for (const o of p.offers) {
      const shop = store.shopMap.get(o.shopSlug);
      const shopCc = shop?.country || o.country || 'CA';
      if (domesticOnly && activeCountryTarget && shopCc !== activeCountryTarget) continue;
      if (!seenShops.has(o.shopSlug)) {
        seenShops.add(o.shopSlug);
        shopCountMap[o.shopSlug] = (shopCountMap[o.shopSlug] || 0) + 1;
      }
    }
  }

  const regionCountMap = {};
  for (const p of baseFacetPool) {
    if (!matchesBrand(p) || !matchesShop(p) || !matchesGender(p) || !matchesSize(p)) continue;
    const seenRegions = new Set();
    for (const o of p.offers) {
      const shop = store.shopMap.get(o.shopSlug);
      const reg = shop?.province;
      const shopCc = shop?.country || o.country || 'CA';
      if (reg && (!activeCountryTarget || shopCc === activeCountryTarget) && !seenRegions.has(reg)) {
        seenRegions.add(reg);
        regionCountMap[reg] = (regionCountMap[reg] || 0) + 1;
      }
    }
  }

  const brandFacets = Object.entries(brandCountMap)
    .map(([slug, count]) => ({
      slug,
      name: store.brandMap.get(slug)?.name || slug,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const preferredShopCountry = activeCountryTarget || market.country;
  const shopFacets = Object.entries(shopCountMap)
    .map(([slug, count]) => ({
      slug,
      name: store.shopMap.get(slug)?.name || slug,
      province: store.shopMap.get(slug)?.province || 'ON',
      country: store.shopMap.get(slug)?.country || 'CA',
      count,
    }))
    .sort(
      (a, b) =>
        Number(b.country === preferredShopCountry) - Number(a.country === preferredShopCountry) ||
        b.count - a.count ||
        a.name.localeCompare(b.name)
    );

  const localShops = store.shops
    .filter((s) => (s.country || 'CA') === market.country)
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      city: s.city,
      province: s.province,
      country: s.country || 'CA',
      currency: s.currency || market.currency,
      platform: s.platform || 'custom',
      website: s.website || '',
      verified: Boolean(s.verified),
      partner: Boolean(s.partner),
      dealCount: store.products.filter((p) => p.offers.some((o) => o.shopSlug === s.slug)).length,
    }))
    .sort(
      (a, b) =>
        Number(b.partner) - Number(a.partner) ||
        b.dealCount - a.dealCount ||
        a.name.localeCompare(b.name)
    );

  const countryFacets = Object.entries(countryCountMap)
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);

  const regionFacets = Object.entries(regionCountMap)
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  const genderFacets = [
    { code: 'male', count: genderCountMap.male },
    { code: 'female', count: genderCountMap.female },
  ];

  const sizeFacets = STANDARD_SIZE_CODES.map((code) => ({
    code,
    count: sizeCountMap[code] || 0,
  }));

  let filtered = baseFacetPool.filter(
    (p) => matchesBrand(p) && matchesShop(p) && matchesRegion(p) && matchesGender(p) && matchesSize(p)
  );

  const preferredCountry = activeCountryTarget || (locale ? market.country : '');
  const marketRelevanceTier = (p) => {
    if (!preferredCountry || shopFilters.length) return 0;
    let best = 0;
    for (const o of p.offers) {
      const shop = store.shopMap.get(o.shopSlug);
      const cc = shop?.country || o.country || 'CA';
      if (cc === preferredCountry) return 2;
      const shipsTo = shop?.shipsTo || [cc];
      if (shipsTo.includes(preferredCountry)) best = Math.max(best, 1);
    }
    return best;
  };

  filtered = [...filtered].sort((a, b) => {
    // Keep active locale's local products prioritized first when browsing across locales
    if (preferredCountry && !shopFilters.length && sort !== 'relevance') {
      const tierDiff = marketRelevanceTier(b) - marketRelevanceTier(a);
      if (tierDiff !== 0) return tierDiff;
    }
    switch (sort) {
      case 'relevance':
        if (relevanceScores) {
          const diff = (relevanceScores.get(b.slug) || 0) - (relevanceScores.get(a.slug) || 0);
          if (diff !== 0) return diff;
        }
        if (preferredCountry && !shopFilters.length) {
          const tierDiff = marketRelevanceTier(b) - marketRelevanceTier(a);
          if (tierDiff !== 0) return tierDiff;
        }
        return b.discountPct - a.discountPct || b.shopCount - a.shopCount;
      case 'drop_dollars':
        return b.weeklyDropDollars - a.weeklyDropDollars || b.discountPct - a.discountPct;
      case 'drop_pct':
        return b.dailyDropPct - a.dailyDropPct || b.discountPct - a.discountPct;
      case 'price_asc':
        return a.bestPrice - b.bestPrice;
      case 'price_desc':
        return b.bestPrice - a.bestPrice;
      case 'shops':
        return b.shopCount - a.shopCount || b.discountPct - a.discountPct;
      case 'score':
        return store.computeDealScore(b) - store.computeDealScore(a);
      case 'discount':
      default:
        return b.discountPct - a.discountPct || b.dailyDropPct - a.dailyDropPct;
    }
  });

  const total = filtered.length;
  const onSaleTotal = filtered.filter((p) => p.discountPct > 0).length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const items = filtered
    .slice(start, start + limit)
    .map((p) => store.serializeCard(p, preferredCountry));

  return {
    status: 200,
    data: {
      items,
      total,
      onSaleTotal,
      page: safePage,
      totalPages,
      matchMode,
      vendorSearchLinks: rawQ
        ? buildVendorFallbackLinks(rawQ, { lang, country: activeCountryTarget || market.country })
        : [],
      localShops,
      facets: {
        brands: brandFacets,
        shops: shopFacets,
        countries: countryFacets,
        regions: regionFacets,
        genders: genderFacets,
        sizes: sizeFacets,
        categories:
          rawQ || activeCountryTarget
            ? store.getCategoryCounts(preCategoryScoped)
            : store.getCategoryCounts(),
      },
    },
  };
}

export function getProductDetail(slug, query = {}) {
  const product = store.getProductBySlug(slug);
  if (!product) {
    return { status: 404, data: { error: 'Product not found' } };
  }

  const locale = String(query.locale || '').toLowerCase();
  const preferredCountry = locale ? getMarket(locale).country : '';

  const offers = store.getEnrichedOffers(product);
  if (preferredCountry) {
    offers.sort(
      (a, b) =>
        Number(b.country === preferredCountry && b.inStock) -
          Number(a.country === preferredCountry && a.inStock) ||
        Number(b.inStock) - Number(a.inStock) ||
        Number(b.country === preferredCountry) - Number(a.country === preferredCountry) ||
        a.price - b.price
    );
  }
  const category = store.categories.find((c) => c.slug === product.categorySlug);
  const subcategory = category?.subcategories.find((s) => s.slug === product.subCategorySlug);

  const span = Math.max(1, product.allTimeHigh - product.allTimeLow);
  const positionPct = Math.round(((product.bestPrice - product.allTimeLow) / span) * 100);
  let verdict = 'average';
  if (product.bestPrice <= product.allTimeLow * 1.01) {
    verdict = 'record';
  } else if (positionPct <= 35) {
    verdict = 'good';
  } else if (positionPct >= 75) {
    verdict = 'high';
  }

  const priceHistory = store.getPriceHistory(product);
  const historySeries = offers.map((offer) => ({
    shopSlug: offer.shopSlug,
    shopName: offer.shopName,
    currentPrice: offer.price,
    inStock: offer.inStock,
    points: priceHistory[offer.shopSlug] || [],
  }));

  const isLocalProduct = (p) =>
    preferredCountry
      ? p.offers.some((o) => (store.shopMap.get(o.shopSlug)?.country || o.country || 'CA') === preferredCountry)
      : false;

  const related = store.products
    .filter(
      (p) =>
        p.slug !== product.slug &&
        (p.subCategorySlug === product.subCategorySlug ||
          p.categorySlug === product.categorySlug ||
          p.brandSlug === product.brandSlug)
    )
    .sort(
      (a, b) =>
        Number(isLocalProduct(b)) - Number(isLocalProduct(a)) ||
        Number(b.subCategorySlug === product.subCategorySlug) -
          Number(a.subCategorySlug === product.subCategorySlug) ||
        b.discountPct - a.discountPct
    )
    .slice(0, 4)
    .map((p) => store.serializeCard(p, preferredCountry));

  const existingAlerts = store
    .getAlertsDetailed()
    .filter((a) => a.productSlug === product.slug);

  return {
    status: 200,
    data: {
      ...product,
      priceHistory,
      dealScore: store.computeDealScore(product),
      sparkline: store.getSparkline(product),
      category: category ? { slug: category.slug, name: category.name } : null,
      subcategory: subcategory ? { slug: subcategory.slug, name: subcategory.name } : null,
      offers,
      historySeries,
      barometer: {
        verdict,
        positionPct: Math.max(0, Math.min(100, positionPct)),
        allTimeLow: product.allTimeLow,
        allTimeHigh: product.allTimeHigh,
        currentPrice: product.bestPrice,
        savingsDollars: Math.round((product.regularPrice - product.bestPrice) * 100) / 100,
      },
      existingAlerts,
      related,
    },
  };
}
