import { store } from '../db/store.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10_000;
const HTML_SAMPLE_BYTES = 180_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const MAX_REDIRECTS = 5;

const validationCache = new Map();

function getCached(key) {
  const entry = validationCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    validationCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  if (validationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = validationCache.keys().next().value;
    if (oldestKey) validationCache.delete(oldestKey);
  }
  validationCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export function clearValidationCache() {
  validationCache.clear();
}

export function normalizePublicUrl(raw) {
  let trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Website URL is required' };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    } else {
      return { ok: false, error: 'URL must start with https:// or http://' };
    }
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid website URL format' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL must not include credentials' };
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!isPublicHostname(host)) {
    return { ok: false, error: 'URL must point to a public website domain' };
  }
  return { ok: true, url: parsed.toString(), host, origin: parsed.origin };
}

export function isPublicHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || !host.includes('.')) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return false;
  }
  // Reject raw IPv4 or IPv6 literals to prevent private-network SSRF
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return false;
  }
  const labels = host.split('.');
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,24}$/.test(tld)) return false;
  return labels.every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l));
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function extractPageSignals(html) {
  const sample = String(html || '').slice(0, 180000);
  const titleMatch = sample.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeHtmlEntities(titleMatch?.[1] || '')
    .replace(/\s+/g, ' ')
    .trim();
  const h1Match = sample.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const h1 = decodeHtmlEntities((h1Match?.[1] || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  const visible = decodeHtmlEntities(
    sample
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
  return { title, h1, visible: visible.slice(0, 40000) };
}

function isBotShieldResponse(status, headers, title, visible) {
  if (status !== 403 && status !== 429 && status !== 503) return false;
  const cfRay = headers?.get?.('cf-ray');
  const server = String(headers?.get?.('server') || '').toLowerCase();
  const combined = `${title} ${visible.slice(0, 1500)}`.toLowerCase();
  return Boolean(
    cfRay ||
      server.includes('cloudflare') ||
      /attention required|just a moment|verifying your connection|checking your browser|enable javascript and cookies|access denied|too many requests|bot protection|perimeterx|datadome/i.test(
        combined
      )
  );
}

function detectPageProblem({ status, finalUrl, title, h1, visible, isSearchUrl }) {
  if (status === 404 || status === 410) {
    return `Vendor page returned HTTP ${status} (not found)`;
  }
  if (status >= 500) {
    return `Vendor website returned server error (HTTP ${status})`;
  }
  if (status < 200 || status >= 400) {
    return `Vendor website returned HTTP ${status}`;
  }

  let pathname = '/';
  try {
    pathname = new URL(finalUrl).pathname.toLowerCase();
  } catch {
    pathname = '/';
  }

  if (/\/404(?:\/|\.html?)?$|\/not-found\/?$|\/page-not-found\/?$/i.test(pathname)) {
    return 'Vendor redirected to a 404 Not Found page';
  }

  const headText = `${title} ${h1}`;
  if (
    /\b404\b|page not found|page introuvable|cannot be found|page does not exist|page doesn'?t exist|oops! that page can'?t be found/i.test(
      headText
    )
  ) {
    return `Vendor page reports not found ("${title || h1}")`;
  }

  if (
    /73 ans, merci|la fin de l['’]aventure|permanently closed|domain is for sale|buy this domain|this domain has expired/i.test(
      `${headText} ${visible.slice(0, 4000)}`
    )
  ) {
    return 'Vendor storefront appears closed or parked';
  }

  if (isSearchUrl) {
    if (
      /\b0\s+results?\s+found\b|\b0\s+r[ée]sultats?\b/i.test(title) ||
      /\b0\s+results?\s+found\b|\b0\s+r[ée]sultats?\b|your search returned no results|votre recherche n['’]a retourn[ée] aucun r[ée]sultat|no products? found|no results? found|did not match any products|aucun produit trouv[ée]|aucun r[ée]sultat/i.test(
        visible.slice(0, 12000)
      )
    ) {
      return 'Vendor search returned 0 matching products';
    }
  }

  return null;
}

function normalizeMatchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractExpectedTokens(product) {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'men', 'mens', 'women', 'womens', 'unisex',
    'black', 'white', 'navy', 'grey', 'gray', 'blue', 'green', 'brown', 'beige',
    'shirt', 'jacket', 'coat', 'pant', 'pants', 'hoodie', 'sweater', 'tee',
    'shoe', 'shoes', 'boot', 'boots', 'sneaker', 'sneakers', 'cotton', 'wool',
    'leather', 'denim', 'classic', 'relaxed', 'slim', 'fit', 'regular', 'heavyweight',
  ]);
  const raw = `${product.brandName || ''} ${product.name?.en || ''}`;
  const tokens = normalizeMatchText(raw)
    .replace(/[^a-z0-9+.-]+/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !stopWords.has(tok));
  return [...new Set(tokens)];
}

function checkProductRelevance(product, finalUrl, title, h1) {
  if (!product) return true;
  let pathname = '/';
  try {
    pathname = new URL(finalUrl).pathname;
  } catch {
    pathname = '/';
  }
  // If a deep link unexpectedly redirected to the root homepage, reject it
  if (pathname === '/' || /^\/(?:en|fr|en_ca|fr_ca|en-ca|fr-ca)\/?$/i.test(pathname)) {
    return false;
  }
  const haystack = normalizeMatchText(`${pathname} ${title} ${h1}`);
  const tokens = extractExpectedTokens(product);
  if (!tokens.length) return true;
  return tokens.some((tok) => haystack.includes(tok));
}

async function readHtmlPrefix(res, maxBytes = HTML_SAMPLE_BYTES) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const full = await res.text();
    return full.slice(0, maxBytes);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let total = 0;
  let html = '';
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        html += decoder.decode(value, { stream: true });
      }
    }
    html += decoder.decode();
  } finally {
    reader.cancel().catch(() => {});
  }
  return html;
}

