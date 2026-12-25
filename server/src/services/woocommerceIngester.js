/**
 * WooCommerce Store API (/wp-json/wc/store/v1/products) clothing catalog ingester.
 * Works with WooCommerce apparel & knitwear boutiques worldwide (e.g. Red Canoe CA,
 * NaturaPura PT, Daniele Fiesoli IT, and shops discovered via npm run discover:shops).
 */

import { isClothingProduct, resolveColorSwatch } from './catalogClassifier.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WOO_SEARCH_TERMS = [
  'jacket',
  'coat',
  'sweater',
  'cardigan',
  'hoodie',
  'shirt',
  'pants',
  'jeans',
  'cap',
  'scarf',
  'bag',
];

const WOO_LOCAL_TERMS = {
  PT: ['casaco', 'camisola', 'camisa', 'calcas', 'vestido', 'gorro', 'meias'],
  IT: ['maglione', 'cardigan', 'giacca', 'cappello', 'cashmere', 'polo', 'camicia', 'sciarpa'],
};

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#8217;|&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJson(url, timeoutMs = 12_000, attempt = 0) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'en-CA,en;q=0.9,pt;q=0.8,it;q=0.8',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if ((res.status === 429 || res.status === 503) && attempt < 1) {
      await new Promise((r) => setTimeout(r, 1500));
      return fetchJson(url, timeoutMs, attempt + 1);
    }
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function normalizeWooProduct(raw, shop) {
  const title = stripHtml(raw?.name || '');
  if (!title) return null;

  const prices = raw?.prices || {};
  const minorUnit = Number.isFinite(Number(prices.currency_minor_unit))
    ? Number(prices.currency_minor_unit)
    : 2;
  const divisor = Math.pow(10, minorUnit);

  const rawSale = Number(prices.sale_price || prices.price || 0) / divisor;
  const rawPrice = Number(prices.price || 0) / divisor;
  const rawRegular = Number(prices.regular_price || rawPrice || 0) / divisor;

  const price = Math.round((rawSale > 0 ? rawSale : rawPrice) * 100) / 100;
  if (!Number.isFinite(price) || price < 8 || price > 12000) return null;

  const regularPrice =
    rawRegular > price && (rawRegular - price) / rawRegular <= 0.85
      ? Math.round(rawRegular * 100) / 100
      : price;

  const image = String(raw?.images?.[0]?.src || '').trim();
  if (!/^https:\/\//i.test(image)) return null;

  const permalink = String(raw?.permalink || '').trim();
  if (!/^https:\/\//i.test(permalink)) return null;

  const brandName = raw?.brands?.[0]?.name || shop.name || title.split(/\s+/)[0] || '';
  const catNames = (raw?.categories || []).map((c) => c?.name || '').join(' ');
  const tagNames = (raw?.tags || []).map((t) => t?.name || '');

  const probeObj = {
    title,
    vendor: brandName,
    product_type: catNames,
    tags: tagNames,
  };
  if (!isClothingProduct(probeObj, shop.slug)) return null;

  const sizes = [];
  const colors = [];
  for (const attr of raw?.attributes || []) {
    const aname = String(attr?.name || '').toLowerCase();
    const terms = Array.isArray(attr?.terms) ? attr.terms : [];
    if (/size|taille|taglia|misura|tamanho/.test(aname)) {
      for (const t of terms.slice(0, 8)) {
        if (t?.name) sizes.push({ label: String(t.name).trim(), inStock: raw?.is_in_stock !== false, price });
      }
    } else if (/colou?r|couleur|colore|\bcor\b/.test(aname) && !aname.includes('group')) {
      for (const t of terms.slice(0, 6)) {
        if (t?.name) {
          colors.push({
            name: String(t.name).trim(),
            swatch: resolveColorSwatch(t.name),
            inStock: raw?.is_in_stock !== false,
          });
        }
      }
    }
  }

  return {
    title,
    vendor: brandName,
    product_type: catNames,
    tags: tagNames,
    handle: String(raw?.slug || raw?.id || ''),
    body_html: raw?.short_description || raw?.description || '',
    image,
    url: permalink,
    currency: String(prices.currency_code || shop.currency || 'EUR').toUpperCase(),
    bestPrice: price,
    regularPrice,
    discountPct:
      regularPrice > price ? Math.round(((regularPrice - price) / regularPrice) * 100) : 0,
    inStock: raw?.is_in_stock !== false,
    sku: String(raw?.sku || '').trim(),
    gtin: '',
    sizes,
    colors,
  };
}

export async function crawlWooCommerceShop(
  shop,
  { pagesPerShop = 2, searchTerms = null, budgetMs = 24_000 } = {}
) {
  const base = shop.website.replace(/\/+$/, '');
  const byUrl = new Map();
  const deadline = Date.now() + budgetMs;
  const localTerms = WOO_LOCAL_TERMS[String(shop.country || '').toUpperCase()] || [];
  const effectiveTerms =
    searchTerms ||
    (localTerms.length ? [...localTerms, ...WOO_SEARCH_TERMS.slice(0, 5)] : WOO_SEARCH_TERMS);

  for (const qs of ['on_sale=true&per_page=40', 'per_page=40']) {
    for (let page = 1; page <= pagesPerShop; page += 1) {
      if (byUrl.size > 0 && Date.now() > deadline - 6000) break;
      const list = await fetchJson(`${base}/wp-json/wc/store/v1/products?${qs}&page=${page}`, 12_000);
      if (!Array.isArray(list) || !list.length) break;
      for (const raw of list) {
        const norm = normalizeWooProduct(raw, shop);
        if (norm && !byUrl.has(norm.url)) byUrl.set(norm.url, norm);
      }
      if (list.length < 40) break;
    }
  }

  const batchSize = 4;
  for (let i = 0; i < effectiveTerms.length; i += batchSize) {
    if (Date.now() > deadline) break;
    const batch = effectiveTerms.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((term) =>
        fetchJson(
          `${base}/wp-json/wc/store/v1/products?search=${encodeURIComponent(term)}&per_page=12`,
          10_000
        )
      )
    );
    for (const list of results) {
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const norm = normalizeWooProduct(raw, shop);
        if (norm && !byUrl.has(norm.url)) byUrl.set(norm.url, norm);
      }
    }
  }

  return [...byUrl.values()];
}
