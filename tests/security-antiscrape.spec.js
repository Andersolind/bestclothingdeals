import { test, expect } from '@playwright/test';
import {
  evaluateApiSecurity,
  createRateLimiter,
  isAllowedOrigin,
} from '../server/src/security.js';
import { evaluateEdgeRequest } from '../netlify/edge-functions/anti-scrape.js';
import { signInTestSession } from './helpers/authSession.js';

test.describe('Anti-Scrape, Strict CORS, Rate Limiting & Security Headers', () => {
  test('enforces strict CORS, same-origin checks, scraper UA blocking, and rate-limit headers on /api/*', async ({ request }) => {
    const evilGet = await request.get('/api/products?limit=4', {
      headers: { Origin: 'https://evil-scraper.example' },
    });
    expect(evilGet.status()).toBe(403);
    expect(evilGet.headers()['access-control-allow-origin']).toBeUndefined();
    expect(evilGet.headers()['x-robots-tag']).toContain('noindex');

    const evilPreflight = await request.fetch('/api/products', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-scraper.example' },
    });
    expect(evilPreflight.status()).toBe(403);
    expect(evilPreflight.headers()['access-control-allow-origin']).toBeUndefined();

    const crossSite = await request.get('/api/products?limit=4', {
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(crossSite.status()).toBe(403);

    const badRef = await request.get('/api/products?limit=4', {
      headers: { Referer: 'https://competitor-scraper.example/harvest' },
    });
    expect(badRef.status()).toBe(403);

    for (const ua of [
      'Scrapy/2.11.0 (+https://scrapy.org)',
      'python-requests/2.31.0',
      'GPTBot/1.2',
      'curl/8.4.0',
    ]) {
      const blocked = await request.get('/api/products?limit=4', {
        headers: { 'User-Agent': ua },
      });
      expect(blocked.status(), `Expected 403 for UA: ${ua}`).toBe(403);
    }

    const allowedRes = await request.get('/api/products?limit=4', {
      headers: {
        Origin: 'https://bestclothingdeals.ca',
        'X-BCD-Client': 'web',
      },
    });
    expect(allowedRes.status()).toBe(200);
    expect(allowedRes.headers()['access-control-allow-origin']).toBe('https://bestclothingdeals.ca');
    expect(allowedRes.headers()['access-control-allow-origin']).not.toBe('*');
    expect(allowedRes.headers()['vary']).toContain('Origin');
    expect(allowedRes.headers()['x-robots-tag']).toContain('noindex');
    expect(Number(allowedRes.headers()['x-ratelimit-limit'])).toBeGreaterThanOrEqual(30);
    expect(Number(allowedRes.headers()['x-ratelimit-remaining'])).toBeGreaterThanOrEqual(0);

    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
  });

  test('validates production same-origin rule, preview origin allowlist, and rate limiter thresholds', () => {
    expect(isAllowedOrigin('https://bestclothingdeals.ca')).toBe(true);
    expect(isAllowedOrigin('https://www.bestclothingdeals.ca')).toBe(true);
    expect(isAllowedOrigin('https://deploy-preview-42--bestclothingdeals.netlify.app')).toBe(true);
    expect(isAllowedOrigin('https://best-clothing-deals.netlify.app')).toBe(true);
    expect(isAllowedOrigin('https://random-other-site.netlify.app')).toBe(false);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);

    // Same-host deployed Netlify site calling its own /api/home is allowed, while cross-origin stays blocked
    const ownNetlifyHost = evaluateApiSecurity({
      method: 'GET',
      pathname: '/api/home',
      headers: {
        host: 'custom-deploy-123.netlify.app',
        referer: 'https://custom-deploy-123.netlify.app/en-ca',
        'sec-fetch-site': 'same-origin',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      },
      remoteIp: '203.0.113.55',
      rateLimiter: createRateLimiter({ windowMs: 60_000, readLimit: 10, writeLimit: 5 }),
    });
    expect(ownNetlifyHost.allowed).toBe(true);

    const ownNetlifyEdge = evaluateEdgeRequest(
      new Request('https://custom-deploy-123.netlify.app/api/home?locale=en-ca', {
        headers: {
          host: 'custom-deploy-123.netlify.app',
          referer: 'https://custom-deploy-123.netlify.app/en-ca',
          'sec-fetch-site': 'same-origin',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
        },
      }),
      { ip: '203.0.113.55' }
    );
    expect(ownNetlifyEdge.action).toBe('next');

    const testLimiter = createRateLimiter({ windowMs: 60_000, readLimit: 3, writeLimit: 2 });

    const directProd = evaluateApiSecurity({
      method: 'GET',
      pathname: '/api/products',
      headers: {
        host: 'bestclothingdeals.ca',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      },
      remoteIp: '203.0.113.10',
      rateLimiter: testLimiter,
    });
    expect(directProd.allowed).toBe(false);
    expect(directProd.status).toBe(403);

    // Server-to-server Resend webhooks bypass browser same-origin check (verified via Svix HMAC inside route)
    const resendWebhookSec = evaluateApiSecurity({
      method: 'POST',
      pathname: '/api/webhooks/resend',
      headers: {
        host: 'bestclothingdeals.ca',
        'user-agent': 'Svix-Webhooks/1.0',
        'svix-id': 'msg_test',
      },
      remoteIp: '203.0.113.19',
      rateLimiter: testLimiter,
    });
    expect(resendWebhookSec.allowed).toBe(true);

    const resendWebhookEdge = evaluateEdgeRequest(
      new Request('https://bestclothingdeals.ca/api/webhooks/resend', {
        method: 'POST',
        headers: {
          host: 'bestclothingdeals.ca',
          'user-agent': 'Svix-Webhooks/1.0',
        },
      }),
      { ip: '203.0.113.19' }
    );
    expect(resendWebhookEdge.action).toBe('next');

    const okHeaders = {
      host: 'bestclothingdeals.ca',
      'sec-fetch-site': 'same-origin',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
    };
    for (let i = 0; i < 3; i += 1) {
      const r = evaluateApiSecurity({
        method: 'GET',
        pathname: '/api/products',
        headers: okHeaders,
        remoteIp: '203.0.113.11',
        rateLimiter: testLimiter,
      });
      expect(r.allowed).toBe(true);
    }
    const throttled = evaluateApiSecurity({
      method: 'GET',
      pathname: '/api/products',
      headers: okHeaders,
      remoteIp: '203.0.113.11',
      rateLimiter: testLimiter,
    });
    expect(throttled.allowed).toBe(false);
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers['Retry-After'])).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 2; i += 1) {
      const w = evaluateApiSecurity({
        method: 'POST',
        pathname: '/api/links/validate',
        headers: { ...okHeaders, origin: 'https://bestclothingdeals.ca' },
        remoteIp: '203.0.113.12',
        rateLimiter: testLimiter,
      });
      expect(w.allowed).toBe(true);
    }
    const writeBlocked = evaluateApiSecurity({
      method: 'POST',
      pathname: '/api/links/validate',
      headers: { ...okHeaders, origin: 'https://bestclothingdeals.ca' },
      remoteIp: '203.0.113.12',
      rateLimiter: testLimiter,
    });
    expect(writeBlocked.allowed).toBe(false);
    expect(writeBlocked.status).toBe(429);
  });

  test('Netlify Edge anti-scrape allows Googlebot/Twitterbot on deep links and blocks AI & scraper bots', () => {
    const allowedBots = [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Twitterbot/1.0',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'LinkedInBot/1.0 (compatible; Mozilla/5.0)',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    ];
    for (const ua of allowedBots) {
      const req = new Request('https://bestclothingdeals.ca/en-ca/deals', {
        headers: { 'user-agent': ua, host: 'bestclothingdeals.ca' },
      });
      expect(evaluateEdgeRequest(req, { ip: '66.249.66.1' }).action).toBe('next');
    }

    const blockedBots = [
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
      'ClaudeBot/1.0; +claudebot@anthropic.com',
      'Bytespider',
      'Google-Extended',
      'CCBot/2.0',
      'Scrapy/2.11.0',
      'python-requests/2.31.0',
      'curl/8.5.0',
      'AhrefsBot/7.0',
      '',
    ];
    for (const ua of blockedBots) {
      const req = new Request('https://bestclothingdeals.ca/en-ca/deals', {
        headers: { 'user-agent': ua, host: 'bestclothingdeals.ca' },
      });
      const verdict = evaluateEdgeRequest(req, { ip: '198.51.100.7' });
      expect(verdict.action).toBe('block');
      expect(verdict.response.status).toBe(403);
    }

    for (const [rawUrl, host, expectedLoc] of [
      ['https://www.bestclothingdeals.ca/en-ca/deals/', 'www.bestclothingdeals.ca', 'https://bestclothingdeals.ca/en-ca/deals'],
      ['https://bestclothingdeals.com/en-ca/deals', 'bestclothingdeals.com', 'https://bestclothingdeals.ca/en-ca/deals'],
      ['https://www.bestclothingdeals.com/en-ca/deals/', 'www.bestclothingdeals.com', 'https://bestclothingdeals.ca/en-ca/deals'],
      ['https://bestclothingdeals.ca/en-ca/', 'bestclothingdeals.ca', 'https://bestclothingdeals.ca/en-ca'],
      ['https://bestclothingdeals.ca/en-ca/deals.html', 'bestclothingdeals.ca', 'https://bestclothingdeals.ca/en-ca/deals'],
    ]) {
      const req = new Request(rawUrl, {
        headers: {
          host,
          'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        },
      });
      const v = evaluateEdgeRequest(req, { ip: '66.249.66.1' });
      expect(v.action).toBe('block');
      expect(v.response.status).toBe(301);
      expect(v.response.headers.get('location')).toBe(expectedLoc);
    }
  });

  test('serves expanded robots.txt and strict page security headers with zero CSP console errors', async ({ request, page }) => {
    await signInTestSession(page, request);
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robots = await robotsRes.text();
    for (const token of [
      'User-agent: Googlebot',
      'User-agent: Twitterbot',
      'User-agent: GPTBot',
      'User-agent: ClaudeBot',
      'Sitemap: https://bestclothingdeals.ca/sitemap.xml',
    ]) {
      expect(robots).toContain(token);
    }

    const htmlRes = await request.get('/en-ca');
    expect(htmlRes.status()).toBe(200);
    const hdrs = htmlRes.headers();
    expect(hdrs['x-frame-options']).toBe('DENY');
    expect(hdrs['x-content-type-options']).toBe('nosniff');
    expect(hdrs['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(hdrs['strict-transport-security']).toContain('max-age=63072000');

    const cspErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /content security policy|csp|refused to/i.test(msg.text())) {
        cspErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => cspErrors.push(err.message));

    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const slug = home.dealOfTheMoment.slug;

    await page.goto('/en-ca');
    await page.locator('main h1').waitFor({ state: 'visible' });
    await page.goto(`/en-ca/product/${slug}`);
    await page.locator('h1.vd-product__name').waitFor({ state: 'visible' });

    expect(cspErrors).toEqual([]);
  });
});
