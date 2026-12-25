import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const LOCALE_MATRIX = [
  { locale: 'en-ca', button: 'EN', country: 'CA', currency: 'CAD', minShops: 26 },
  { locale: 'fr-ca', button: 'FR', country: 'CA', currency: 'CAD', minShops: 26 },
  { locale: 'en-us', button: 'US', country: 'US', currency: 'USD', minShops: 12 },
  { locale: 'en-gb', button: 'UK', country: 'GB', currency: 'GBP', minShops: 10 },
  { locale: 'pt-pt', button: 'PT', country: 'PT', currency: 'EUR', minShops: 8 },
  { locale: 'it-it', button: 'IT', country: 'IT', currency: 'EUR', minShops: 10 },
];

async function waitForPageReady(page) {
  await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 15_000 });
  await expect(page.locator('[data-page-loader]')).toHaveCount(0);
}

test.describe('Local Boutiques by Language Switch & Structural Validation', () => {
  test('switching languages on Home displays all local boutiques with valid metadata and WCAG 2.2 AA compliance', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    const expectedByCountry = {};
    for (const country of ['CA', 'US', 'GB', 'PT', 'IT']) {
      const res = await request.get(`/api/shops?country=${country}`);
      expect(res.status()).toBe(200);
      expectedByCountry[country] = (await res.json()).shops;
    }

    await page.goto('/en-ca');
    await waitForPageReady(page);

    for (const entry of LOCALE_MATRIX) {
      const btn = page.locator('.bb-header .bb-locale-toggle button', { hasText: entry.button });
      if ((await btn.getAttribute('aria-pressed')) !== 'true') {
        await btn.click();
      }
      await expect(page).toHaveURL(new RegExp(`/${entry.locale}$`));
      await waitForPageReady(page);

      const section = page.locator('[data-local-vendors-section]');
      await expect(section).toBeVisible();
      await expect(section).toHaveAttribute('data-country', entry.country);

      const expectedShops = expectedByCountry[entry.country];
      expect(expectedShops.length).toBeGreaterThanOrEqual(entry.minShops);
      await expect(section.locator('[data-vendor-card]')).toHaveCount(expectedShops.length);

      const audit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
      expect(audit.violations, `WCAG violations on Home [${entry.locale}]`).toEqual([]);
    }

    expect(errors).toEqual([]);
  });

  test('switching languages on Shops directory resets to all local boutiques and opens valid shop detail banners', async ({ page, request }) => {
    await signInTestSession(page, request);
    const expectedByCountry = {};
    for (const country of ['CA', 'US', 'GB', 'PT', 'IT']) {
      expectedByCountry[country] = (await (await request.get(`/api/shops?country=${country}`)).json()).shops;
    }

    await page.goto('/en-ca/shops');
    await waitForPageReady(page);

    for (const entry of LOCALE_MATRIX) {
      const btn = page.locator('.bb-header .bb-locale-toggle button', { hasText: entry.button });
      if ((await btn.getAttribute('aria-pressed')) !== 'true') {
        await btn.click();
      }
      await expect(page).toHaveURL(new RegExp(`/${entry.locale}/shops$`));
      await waitForPageReady(page);
      await expect(page.locator('[data-shops-directory] [data-vendor-card]')).toHaveCount(
        expectedByCountry[entry.country].length
      );
    }

    for (const sample of [
      { locale: 'pt-pt', slug: 'isto', name: 'ISTO.', country: 'PT' },
      { locale: 'it-it', slug: 'velasca', name: 'Velasca', country: 'IT' },
      { locale: 'en-us', slug: 'kith', name: 'Kith', country: 'US' },
      { locale: 'en-gb', slug: 'wax-london', name: 'Wax London', country: 'GB' },
    ]) {
      await page.goto(`/${sample.locale}/shops/${sample.slug}`);
      await waitForPageReady(page);
      await expect(page.locator('h1')).toContainText(sample.name);
      const banner = page.locator('[data-shop-detail-banner]');
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('data-vendor-country', sample.country);
      await expect(banner.locator('a[data-vendor-website]')).toHaveAttribute('href', /^https:\/\//);
    }
  });

  test('validates all tracked boutiques structurally across CA, US, GB, PT, and IT', async ({ request }) => {
    const allRes = await request.get('/api/shops?country=ALL');
    expect(allRes.status()).toBe(200);
    const { shops, countryCounts } = await allRes.json();

    expect(countryCounts.CA).toBe(26);
    expect(countryCounts.US).toBeGreaterThanOrEqual(12);
    expect(countryCounts.GB).toBeGreaterThanOrEqual(10);
    expect(countryCounts.PT).toBeGreaterThanOrEqual(8);
    expect(countryCounts.IT).toBeGreaterThanOrEqual(10);

    const expectedCurr = { CA: 'CAD', US: 'USD', GB: 'GBP', PT: 'EUR', IT: 'EUR' };
    const seen = new Set();
    for (const shop of shops) {
      expect(seen.has(shop.slug)).toBe(false);
      seen.add(shop.slug);
      expect(shop.currency).toBe(expectedCurr[shop.country]);
      if (shop.slug !== 'best-clothing-deals') {
        expect(shop.website).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i);
      }
    }
  });
});
