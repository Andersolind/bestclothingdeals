/**
 * Automated clothing & footwear boutique discovery (OpenStreetMap Overpass API)
 * and e-commerce platform fingerprinting (Shopify, WooCommerce, Lightspeed,
 * Magento, BigCommerce, JSON-LD) for multi-country expansion.
 */

import { slugify } from './catalogClassifier.js';

const USER_AGENT = 'BestClothingDeals/1.0 (+https://bestclothingdeals.com)';

const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const COUNTRY_CURRENCY = {
  CA: 'CAD',
  US: 'USD',
  GB: 'GBP',
  UK: 'GBP',
  AU: 'AUD',
  PT: 'EUR',
  IT: 'EUR',
  FR: 'EUR',
  DE: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  ES: 'EUR',
};

export function normalizeDomain(rawUrl = '') {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeBaseUrl(rawUrl = '') {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

async function fetchQuick(url, { accept = '*/*', timeoutMs = 8000 } = {}) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res;
  } catch {
    return null;
  }
}

export async function detectShopPlatform(rawUrl) {
  const base = normalizeBaseUrl(rawUrl);
  if (!base) {
    return {
      reachable: false,
      platform: 'unknown',
      ingestable: false,
      searchUrl: '',
      feedUrl: '',
      sampleProduct: null,
    };
  }

  const [shopifyRes, wooRes] = await Promise.all([
    fetchQuick(`${base}/products.json?limit=2`, {
      accept: 'application/json',
      timeoutMs: 7000,
    }),
    fetchQuick(`${base}/wp-json/wc/store/v1/products?per_page=2`, {
      accept: 'application/json',
      timeoutMs: 7000,
    }),
  ]);

  if (shopifyRes && shopifyRes.ok && (shopifyRes.headers.get('content-type') || '').includes('json')) {
    try {
      const data = await shopifyRes.json();
      if (Array.isArray(data?.products) && data.products.length > 0) {
        const finalOrigin = new URL(shopifyRes.url).origin;
        const first = data.products[0];
        return {
          reachable: true,
          platform: 'shopify',
          ingestable: true,
          finalUrl: finalOrigin,
          feedUrl: `${finalOrigin}/products.json`,
          searchUrl: `${finalOrigin}/search?q={query}`,
          sampleProduct: first?.title || null,
        };
      }
    } catch {}
  }

  if (wooRes && wooRes.ok && (wooRes.headers.get('content-type') || '').includes('json')) {
    try {
      const data = await wooRes.json();
      if (Array.isArray(data) && data.length > 0 && data[0]?.name) {
        const finalOrigin = new URL(wooRes.url).origin;
        return {
          reachable: true,
          platform: 'woocommerce',
          ingestable: true,
          finalUrl: finalOrigin,
          feedUrl: `${finalOrigin}/wp-json/wc/store/v1/products`,
          searchUrl: `${finalOrigin}/?s={query}&post_type=product`,
          sampleProduct: data[0].name,
        };
      }
    } catch {}
  }

  const homeRes = await fetchQuick(base, {
    accept: 'text/html,application/xhtml+xml',
    timeoutMs: 9000,
  });
  if (!homeRes || !homeRes.ok) {
    return {
      reachable: false,
      platform: 'unknown',
      ingestable: false,
      status: homeRes?.status || 0,
      searchUrl: '',
      feedUrl: '',
      sampleProduct: null,
    };
  }

  const finalOrigin = new URL(homeRes.url).origin;
  const html = (await homeRes.text().catch(() => '')).slice(0, 120_000);

  if (/cdn\.shopify\.com|Shopify\.theme/i.test(html)) {
    return {
      reachable: true,
      platform: 'shopify-protected',
      ingestable: false,
      finalUrl: finalOrigin,
      feedUrl: '',
      searchUrl: `${finalOrigin}/search?q={query}`,
      sampleProduct: null,
    };
  }

  if (/cdn\.shoplightspeed\.com|lightspeedhq|seoshop/i.test(html)) {
    return {
      reachable: true,
      platform: 'lightspeed',
      ingestable: false,
      finalUrl: finalOrigin,
      feedUrl: `${finalOrigin}/sitemap.xml`,
      searchUrl: `${finalOrigin}/search/{queryPlus}/`,
      sampleProduct: null,
    };
  }

  if (/catalogsearch\/result|Magento_|mage\/cookies/i.test(html)) {
    return {
      reachable: true,
      platform: 'magento',
      ingestable: false,
      finalUrl: finalOrigin,
      feedUrl: `${finalOrigin}/sitemap.xml`,
      searchUrl: `${finalOrigin}/catalogsearch/result/?q={query}`,
      sampleProduct: null,
    };
  }

  if (/cdn11\.bigcommerce\.com|bigcommerce/i.test(html)) {
    return {
      reachable: true,
      platform: 'bigcommerce',
      ingestable: false,
      finalUrl: finalOrigin,
      feedUrl: `${finalOrigin}/xmlsitemap.php`,
      searchUrl: `${finalOrigin}/search.php?search_query={query}`,
      sampleProduct: null,
    };
  }

  if (/woocommerce|wp-content\/plugins\/woocommerce/i.test(html)) {
    return {
      reachable: true,
      platform: 'woocommerce-html',
      ingestable: false,
      finalUrl: finalOrigin,
      feedUrl: `${finalOrigin}/sitemap_index.xml`,
      searchUrl: `${finalOrigin}/?s={query}&post_type=product`,
      sampleProduct: null,
    };
  }

  const hasJsonLd = /application\/ld\+json/i.test(html);
  return {
    reachable: true,
    platform: hasJsonLd ? 'jsonld' : 'custom',
    ingestable: false,
    finalUrl: finalOrigin,
    feedUrl: '',
    searchUrl: `${finalOrigin}/search?q={query}`,
    sampleProduct: null,
  };
}

