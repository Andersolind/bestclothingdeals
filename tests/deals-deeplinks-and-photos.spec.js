import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const LOCALES = [
  { locale: 'en-ca', button: 'EN', country: 'CA', currencySymbol: '$' },
  { locale: 'fr-ca', button: 'FR', country: 'CA', currencySymbol: '$' },
  { locale: 'en-us', button: 'US', country: 'US', currencySymbol: '$' },
  { locale: 'en-gb', button: 'UK', country: 'GB', currencySymbol: '£' },
  { locale: 'pt-pt', button: 'PT', country: 'PT', currencySymbol: '€' },
  { locale: 'it-it', button: 'IT', country: 'IT', currencySymbol: '€' },
];

async function waitForPageReady(page) {
  await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 15_000 });
  await expect(page.locator('[data-page-loader]')).toHaveCount(0);
}

test.describe('Per-Photo HTTP Loader, Language-Relevant Products & Deep-Link Integrity', () => {
  test('shows per-photo loader while image HTTP promise is pending, reveals photo on resolve, and handles 404 fallback cleanly', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const firstSlug = home.dealOfTheMoment.slug;
    const secondSlug = home.allCatalogPreview.find((p) => p.slug !== firstSlug).slug;

    let releaseImages;
    const imageGate = new Promise((resolve) => {
      releaseImages = resolve;
    });

    await page.route(/\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i, async (route) => {
      const url = route.request().url();
      if (url.includes('logo-512')) return route.continue();
      await imageGate;
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#e5e7eb"/></svg>',
      });
    });

    await page.goto(`/en-ca/product/${firstSlug}`, { waitUntil: 'domcontentloaded' });
    await waitForPageReady(page);

    const heroPhoto = page.locator('.vd-product__media .bb-async-photo').first();
    await expect(heroPhoto).toHaveAttribute('data-photo-status', 'loading');
    await expect(heroPhoto.locator('[data-photo-loader="loading"]')).toBeVisible();

    const loadingAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(loadingAudit.violations).toEqual([]);

    releaseImages();
    await expect(heroPhoto).toHaveAttribute('data-photo-status', 'loaded');
    await expect(heroPhoto.locator('[data-photo-loader="loading"]')).toHaveCount(0);

    await page.unroute(/\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i);
    await page.route(/\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i, (route) => {
      if (route.request().url().includes('logo-512')) return route.continue();
      return route.fulfill({ status: 404, body: 'Not Found' });
    });

    await page.goto(`/en-ca/product/${secondSlug}`);
    await waitForPageReady(page);

    const errPhoto = page.locator('.vd-product__media .bb-async-photo').first();
    await expect(errPhoto).toHaveAttribute('data-photo-status', 'error');
    await expect(errPhoto.locator('[data-photo-loader="loading"]')).toHaveCount(0);
    await expect(errPhoto.locator('[data-photo-fallback="true"]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('switching languages displays relevant local clothing deals on Home and Deals across all 6 locales', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const entry of LOCALES) {
      const homeRes = await request.get(`/api/home?locale=${entry.locale}`);
      expect(homeRes.status()).toBe(200);
      const home = await homeRes.json();

      expect(home.dealOfTheMoment?.countries, `Spotlight country for ${entry.locale}`).toContain(entry.country);
      expect(home.allCatalogPreview?.length, `Home catalog count for ${entry.locale}`).toBeGreaterThanOrEqual(8);
      for (const item of home.allCatalogPreview.slice(0, 8)) {
        expect(item.countries).toContain(entry.country);
      }

      const dealsRes = await request.get(`/api/products?locale=${entry.locale}&limit=16`);
      expect(dealsRes.status()).toBe(200);
      const deals = await dealsRes.json();
      expect(deals.items.length).toBeGreaterThanOrEqual(8);
      for (const item of deals.items.slice(0, 8)) {
        expect(item.countries).toContain(entry.country);
      }
    }

    await page.goto('/en-ca');
    await waitForPageReady(page);

    for (const entry of LOCALES) {
      const btn = page.locator('.bb-header .bb-locale-toggle button', { hasText: entry.button });
      if ((await btn.getAttribute('aria-pressed')) !== 'true') {
        await btn.click();
      }
      await expect(page).toHaveURL(new RegExp(`/${entry.locale}$`));
      await waitForPageReady(page);
      await expect(page.locator('.bb-spotlight .vd-price__now')).toContainText(entry.currencySymbol);
      await expect(page.locator('.vd-card').first()).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('verifies structural direct product deep links across all 5 markets', async ({ request }) => {
    for (const cc of ['CA', 'US', 'GB', 'PT', 'IT']) {
      const res = await request.get(`/api/products?country=${cc}&domesticOnly=1&limit=20`);
      expect(res.status()).toBe(200);
      const { items } = await res.json();
      expect(items.length, `Expected domestic products for ${cc}`).toBeGreaterThanOrEqual(8);

      for (const item of items.slice(0, 6)) {
        const detailRes = await request.get(`/api/products/${encodeURIComponent(item.slug)}`);
        expect(detailRes.status()).toBe(200);
        const detail = await detailRes.json();
        expect(detail.offers.length).toBeGreaterThanOrEqual(1);
        for (const offer of detail.offers) {
          if (offer.shopSlug === 'best-clothing-deals') continue;
          expect(offer.isDirectProductLink).toBe(true);
          expect(offer.productUrl).toMatch(/^https:\/\//);
          expect(offer.productUrl).not.toMatch(/\/search\?|catalogsearch/i);
        }
      }
    }
  });
});
