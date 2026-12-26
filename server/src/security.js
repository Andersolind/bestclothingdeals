/**
 * Shared API security layer for Best Clothing Deals:
 * - Strict CORS allowlist (no wildcard '*')
 * - Same-origin & anti-scraper checks on /api/*
 * - Sliding-window per-IP rate limiting (read & write/expensive tiers)
 * - Standard security & anti-indexing headers
 */

const PRODUCTION_ORIGINS = new Set([
  'https://bestclothingdeals.ca',
  'https://www.bestclothingdeals.ca',
  'https://bestclothingdeals.com',
  'https://www.bestclothingdeals.com',
]);

const NETLIFY_PREVIEW_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+--)?best-?clothing-?deals[a-z0-9-]*\.netlify\.app$/i;

const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export const BLOCKED_API_UA_RE =
  /(gptbot|chatgpt-user|oai-searchbot|google-extended|applebot-extended|ccbot|claudebot|claude-web|anthropic-ai|bytespider|perplexitybot|amazonbot|meta-externalagent|meta-externalfetcher|diffbot|omgili|omgilibot|scrapy|python-requests|python-urllib|aiohttp|httpx|go-http-client|libwww-perl|curl\/|wget\/|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|petalbot|barkrowler|httrack|webcopier|screaming frog|phantomjs|casperjs|slimerjs)/i;

export const PAGE_SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://plausible.io",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https: data: blob:",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://plausible.io",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; '),
};

function getHeader(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(name) || '').trim();
  }
  const lower = name.toLowerCase();
  const val = headers[lower] ?? headers[name];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

function parseOriginUrl(raw) {
  if (!raw) return '';
  try {
    return new URL(raw).origin.toLowerCase();
  } catch {
    return '';
  }
}

function getExtraEnvOrigins() {
  const out = new Set();
  for (const key of ['URL', 'DEPLOY_PRIME_URL']) {
    const parsed = parseOriginUrl(process.env[key]);
    if (parsed) out.add(parsed);
  }
  const rawList = String(process.env.ALLOWED_ORIGINS || '').trim();
  if (rawList) {
    for (const entry of rawList.split(',')) {
      const parsed = parseOriginUrl(entry.trim());
      if (parsed) out.add(parsed);
    }
  }
  return out;
}