const REGIONAL_BBOXES = {
  'CA-ON': [43.55, -79.65, 43.85, -79.15],
  'CA-QC': [45.45, -73.70, 45.60, -73.50],
  'CA-BC': [49.20, -123.22, 49.31, -123.02],
  'CA-AB': [50.95, -114.20, 51.15, -113.95],
  'CA-NS': [44.60, -63.65, 44.70, -63.53],
  'US-NY': [40.68, -74.03, 40.79, -73.93],
  'US-CA': [34.00, -118.45, 34.12, -118.22],
  'US-IL': [41.85, -87.72, 41.95, -87.60],
  'US-MA': [42.32, -71.12, 42.38, -71.03],
  'US-WA': [47.58, -122.38, 47.66, -122.29],
  'US-OR': [45.49, -122.71, 45.56, -122.62],
  'US-CO': [39.71, -105.03, 39.78, -104.95],
  'GB-LDN': [51.48, -0.20, 51.55, -0.05],
  'PT-LIS': [38.70, -9.18, 38.76, -9.11],
  'PT-PRT': [41.13, -8.64, 41.17, -8.59],
  'IT-LOM': [45.44, 9.15, 45.50, 9.22],
  'IT-LAZ': [41.88, 12.45, 41.93, 12.51],
  'IT-TOS': [43.75, 11.23, 43.79, 11.28],
  PT: [38.70, -9.18, 38.76, -9.11],
  IT: [45.44, 9.15, 45.50, 9.22],
  GB: [51.48, -0.20, 51.55, -0.05],
  CA: [43.62, -79.45, 43.70, -79.35],
  US: [40.70, -74.02, 40.77, -73.96],
};

async function resolveBoundingBox({ country = 'CA', region = '', city = '' }) {
  const safeCountry = String(country || 'CA').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  const safeRegion = String(region || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const isoKey = safeRegion
    ? safeRegion.includes('-')
      ? safeRegion
      : `${safeCountry}-${safeRegion}`
    : safeCountry;

  if (!city && REGIONAL_BBOXES[isoKey]) {
    return REGIONAL_BBOXES[isoKey];
  }

  const q = [city, region, safeCountry].filter(Boolean).join(', ');
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (res.ok) {
      const rows = await res.json();
      const bb = rows?.[0]?.boundingbox;
      if (Array.isArray(bb) && bb.length === 4) {
        return [Number(bb[0]), Number(bb[2]), Number(bb[1]), Number(bb[3])];
      }
    }
  } catch {}
  return REGIONAL_BBOXES[isoKey] || REGIONAL_BBOXES[safeCountry] || REGIONAL_BBOXES['CA-ON'];
}

function buildOverpassQuery({ bbox, limit = 40 }) {
  const [south, west, north, east] = bbox;
  const maxOut = Math.min(200, Math.max(15, Number(limit) * 3));
  return `[out:json][timeout:20];
(
  node["shop"~"^(clothes|fashion|shoes|boutique)$"]["website"](${south},${west},${north},${east});
  way["shop"~"^(clothes|fashion|shoes|boutique)$"]["website"](${south},${west},${north},${east});
  node["shop"~"^(clothes|fashion|shoes|boutique)$"]["contact:website"](${south},${west},${north},${east});
  way["shop"~"^(clothes|fashion|shoes|boutique)$"]["contact:website"](${south},${west},${north},${east});
);
out center ${maxOut};`;
}

