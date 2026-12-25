/**
 * Live Shopify multi-shop catalog ingester for clothing, streetwear, outerwear & footwear shops.
 * Crawls public Shopify /products.json and targeted /search/suggest.json feeds,
 * filters to apparel & footwear, classifies into our multilingual taxonomy, and preserves
 * variant sizes, colorways, GTIN/UPC barcodes, and direct product deep links.
 */

import {
  foldText,
  isClothingProduct,
  resolveColorSwatch,
} from './catalogClassifier.js';

const PRIORITY_SEARCH_TERMS = [
  'jacket',
  'coat',
  'parka',
  'vest',
  'blazer',
  'hoodie',
  'sweatshirt',
  'sweater',
  'cardigan',
  'overshirt',
  'shirt',
  't-shirt',
  'jeans',
  'denim',
  'chino',
  'trousers',
  'shorts',
  'dress',
  'sneakers',
  'boots',
  'loafers',
  'fleece',
  'joggers',
  'tote bag',
  'beanie',
];

const PRIORITY_SEARCH_TERMS_BY_COUNTRY = {
  PT: [
    'casaco',
    'camisola',
    'camisa',
    'calcas',
    'vestido',
    'sapatilhas',
    'botas',
    'chinelos',
    'mala',
    'fatos de banho',
    'hoodie',
    'sneakers',
  ],
  IT: [
    'giacca',
    'cappotto',
    'maglione',
    'felpa',
    'camicia',
    'pantaloni',
    'jeans',
    'scarpe',
    'sneakers',
    'stivali',
    'mocassini',
    'cappello',
    'borsa',
  ],
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function parsePrice(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function optimizeShopifyImage(url = '') {
  if (!url || typeof url !== 'string') return '';
  let clean = url.trim();
  if (clean.startsWith('//')) clean = `https:${clean}`;
  if (!/^https:\/\//i.test(clean)) return '';
  if (clean.includes('cdn.shopify.com') && !clean.includes('width=')) {
    clean += (clean.includes('?') ? '&' : '?') + 'width=720';
  }
  return clean;
}

async function fetchJson(url, timeoutMs = 12_000, attempt = 0) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'en-CA,en;q=0.9,fr-CA;q=0.8',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ((res.status === 429 || res.status === 503) && attempt < 2) {
      const retryAfter = Number(res.headers.get('retry-after')) || (attempt + 1) * 1.2;
      await new Promise((r) => setTimeout(r, Math.min(2500, retryAfter * 1000)));
      return fetchJson(url, timeoutMs, attempt + 1);
    }
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const data = await res.json();
    if (data && typeof data === 'object' && res.url) {
      try {
        Object.defineProperty(data, '__origin', {
          value: new URL(res.url).origin,
          enumerable: false,
        });
      } catch {}
    }
    return data;
  } catch {
    return null;
  }
}

function extractVariantsMeta(raw) {
  const variants = Array.isArray(raw?.variants) ? raw.variants : [];
  const options = Array.isArray(raw?.options) ? raw.options : [];

  let colorOptionIdx = -1;
  let sizeOptionIdx = -1;
  options.forEach((opt, i) => {
    const name = foldText(opt?.name || '');
    if (colorOptionIdx === -1 && /\b(color|colour|couleur|colore|cor)\b/.test(name)) colorOptionIdx = i;
    if (sizeOptionIdx === -1 && /\b(size|taille|grandeur|taglia|misura|tamanho|waist|inseam)\b/.test(name)) sizeOptionIdx = i;
  });

  let bestPrice = Infinity;
  let bestRegular = 0;
  let anyInStock = false;
  let primarySku = '';
  let primaryGtin = '';
  const sizeMap = new Map();
  const colorMap = new Map();

  for (const v of variants) {
    const price = parsePrice(v?.price);
    if (!price || price < 8 || price > 12000) continue;
    const rawCompare = parsePrice(v?.compare_at_price);
    const regular =
      rawCompare && rawCompare > price && (rawCompare - price) / rawCompare <= 0.85
        ? rawCompare
        : price;
    const available = v?.available !== false;
    if (available) anyInStock = true;
    if (!primarySku && v?.sku) primarySku = String(v.sku).trim();
    if (!primaryGtin && v?.barcode) {
      const digits = String(v.barcode).replace(/\D/g, '');
      if (digits.length >= 11 && digits.length <= 14) primaryGtin = digits;
    }

    if (available && price < bestPrice) {
      bestPrice = price;
      bestRegular = regular;
    } else if (!Number.isFinite(bestPrice) || (bestPrice === Infinity && price < bestPrice)) {
      bestPrice = price;
      bestRegular = regular;
    }

    const optVals = [v?.option1, v?.option2, v?.option3];
    if (sizeOptionIdx >= 0 && optVals[sizeOptionIdx]) {
      const lbl = String(optVals[sizeOptionIdx]).trim();
      if (lbl && lbl.toLowerCase() !== 'default title' && lbl.length <= 20) {
        const prev = sizeMap.get(lbl);
        if (!prev || (!prev.inStock && available) || (available && price < prev.price)) {
          sizeMap.set(lbl, { label: lbl, inStock: available, price });
        }
      }
    }
    if (colorOptionIdx >= 0 && optVals[colorOptionIdx]) {
      const cname = String(optVals[colorOptionIdx]).trim();
      if (cname && cname.toLowerCase() !== 'default title' && cname.length <= 32) {
        const prev = colorMap.get(cname);
        if (!prev || (!prev.inStock && available)) {
          colorMap.set(cname, {
            name: cname,
            swatch: resolveColorSwatch(cname),
            inStock: available,
          });
        }
      }
    }
  }

  if (!Number.isFinite(bestPrice) || bestPrice === Infinity) {
    return null;
  }

  const discountPct =
    bestRegular > bestPrice
      ? Math.round(((bestRegular - bestPrice) / bestRegular) * 100)
      : 0;

  return {
    bestPrice,
    regularPrice: bestRegular,
    discountPct,
    inStock: anyInStock,
    sku: primarySku,
    gtin: primaryGtin,
    sizes: [...sizeMap.values()].slice(0, 10),
    colors: [...colorMap.values()].slice(0, 6),
  };
}

function normalizeSuggestItem(item, shop, baseOrigin = '') {
  const price = parsePrice(item?.price_min || item?.price);
  if (!price || price < 8 || price > 12000) return null;
  const compareRaw = parsePrice(item?.compare_at_price_max || item?.compare_at_price_min);
  const regularPrice =
    compareRaw && compareRaw > price && (compareRaw - price) / compareRaw <= 0.85
      ? compareRaw
      : price;
  const image = optimizeShopifyImage(item?.featured_image?.url || item?.image || '');
  if (!image) return null;

  const handle = String(item?.handle || '').trim();
  if (!handle) return null;
  const origin = (baseOrigin || shop.website).replace(/\/+$/, '');
  const rawItemUrl = String(item?.url || '').trim();
  const cleanUrl = rawItemUrl.startsWith('/')
    ? `${origin}${rawItemUrl.split('?')[0]}`
    : `${origin}/products/${handle}`;

  return {
    title: String(item?.title || '').trim(),
    vendor: String(item?.vendor || '').trim(),
    product_type: String(item?.type || '').trim(),
    tags: Array.isArray(item?.tags) ? item.tags : [],
    handle,
    body_html: String(item?.body || ''),
    image,
    url: cleanUrl,
    currency: shop.currency || 'CAD',
    bestPrice: price,
    regularPrice,
    discountPct:
      regularPrice > price ? Math.round(((regularPrice - price) / regularPrice) * 100) : 0,
    inStock: item?.available !== false,
    sku: '',
    gtin: '',
    sizes: [],
    colors: [],
  };
}

function normalizeCatalogItem(raw, shop, baseOrigin = '') {
  const meta = extractVariantsMeta(raw);
  if (!meta) return null;

  const image = optimizeShopifyImage(raw?.images?.[0]?.src || '');
  if (!image) return null;

  const handle = String(raw?.handle || '').trim();
  if (!handle) return null;
  const origin = (baseOrigin || shop.website).replace(/\/+$/, '');

  return {
    title: String(raw?.title || '').trim(),
    vendor: String(raw?.vendor || '').trim(),
    product_type: String(raw?.product_type || '').trim(),
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    handle,
    body_html: String(raw?.body_html || ''),
    image,
    url: `${origin}/products/${handle}`,
    currency: shop.currency || 'CAD',
    ...meta,
  };
}

export async function crawlShopifyShop(shop, { pagesPerShop = 2, priorityTerms = null, budgetMs = 30_000 } = {}) {
  let base = shop.website.replace(/\/+$/, '');
  const byHandle = new Map();
  const deadline = Date.now() + budgetMs;
  const extraLocalTerms = PRIORITY_SEARCH_TERMS_BY_COUNTRY[String(shop.country || '').toUpperCase()] || [];
  const effectiveTerms =
    priorityTerms ||
    (extraLocalTerms.length
      ? [...extraLocalTerms, ...PRIORITY_SEARCH_TERMS.slice(0, 10)]
      : PRIORITY_SEARCH_TERMS.slice(0, 14));

  // 1. Paginated /products.json sweep (clean & polite to respect Shopify edge rate limits)
  for (let page = 1; page <= pagesPerShop; page += 1) {
    if (page > 1 && Date.now() > deadline - 8000) break;
    const data = await fetchJson(`${base}/products.json?limit=250&page=${page}`, 11_000);
    if (data?.__origin) base = data.__origin.replace(/\/+$/, '');
    const list = Array.isArray(data?.products) ? data.products : [];
    if (!list.length) break;
    for (const raw of list) {
      if (!isClothingProduct(raw, shop.slug)) continue;
      const norm = normalizeCatalogItem(raw, shop, base);
      if (norm && !byHandle.has(norm.handle)) {
        byHandle.set(norm.handle, norm);
      }
    }
    if (list.length < 250) break;
  }

  // 2. Targeted priority keyword sweeps ONLY if /products.json returned fewer than 40 items
  const discoveredHandles = new Map();
  if (byHandle.size < 40) {
    const batchSize = 3;
    for (let i = 0; i < Math.min(effectiveTerms.length, 6); i += batchSize) {
      if (Date.now() > deadline - 5000) break;
      const batch = effectiveTerms.slice(i, i + batchSize);
      const responses = await Promise.all(
        batch.map((term) =>
          fetchJson(
            `${base}/search/suggest.json?q=${encodeURIComponent(term)}&resources[type]=product&resources[limit]=8`,
            7_500
          )
        )
      );
      for (const res of responses) {
        const origin = res?.__origin || base;
        const prods = res?.resources?.results?.products || [];
        for (const item of prods) {
          const handle = String(item?.handle || '').trim();
          if (!handle || byHandle.has(handle) || discoveredHandles.has(handle)) continue;
          const probeRaw = {
            title: item?.title,
            vendor: item?.vendor,
            product_type: item?.type,
            tags: item?.tags,
          };
          if (!isClothingProduct(probeRaw, shop.slug)) continue;
          const norm = normalizeSuggestItem(item, shop, origin);
          if (norm) discoveredHandles.set(handle, norm);
        }
      }
    }
  }

  // 3. Enrich top priority handles with /products/<handle>.json for full size/color variants
  const handlesToEnrich = [...discoveredHandles.keys()].slice(0, 18);
  const enrichBatch = 6;
  for (let i = 0; i < handlesToEnrich.length; i += enrichBatch) {
    if (Date.now() > deadline) break;
    const slice = handlesToEnrich.slice(i, i + enrichBatch);
    const details = await Promise.all(
      slice.map((h) => fetchJson(`${base}/products/${encodeURIComponent(h)}.json`, 6_000))
    );
    slice.forEach((h, idx) => {
      const detail = details[idx]?.product;
      if (detail && isClothingProduct(detail, shop.slug)) {
        const enriched = normalizeCatalogItem(detail, shop, details[idx]?.__origin || base);
        if (enriched) {
          byHandle.set(h, enriched);
          return;
        }
      }
      const fallback = discoveredHandles.get(h);
      if (fallback) byHandle.set(h, fallback);
    });
  }
  for (const [h, fallback] of discoveredHandles.entries()) {
    if (!byHandle.has(h)) byHandle.set(h, fallback);
  }

  return [...byHandle.values()];
}