export function isLocalHost(hostHeader = '') {
  const host = String(hostHeader || '').trim().toLowerCase();
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

function getRequestHostOrigin(hostHeader = '') {
  const host = String(hostHeader || '').trim().toLowerCase();
  if (!host || /[\s/\\]/.test(host)) return '';
  const proto = isLocalHost(host) ? 'http:' : 'https:';
  return parseOriginUrl(`${proto}//${host}`);
}

export function isAllowedOrigin(origin, { allowLocal = false, requestHostOrigin = '' } = {}) {
  const normalized = parseOriginUrl(origin);
  if (!normalized) return false;
  if (PRODUCTION_ORIGINS.has(normalized)) return true;
  if (NETLIFY_PREVIEW_ORIGIN_RE.test(normalized)) return true;
  if (getExtraEnvOrigins().has(normalized)) return true;
  if (requestHostOrigin && normalized === requestHostOrigin) return true;
  if (allowLocal && LOCAL_ORIGIN_RE.test(normalized)) return true;
  return false;
}

export function extractClientIp(headers, fallbackIp = 'unknown') {
  // Prefer authoritative Netlify / Cloudflare client IP headers
  const nfIp = getHeader(headers, 'x-nf-client-connection-ip');
  if (nfIp) return nfIp;
  const cfIp = getHeader(headers, 'cf-connecting-ip');
  if (cfIp) return cfIp;
  const xff = getHeader(headers, 'x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  return String(fallbackIp || 'unknown').replace(/^::ffff:/, '') || 'unknown';
}

export function isWriteOrExpensiveApi(method = 'GET', pathname = '/') {
  const upper = String(method || 'GET').toUpperCase();
  if (upper !== 'GET' && upper !== 'HEAD' && upper !== 'OPTIONS') return true;
  const clean = String(pathname || '/').replace(/^\/\.netlify\/functions\/api/, '').replace(/^\/api/, '');
  return /^\/(shops\/discover|shops\/[^/]+\/validate|links\/validate)(\/|$)/i.test(clean);
}

function parsePositiveInt(val, fallback) {
  const n = Number.parseInt(String(val ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function createRateLimiter({
  windowMs = parsePositiveInt(process.env.API_RATE_LIMIT_WINDOW_MS, 60_000),
  readLimit = parsePositiveInt(process.env.API_RATE_LIMIT_READ, 120),
  writeLimit = parsePositiveInt(process.env.API_RATE_LIMIT_WRITE, 30),
  maxEntries = 5000,
} = {}) {
  const buckets = new Map();
  let lastPrune = Date.now();

  function prune(now) {
    if (buckets.size < maxEntries && now - lastPrune < windowMs) return;
    lastPrune = now;
    for (const [key, entry] of buckets) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }

  return function check({ ip = 'unknown', tier = 'read', now = Date.now() } = {}) {
    prune(now);
    const limit = tier === 'write' ? writeLimit : readLimit;
    const key = `${tier}:${ip}`;
    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    const remaining = Math.max(0, limit - entry.count);
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    const allowed = entry.count <= limit;

    return {
      allowed,
      limit,
      remaining,
      resetSeconds,
      retryAfter: allowed ? 0 : resetSeconds,
      headers: {
        'X-RateLimit-Limit': String(limit),
        'X-RateLimit-Remaining': String(remaining),
        'X-RateLimit-Reset': String(Math.ceil(entry.resetAt / 1000)),
        ...(allowed ? {} : { 'Retry-After': String(resetSeconds) }),
      },
    };
  };
}

const defaultRateLimiter = createRateLimiter();

export function buildApiBaseHeaders({ origin = '', allowLocal = false, requestHostOrigin = '' } = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    Vary: 'Origin',
  };

  if (origin && isAllowedOrigin(origin, { allowLocal, requestHostOrigin })) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-BCD-Client';
    headers['Access-Control-Max-Age'] = '600';
  }

  return headers;
}

export function evaluateApiSecurity({
  method = 'GET',
  pathname = '/',
  headers = {},
  remoteIp = 'unknown',
  rateLimiter = defaultRateLimiter,
  enforceStrictSameOrigin,
  requestOrigin = '',
} = {}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const cleanPath = String(pathname || '/')
    .replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '')
    .replace(/^\/api(?=\/|$)/, '')
    .replace(/\/+$/, '') || '/';

  const host = getHeader(headers, 'host');
  const origin = getHeader(headers, 'origin');
  const referer = getHeader(headers, 'referer');
  const secFetchSite = getHeader(headers, 'sec-fetch-site').toLowerCase();
  const userAgent = getHeader(headers, 'user-agent');

  const localHost = isLocalHost(host);
  const requestHostOrigin = parseOriginUrl(requestOrigin) || getRequestHostOrigin(host);
  const isNetlifyProd = process.env.CONTEXT === 'production';
  const allowLocal = !isNetlifyProd && (localHost || process.env.NODE_ENV !== 'production');
  const originOpts = { allowLocal, requestHostOrigin };
  const baseHeaders = buildApiBaseHeaders({ origin, allowLocal, requestHostOrigin });

  // Always allow health checks
  if (cleanPath === '/health' && upperMethod === 'GET') {
    return { allowed: true, status: 200, headers: baseHeaders };
  }

  // Signed Resend webhooks and RFC 8058 one-click email unsubscribes arrive server-to-server without browser Origin/Referer headers;
  // authenticity is cryptographically enforced via Svix HMAC or signed JWT inside the route handlers.
  if (
    (cleanPath === '/webhooks/resend' && upperMethod === 'POST') ||
    (cleanPath === '/newsletter/unsubscribe' && upperMethod === 'POST')
  ) {
    const ip = extractClientIp(headers, remoteIp);
    const rl = rateLimiter({ ip, tier: 'read' });
    const mergedHeaders = { ...baseHeaders, ...rl.headers };
    if (!rl.allowed) {
      return {
        allowed: false,
        status: 429,
        headers: mergedHeaders,
        body: { error: 'Too many webhook requests.', retryAfter: rl.retryAfter },
      };
    }
    return { allowed: true, status: 200, headers: mergedHeaders };
  }

  // 1. Strict CORS origin check (rejects disallowed third-party Origin headers, including OPTIONS preflight)
  if (origin && !isAllowedOrigin(origin, originOpts)) {
    return {
      allowed: false,
      status: 403,
      headers: baseHeaders,
      body: { error: 'Forbidden: cross-origin API request blocked' },
    };
  }

  if (upperMethod === 'OPTIONS') {
    return { allowed: true, status: 204, headers: baseHeaders };
  }

  // 2. Reject browser-signaled cross-site fetches unless explicitly allowed
  if (secFetchSite === 'cross-site' && (!origin || !isAllowedOrigin(origin, originOpts))) {
    return {
      allowed: false,
      status: 403,
      headers: baseHeaders,
      body: { error: 'Forbidden: cross-site request blocked' },
    };
  }

  // 3. Reject disallowed Referer origins
  if (referer) {
    const refOrigin = parseOriginUrl(referer);
    if (!refOrigin || !isAllowedOrigin(refOrigin, originOpts)) {
      return {
        allowed: false,
        status: 403,
        headers: baseHeaders,
        body: { error: 'Forbidden: invalid referer origin' },
      };
    }
  }

  // 4. Reject known scraper / AI / automated HTTP client User-Agents on /api/*
  if (userAgent && BLOCKED_API_UA_RE.test(userAgent)) {
    return {
      allowed: false,
      status: 403,
      headers: baseHeaders,
      body: { error: 'Forbidden: automated API scraping is not permitted' },
    };
  }

  // 5. Same-origin requirement in production (blocks blind direct curl/script scraping of /api/*)
  const requireSameOrigin =
    typeof enforceStrictSameOrigin === 'boolean'
      ? enforceStrictSameOrigin
      : !localHost && process.env.ALLOW_DIRECT_API !== '1';

  if (requireSameOrigin) {
    const hasSameOriginFetch = secFetchSite === 'same-origin';
    const hasValidOrigin = Boolean(origin && isAllowedOrigin(origin, originOpts));
    const hasValidReferer = Boolean(referer && isAllowedOrigin(referer, originOpts));

    if (!hasSameOriginFetch && !hasValidOrigin && !hasValidReferer) {
      return {
        allowed: false,
        status: 403,
        headers: baseHeaders,
        body: { error: 'Forbidden: same-origin browser request required' },
      };
    }
  }

  // 6. Per-IP sliding-window rate limiting
  const ip = extractClientIp(headers, remoteIp);
  const tier = isWriteOrExpensiveApi(upperMethod, cleanPath) ? 'write' : 'read';
  const rl = rateLimiter({ ip, tier });
  const mergedHeaders = { ...baseHeaders, ...rl.headers };

  if (!rl.allowed) {
    return {
      allowed: false,
      status: 429,
      headers: mergedHeaders,
      body: {
        error: 'Too many requests. Please slow down and try again shortly.',
        retryAfter: rl.retryAfter,
      },
    };
  }

  return { allowed: true, status: 200, headers: mergedHeaders };
}
