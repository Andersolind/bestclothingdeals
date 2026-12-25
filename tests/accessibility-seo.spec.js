import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SEO_KEYWORDS } from '../server/src/config/seoKeywords.js';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function setTheme(page, theme) {
  await page.addInitScript((t) => {
    window.localStorage.setItem('bcd-theme-v1', t);
    window.localStorage.removeItem('bcd-province');
  }, theme);
}

async function runAxeAudit(page, contextLabel) {
  const results = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
  }));
  expect(summary, `WCAG 2.2 violations on ${contextLabel}:\n${JSON.stringify(summary, null, 2)}`).toEqual([]);
}

async function waitForRouteReady(page, selector = 'main h1') {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout: 15_000 });
}

test.describe('Best Clothing Deals — SEO, Prerendering & WCAG 2.2 AA Compliance', () => {
  test('serves valid robots.txt, bilingual hreflang sitemap.xml, and 512px PNG logo', async ({ request }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('User-agent: *');
    expect(robotsTxt).toContain('Disallow: /api/');
    expect(robotsTxt).toContain('Sitemap: https://bestclothingdeals.com/sitemap.xml');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const xml = await sitemapRes.text();
    expect(xml).toContain('<loc>https://bestclothingdeals.com/en-ca</loc>');
    expect(xml).toContain('<loc>https://bestclothingdeals.com/fr-ca</loc>');
    expect(xml).toContain('hreflang="en-CA"');
    expect(xml).toContain('hreflang="fr-CA"');
    expect(xml).toContain('hreflang="x-default"');

    const rootRes = await request.get('/', { maxRedirects: 0 });
    expect(rootRes.status()).toBe(301);
    expect(rootRes.headers()['location']).toBe('/en-ca');

    const logoRes = await request.get('/logo-512.png');
    expect(logoRes.status()).toBe(200);
    expect(logoRes.headers()['content-type']).toContain('image/png');

    expect(SEO_KEYWORDS.length).toBeGreaterThanOrEqual(150);
  });

  test('verifies ClothingStore JSON-LD, canonicals, hreflang, dynamic product/FAQ/builder schemas, and noindex routes', async ({ page, request }) => {
    await signInTestSession(page, request);
    await page.goto('/en-ca');
    await waitForRouteReady(page);

    await expect(page.locator('meta[name="geo.region"]')).toHaveAttribute('content', 'CA-ON');
    await expect(page.locator('meta[name="geo.placename"]')).toHaveAttribute('content', 'Toronto, Ontario');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/en-ca');
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_CA');
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');

    const orgLd = JSON.parse((await page.locator('#bcd-org-ld').textContent()) || '{}');
    const storeNode = orgLd['@graph']?.find((n) => n['@type'] === 'ClothingStore');
    const webSite = orgLd['@graph']?.find((n) => n['@type'] === 'WebSite');
    expect(storeNode?.name).toBe('Best Clothing Deals');
    expect(storeNode?.logo?.url).toBe('https://bestclothingdeals.com/logo-512.png');
    expect(webSite?.potentialAction?.['@type']).toBe('SearchAction');

    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const slug = home.dealOfTheMoment.slug;

    await page.goto(`/en-ca/product/${slug}`);
    await waitForRouteReady(page, 'h1.vd-product__name');
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'product');
    await expect(page.locator('meta[property="product:price:currency"]')).toHaveAttribute('content', 'CAD');

    const prodLd = JSON.parse((await page.locator('#bcd-page-ld').textContent()) || '{}');
    expect(prodLd['@graph']?.some((n) => n['@type'] === 'Product')).toBe(true);
    expect(prodLd['@graph']?.some((n) => n['@type'] === 'BreadcrumbList')).toBe(true);

    await page.goto('/en-ca/faq');
    await waitForRouteReady(page);
    const faqLd = JSON.parse((await page.locator('#bcd-page-ld').textContent()) || '{}');
    expect(faqLd['@graph']?.find((n) => n['@type'] === 'FAQPage')?.mainEntity?.length).toBeGreaterThanOrEqual(4);

    await page.goto('/en-ca/builder');
    await waitForRouteReady(page);
    const builderLd = JSON.parse((await page.locator('#bcd-page-ld').textContent()) || '{}');
    expect(builderLd['@graph']?.some((n) => n['@type'] === 'WebApplication')).toBe(true);

    await page.goto('/en-ca/search?q=jacket');
    await waitForRouteReady(page);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');

    await page.goto('/en-ca/alerts');
    await waitForRouteReady(page);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
  });

  test('passes WCAG 2.2 AA across all primary routes in BOTH dark and light themes', async ({ page, request }) => {
    await signInTestSession(page, request);
    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const slug = home.dealOfTheMoment.slug;
    const routes = [
      '/en-ca',
      '/fr-ca',
      '/en-ca/deals',
      `/en-ca/product/${slug}`,
      '/en-ca/brands',
      '/en-ca/shops',
      '/en-ca/builder',
      '/en-ca/compare',
      '/en-ca/alerts',
      '/en-ca/saved',
      '/en-ca/about',
      '/en-ca/faq',
    ];

    for (const theme of ['dark', 'light']) {
      await setTheme(page, theme);
      for (const route of routes) {
        await page.goto(route);
        await waitForRouteReady(page);
        await runAxeAudit(page, `${route} [${theme}]`);
      }
    }
  });
});