export async function queryOsmClothingShops({ country = 'CA', region = '', city = '', limit = 30 } = {}) {
  const bbox = await resolveBoundingBox({ country, region, city });
  const query = buildOverpassQuery({ bbox, limit });
  const body = `data=${encodeURIComponent(query)}`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': USER_AGENT,
        },
        body,
        signal: AbortSignal.timeout(28_000),
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) continue;
      const data = await res.json();
      const elements = Array.isArray(data?.elements) ? data.elements : [];

      const seenDomains = new Set();
      const shops = [];
      for (const el of elements) {
        const tags = el.tags || {};
        const name = String(tags.name || '').trim();
        const rawUrl = String(tags.website || tags['contact:website'] || '').trim();
        const baseUrl = normalizeBaseUrl(rawUrl);
        const domain = normalizeDomain(baseUrl);
        if (!name || !baseUrl || !domain || seenDomains.has(domain)) continue;
        if (/(facebook|instagram|twitter|tiktok|yelp|google|linkedin)\.com$/i.test(domain)) continue;

        seenDomains.add(domain);
        const cc = String(country || 'CA').toUpperCase();
        shops.push({
          slug: slugify(name),
          name,
          website: baseUrl,
          domain,
          city: String(tags['addr:city'] || city || '').trim(),
          province: String(tags['addr:province'] || tags['addr:state'] || region || '').trim().toUpperCase(),
          country: cc,
          currency: COUNTRY_CURRENCY[cc] || 'CAD',
          lat: el.lat ?? el.center?.lat ?? null,
          lng: el.lon ?? el.center?.lon ?? null,
          source: 'openstreetmap',
        });
        if (shops.length >= limit) break;
      }
      return shops;
    } catch {}
  }
  return [];
}

export async function discoverShops({
  country = 'CA',
  region = '',
  city = '',
  limit = 25,
  candidates = [],
  existingShops = [],
  probePlatforms = true,
  onProgress = null,
} = {}) {
  const existingDomains = new Set(existingShops.map((s) => normalizeDomain(s.website)).filter(Boolean));
  const pool = [];
  const seenDomains = new Set(existingDomains);

  for (const c of candidates) {
    const baseUrl = normalizeBaseUrl(c.website || c.url || '');
    const domain = normalizeDomain(baseUrl);
    if (!baseUrl || !domain || seenDomains.has(domain)) continue;
    seenDomains.add(domain);
    const cc = String(c.country || country || 'CA').toUpperCase();
    pool.push({
      slug: c.slug || slugify(c.name || domain.split('.')[0]),
      name: c.name || domain,
      website: baseUrl,
      domain,
      city: c.city || '',
      province: String(c.province || c.region || region || '').toUpperCase(),
      country: cc,
      currency: c.currency || COUNTRY_CURRENCY[cc] || 'CAD',
      lat: c.lat ?? null,
      lng: c.lng ?? null,
      source: 'candidate',
    });
  }

  if (pool.length < limit) {
    const osmHits = await queryOsmClothingShops({ country, region, city, limit: limit * 2 });
    for (const s of osmHits) {
      if (seenDomains.has(s.domain)) continue;
      seenDomains.add(s.domain);
      pool.push(s);
      if (pool.length >= limit) break;
    }
  }

  if (!probePlatforms) {
    return { discoveredAt: new Date().toISOString(), count: pool.length, shops: pool };
  }

  const enriched = [];
  const concurrency = 5;
  for (let i = 0; i < pool.length; i += concurrency) {
    const batch = pool.slice(i, i + concurrency);
    const probed = await Promise.all(
      batch.map(async (shop) => {
        const probe = await detectShopPlatform(shop.website);
        const rec = {
          ...shop,
          website: probe.finalUrl || shop.website,
          reachable: probe.reachable,
          platform: probe.platform,
          ingestable: probe.ingestable,
          feedUrl: probe.feedUrl,
          searchUrl: probe.searchUrl,
          sampleProduct: probe.sampleProduct,
          shipsTo: [shop.country],
        };
        if (onProgress) onProgress(rec);
        return rec;
      })
    );
    enriched.push(...probed);
  }

  enriched.sort(
    (a, b) =>
      Number(b.ingestable) - Number(a.ingestable) ||
      Number(b.reachable) - Number(a.reachable) ||
      a.name.localeCompare(b.name)
  );

  const byPlatform = {};
  for (const s of enriched) {
    byPlatform[s.platform] = (byPlatform[s.platform] || 0) + 1;
  }

  return {
    discoveredAt: new Date().toISOString(),
    query: { country: String(country).toUpperCase(), region, city, limit },
    count: enriched.length,
    ingestableCount: enriched.filter((s) => s.ingestable).length,
    byPlatform,
    shops: enriched,
  };
}