async function safeFetchPage(targetUrl, timeoutMs = FETCH_TIMEOUT_MS) {
  let currentUrl = targetUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const check = normalizePublicUrl(currentUrl);
      if (!check.ok) {
        return { ok: false, error: check.error, finalUrl: currentUrl };
      }

      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-CA,en;q=0.9,fr-CA;q=0.8',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        res.body?.cancel?.().catch(() => {});
        if (!location) {
          return { ok: false, status: res.status, finalUrl: currentUrl, error: 'Broken redirect' };
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      const html = await readHtmlPrefix(res, HTML_SAMPLE_BYTES);
      return {
        ok: true,
        status: res.status,
        headers: res.headers,
        finalUrl: currentUrl,
        html,
      };
    }
    return { ok: false, error: 'Too many redirects', finalUrl: currentUrl };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      error: isTimeout ? 'Vendor website timed out' : `Unable to reach vendor website (${err?.message || 'network error'})`,
      finalUrl: currentUrl,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeVendorUrl(url, { product = null, isSearchUrl = false } = {}) {
  const cacheKey = `offer:${product?.slug || ''}:${isSearchUrl ? 'search' : 'direct'}:${url}`;
  const cached = getCached(cacheKey);
  if (cached) return { ...cached, cached: true };

  const checkedAt = new Date().toISOString();
  const fetched = await safeFetchPage(url);
  if (!fetched.ok) {
    const out = {
      valid: false,
      status: 'unreachable',
      httpStatus: fetched.status || 0,
      url,
      finalUrl: fetched.finalUrl || url,
      reason: fetched.error,
      checkedAt,
    };
    return out;
  }

  const { title, h1, visible } = extractPageSignals(fetched.html);

  if (isBotShieldResponse(fetched.status, fetched.headers, title, visible)) {
    const out = {
      valid: true,
      status: 'bot_protected',
      httpStatus: fetched.status,
      url,
      finalUrl: fetched.finalUrl,
      pageTitle: title,
      botProtected: true,
      checkedAt,
    };
    setCached(cacheKey, out);
    return out;
  }

  const problem = detectPageProblem({
    status: fetched.status,
    finalUrl: fetched.finalUrl,
    title,
    h1,
    visible,
    isSearchUrl,
  });

  if (problem) {
    const out = {
      valid: false,
      status: 'invalid',
      httpStatus: fetched.status,
      url,
      finalUrl: fetched.finalUrl,
      pageTitle: title,
      reason: problem,
      checkedAt,
    };
    setCached(cacheKey, out);
    return out;
  }

  if (!isSearchUrl && product && !checkProductRelevance(product, fetched.finalUrl, title, h1)) {
    const out = {
      valid: false,
      status: 'mismatch',
      httpStatus: fetched.status,
      url,
      finalUrl: fetched.finalUrl,
      pageTitle: title,
      reason: 'Vendor URL redirected away from the expected product page',
      checkedAt,
    };
    setCached(cacheKey, out);
    return out;
  }

  const out = {
    valid: true,
    status: 'verified',
    httpStatus: fetched.status,
    url: fetched.finalUrl,
    finalUrl: fetched.finalUrl,
    pageTitle: title,
    checkedAt,
  };
  setCached(cacheKey, out);
  return out;
}

export async function validateVendorOfferLink({ productSlug, shopSlug, lang = 'en' }) {
  const product = store.getProductBySlug(productSlug);
  if (!product) {
    return { status: 404, data: { valid: false, error: 'Product not found' } };
  }

  const offers = store.getEnrichedOffers(product);
  const offer = offers.find((o) => o.shopSlug === shopSlug);
  if (!offer) {
    return { status: 404, data: { valid: false, error: 'Vendor offer not found for this product' } };
  }

  const primaryUrl =
    lang === 'fr' && offer.productUrlFr ? offer.productUrlFr : offer.productUrl;
  const fallbackSearchUrl =
    lang === 'fr' && offer.fallbackUrlFr ? offer.fallbackUrlFr : offer.fallbackUrl;

  if (!primaryUrl || !/^https?:\/\//i.test(primaryUrl)) {
    return {
      status: 200,
      data: {
        valid: true,
        internal: true,
        status: 'internal',
        shopSlug: offer.shopSlug,
        shopName: offer.shopName,
        url: '',
        checkedAt: new Date().toISOString(),
      },
    };
  }

  const isPrimarySearch = /\/search|catalogsearch|sitesearch\.cfm/i.test(primaryUrl);
  const primaryResult = await probeVendorUrl(primaryUrl, {
    product,
    isSearchUrl: isPrimarySearch,
  });

  if (primaryResult.valid) {
    return {
      status: 200,
      data: {
        ...primaryResult,
        shopSlug: offer.shopSlug,
        shopName: offer.shopName,
        productSlug: product.slug,
        fallbackUsed: false,
      },
    };
  }

  // Automatic verified fallback to the shop's search URL if the direct product page moved/404'd
  if (fallbackSearchUrl && fallbackSearchUrl !== primaryUrl && /^https?:\/\//i.test(fallbackSearchUrl)) {
    const fallbackResult = await probeVendorUrl(fallbackSearchUrl, {
      product,
      isSearchUrl: true,
    });
    if (fallbackResult.valid) {
      return {
        status: 200,
        data: {
          ...fallbackResult,
          status: 'fallback',
          shopSlug: offer.shopSlug,
          shopName: offer.shopName,
          productSlug: product.slug,
          originalUrl: primaryUrl,
          fallbackUsed: true,
          originalReason: primaryResult.reason,
        },
      };
    }
  }

  return {
    status: 200,
    data: {
      ...primaryResult,
      shopSlug: offer.shopSlug,
      shopName: offer.shopName,
      productSlug: product.slug,
      fallbackUsed: false,
    },
  };
}

export async function validateVendorWebsiteSubmission(rawUrl, existingShops = []) {
  const normalized = normalizePublicUrl(rawUrl);
  if (!normalized.ok) {
    return { valid: false, error: normalized.error };
  }

  const cleanHost = normalized.host.replace(/^www\./, '');
  const duplicate = existingShops.find((s) => {
    if (!s.website) return false;
    try {
      const h = new URL(s.website).hostname.toLowerCase().replace(/^www\./, '');
      return h === cleanHost;
    } catch {
      return false;
    }
  });
  if (duplicate) {
    return {
      valid: false,
      duplicate: true,
      error: `${duplicate.name} (${duplicate.website}) is already tracked in Best Clothing Deals.`,
    };
  }

  const fetched = await safeFetchPage(normalized.url);
  if (!fetched.ok) {
    return {
      valid: false,
      error: `Could not reach ${normalized.host}: ${fetched.error}`,
    };
  }

  const { title, h1, visible } = extractPageSignals(fetched.html);

  if (isBotShieldResponse(fetched.status, fetched.headers, title, visible)) {
    return {
      valid: true,
      normalizedUrl: normalized.origin,
      finalUrl: fetched.finalUrl,
      httpStatus: fetched.status,
      botProtected: true,
      title,
    };
  }

  const problem = detectPageProblem({
    status: fetched.status,
    finalUrl: fetched.finalUrl,
    title,
    h1,
    visible,
    isSearchUrl: false,
  });

  if (problem) {
    return {
      valid: false,
      error: `${problem}. Please verify the shop's live website URL.`,
    };
  }

  return {
    valid: true,
    normalizedUrl: new URL(fetched.finalUrl).origin,
    finalUrl: fetched.finalUrl,
    httpStatus: fetched.status,
    botProtected: false,
    title,
  };
}

export async function validateTrackedVendorShop(slug) {
  const shop = store.shopMap.get(slug);
  if (!shop) {
    return { status: 404, data: { valid: false, error: 'Shop not found' } };
  }

  const checkedAt = new Date().toISOString();
  if (shop.partner && !shop.website) {
    return {
      status: 200,
      data: {
        valid: true,
        internal: true,
        status: 'internal',
        slug: shop.slug,
        name: shop.name,
        country: shop.country || 'CA',
        currency: shop.currency || 'CAD',
        website: '',
        checkedAt,
      },
    };
  }

  const normalized = normalizePublicUrl(shop.website);
  if (!normalized.ok) {
    return {
      status: 200,
      data: {
        valid: false,
        status: 'invalid_url',
        slug: shop.slug,
        name: shop.name,
        country: shop.country || 'CA',
        currency: shop.currency || 'CAD',
        website: shop.website || '',
        reason: normalized.error,
        checkedAt,
      },
    };
  }

  let result = await probeVendorUrl(normalized.url, { product: null, isSearchUrl: false });
  if (!result.valid && result.status === 'unreachable') {
    result = await probeVendorUrl(normalized.url, { product: null, isSearchUrl: false });
  }
  return {
    status: 200,
    data: {
      ...result,
      slug: shop.slug,
      name: shop.name,
      country: shop.country || 'CA',
      currency: shop.currency || 'CAD',
      website: shop.website,
    },
  };
}
