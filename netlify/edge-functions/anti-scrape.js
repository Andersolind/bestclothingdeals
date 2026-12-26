/**
 * Netlify Edge Function: anti-scrape & API edge shield for Best Clothing Deals.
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

const STATIC_BYPASS_RE =
  /^\/(_next\/|assets\/|images\/|favicon\.svg$|logo-512\.png$|robots\.txt$|sitemap\.xml$)/i;

const ALLOWED_SEO_AND_SOCIAL_BOT_RE =
  /(googlebot|google-inspectiontool|googleother|google-safety|storebot-google|adsbot-google|bingbot|duckduckbot|slurp|twitterbot|facebookexternalhit|facebot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterestbot|applebot(?!-extended))/i;

const UPPERCASE_LOCALE_PREFIX_RE = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/i;

function buildCanonicalRedirect(url, host) {
  const lowerHost = String(host || url.host || '').trim().toLowerCase();
  const isWwwCom = lowerHost === 'www.bestclothingdeals.com';
  const isWwwCa = lowerHost === 'www.bestclothingdeals.ca';
  const isWww = isWwwCom || isWwwCa;
  let nextPath = url.pathname || '/';
  let changed = isWww;

  if (nextPath !== '/index.html' && nextPath.endsWith('.html')) {
    nextPath = nextPath.slice(0, -5) || '/';
    changed = true;
  }
  if (nextPath.length > 1 && nextPath.endsWith('/')) {
    nextPath = nextPath.replace(/\/+$/, '') || '/';
    changed = true;
  }
  const locMatch = UPPERCASE_LOCALE_PREFIX_RE.exec(nextPath);
  if (locMatch && locMatch[1] !== locMatch[1].toLowerCase()) {
    nextPath = `/${locMatch[1].toLowerCase()}${nextPath.slice(locMatch[1].length + 1)}`;
    changed = true;
  }

  if (!changed) return null;
  const origin = isWwwCa
    ? 'https://bestclothingdeals.ca'
    : isWwwCom
      ? 'https://bestclothingdeals.com'
      : url.origin;
  const location = `${origin}${nextPath}${url.search || ''}`;
  return new Response(null, {
    status: 301,
    headers: {
      Location: location,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

const BLOCKED_BOT_RE =
  /(gptbot|chatgpt-user|oai-searchbot|google-extended|applebot-extended|ccbot|claudebot|claude-web|anthropic-ai|bytespider|perplexitybot|amazonbot|meta-externalagent|meta-externalfetcher|diffbot|omgili|omgilibot|scrapy|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|libwww-perl|curl\/|wget\/|httpclient|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|petalbot|barkrowler|httrack|webcopier|screaming frog|phantomjs|casperjs|slimerjs)/i;

const EDGE_WINDOW_MS = 60_000;
const EDGE_API_LIMIT = 180;
const EDGE_PAGE_LIMIT = 300;
const edgeBuckets = new Map();
let lastEdgePrune = Date.now();

function parseOrigin(raw) {
  if (!raw) return '';
  try {
    return new URL(raw).origin.toLowerCase();
  } catch {
    return '';
  }
}

function isLocalHost(host = '') {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(host).trim());
}

function getExtraEnvOrigins() {
  const out = new Set();
  const readEnv = (k) => {
    try {
      if (typeof Deno !== 'undefined' && Deno?.env?.get) return Deno.env.get(k) || '';
    } catch {}
    try {
      if (typeof process !== 'undefined' && process?.env) return process.env[k] || '';
    } catch {}
    return '';
  };
  for (const key of ['URL', 'DEPLOY_PRIME_URL']) {
    const parsed = parseOrigin(readEnv(key));
    if (parsed) out.add(parsed);
  }
  const rawList = String(readEnv('ALLOWED_ORIGINS') || '').trim();
  if (rawList) {
    for (const entry of rawList.split(',')) {
      const parsed = parseOrigin(entry.trim());
      if (parsed) out.add(parsed);
    }
  }
  return out;
}

function getRequestHostOrigin(host = '', proto = 'https:') {
  const cleanHost = String(host || '').trim().toLowerCase();
  if (!cleanHost || /[\s/\\]/.test(cleanHost)) return '';
  const scheme = isLocalHost(cleanHost) ? (proto === 'https:' ? 'https:' : 'http:') : 'https:';
  return parseOrigin(`${scheme}//${cleanHost}`);
}

function isAllowedOrigin(origin, { allowLocal = false, requestHostOrigin = '' } = {}) {
  const norm = parseOrigin(origin);
  if (!norm) return false;
  if (PRODUCTION_ORIGINS.has(norm)) return true;
  if (NETLIFY_PREVIEW_ORIGIN_RE.test(norm)) return true;
  if (getExtraEnvOrigins().has(norm)) return true;
  if (requestHostOrigin && norm === requestHostOrigin) return true;
  if (allowLocal && LOCAL_ORIGIN_RE.test(norm)) return true;
  return false;
}

function checkEdgeRateLimit(ip, isApi, now = Date.now()) {
  if (edgeBuckets.size > 4000 || now - lastEdgePrune > EDGE_WINDOW_MS) {
    lastEdgePrune = now;
    for (const [k, v] of edgeBuckets) {
      if (v.resetAt <= now) edgeBuckets.delete(k);
    }
  }
  const limit = isApi ? EDGE_API_LIMIT : EDGE_PAGE_LIMIT;
  const key = `${isApi ? 'api' : 'page'}:${ip}`;
  let entry = edgeBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + EDGE_WINDOW_MS };
    edgeBuckets.set(key, entry);
  }
  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

function blockedResponse(status, message, { isApi = false, retryAfter = 0 } = {}) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': isApi ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
  };
  if (retryAfter > 0) {
    headers['Retry-After'] = String(retryAfter);
  }
  const body = isApi ? JSON.stringify({ error: message }) : message;
  return new Response(body, { status, headers });
}

export function evaluateEdgeRequest(request, context = {}) {
  const url = new URL(request.url);
  const pathname = url.pathname || '/';
  const method = (request.method || 'GET').toUpperCase();

  if (STATIC_BYPASS_RE.test(pathname) || pathname === '/api/health') {
    return { action: 'next' };
  }

  // Signed Resend webhooks (Svix) and RFC 8058 one-click unsubscribe POSTs arrive server-to-server
  if (
    (pathname === '/api/webhooks/resend' && method === 'POST') ||
    (pathname === '/api/newsletter/unsubscribe' && method === 'POST')
  ) {
    return { action: 'next' };
  }

  const isApi = pathname.startsWith('/api/') || pathname === '/api';
  const ua = (request.headers.get('user-agent') || '').trim();
  const host = request.headers.get('host') || url.host || '';
  const allowLocal = isLocalHost(host);

  if (!isApi && (method === 'GET' || method === 'HEAD')) {
    const redirectRes = buildCanonicalRedirect(url, host);
    if (redirectRes) {
      return { action: 'block', response: redirectRes };
    }
  }

  if (!isApi && ALLOWED_SEO_AND_SOCIAL_BOT_RE.test(ua)) {
    return { action: 'next' };
  }

  if (ua.length < 6) {
    return {
      action: 'block',
      response: blockedResponse(403, 'Forbidden: valid User-Agent required', { isApi }),
    };
  }

  if (BLOCKED_BOT_RE.test(ua)) {
    return {
      action: 'block',
      response: blockedResponse(403, 'Forbidden: automated scraping is not permitted', { isApi }),
    };
  }

  if (isApi) {
    const origin = (request.headers.get('origin') || '').trim();
    const referer = (request.headers.get('referer') || '').trim();
    const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
    const requestHostOrigin = getRequestHostOrigin(host, url.protocol);
    const originOpts = { allowLocal, requestHostOrigin };

    if (origin && !isAllowedOrigin(origin, originOpts)) {
      return {
        action: 'block',
        response: blockedResponse(403, 'Forbidden: cross-origin API request blocked', { isApi: true }),
      };
    }

    if (method !== 'OPTIONS') {
      if (secFetchSite === 'cross-site' && (!origin || !isAllowedOrigin(origin, originOpts))) {
        return {
          action: 'block',
          response: blockedResponse(403, 'Forbidden: cross-site API request blocked', { isApi: true }),
        };
      }

      if (referer && !isAllowedOrigin(referer, originOpts)) {
        return {
          action: 'block',
          response: blockedResponse(403, 'Forbidden: invalid referer origin', { isApi: true }),
        };
      }

      if (!allowLocal) {
        const hasSameOrigin =
          secFetchSite === 'same-origin' ||
          (origin && isAllowedOrigin(origin, originOpts)) ||
          (referer && isAllowedOrigin(referer, originOpts));
        if (!hasSameOrigin) {
          return {
            action: 'block',
            response: blockedResponse(403, 'Forbidden: same-origin browser request required', {
              isApi: true,
            }),
          };
        }
      }
    }
  }

  const isVerifiedSearchBotApiRead =
    isApi && method === 'GET' && ALLOWED_SEO_AND_SOCIAL_BOT_RE.test(ua);
  const clientIp =
    context?.ip ||
    request.headers.get('x-nf-client-connection-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown';

  if (clientIp !== 'unknown' && !allowLocal && !isVerifiedSearchBotApiRead) {
    const rl = checkEdgeRateLimit(clientIp, isApi);
    if (!rl.allowed) {
      return {
        action: 'block',
        response: blockedResponse(429, 'Too many requests. Please try again shortly.', {
          isApi,
          retryAfter: rl.retryAfter,
        }),
      };
    }
  }

  return { action: 'next' };
}

export default async function handler(request, context) {
  const verdict = evaluateEdgeRequest(request, context);
  if (verdict.action === 'block') {
    return verdict.response;
  }
  return context.next();
}

export const config = {
  path: '/*',
  excludedPath: ['/_next/*', '/assets/*', '/images/*', '/favicon.svg', '/logo-512.png', '/robots.txt', '/sitemap.xml'],
};
