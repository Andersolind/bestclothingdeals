import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('Live Clothing Catalog & Multilingual Fashion Search', () => {
  test('search API handles stemming, multilingual clothing synonyms, typos, and 6-bucket suggest', async ({ request }) => {
    // 1. Singular & plural stemming return identical totals for hoodie / hoodies
    const pluralRes = await request.get('/api/products?q=hoodies');
    const singularRes = await request.get('/api/products?q=hoodie');
    expect(pluralRes.status()).toBe(200);
    expect(singularRes.status()).toBe(200);
    const plural = await pluralRes.json();
    const singular = await singularRes.json();
    expect(plural.total).toBeGreaterThanOrEqual(20);
    expect(plural.total).toBe(singular.total);
    expect(plural.vendorSearchLinks.length).toBeGreaterThanOrEqual(6);

    // 2. Multilingual sneaker synonyms return real footwear deals
    for (const q of ['sneakers', 'baskets', 'sapatilhas']) {
      const res = await request.get(`/api/products?q=${encodeURIComponent(q)}`);
      expect(res.status()).toBe(200);
      const data = await res.json();
      expect(data.total, `Expected matches for "${q}"`).toBeGreaterThanOrEqual(10);
    }

    // 3. Typo tolerance ("jcket") still finds jackets via fuzzy fallback
    const typoRes = await request.get('/api/products?q=jcket');
    expect(typoRes.status()).toBe(200);
    const typo = await typoRes.json();
    expect(typo.total).toBeGreaterThanOrEqual(10);

    // 4. 6-bucket /api/products/suggest
    const emptySug = await (await request.get('/api/products/suggest?q=&lang=en')).json();
    expect(emptySug.queries.length).toBeGreaterThanOrEqual(4);

    const sneakerSug = await (await request.get('/api/products/suggest?q=sneakers&lang=en')).json();
    expect(sneakerSug.categories.some((c) => c.slug === 'sneakers')).toBe(true);
    expect(sneakerSug.products.length).toBeGreaterThanOrEqual(3);
    expect(sneakerSug.total).toBeGreaterThanOrEqual(20);
  });

  test('searching "hoodie" and "sneakers" in browser renders real results, query-scoped categories, and vendor fallback', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-ca/search?q=jacket');
    await expect(page.locator('h1')).toContainText('Results for “jacket”');
    await expect(page.locator('#sort-select')).toHaveValue('relevance');
    await expect(page.locator('.vd-card').first()).toBeVisible();

    await expect(page.locator('.bb-vendor-fallback')).toBeVisible();
    await expect(page.locator('.bb-vendor-fallback a[target="_blank"]').first()).toHaveAttribute('href', /^https:\/\//);

    await page.goto('/en-ca/search?q=sneakers');
    await expect(page.locator('h1')).toContainText('Results for “sneakers”');
    const firstCard = page.locator('.vd-card').first();
    await expect(firstCard).toBeVisible();
    await firstCard.click();
    await expect(page.locator('h1.vd-product__name')).toBeVisible();
    await expect(page.locator('.vd-offers')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Command Palette renders trending fashion queries, category shortcuts, and passes WCAG 2.2 AA', async ({ page, request }) => {
    await signInTestSession(page, request);
    await page.goto('/en-ca');
    await page.locator('main h1').waitFor({ state: 'visible' });

    await page.locator('.bb-cmd-trigger').click();
    const dialog = page.locator('.bb-cmdk-layer[role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.bb-cmdk__chips button')).toContainText(['heavyweight hoodie']);

    const input = dialog.locator('input[type="search"]');
    await input.fill('sneakers');
    await expect(dialog).toContainText('Sneakers');

    const cmdAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(cmdAudit.violations).toEqual([]);

    await dialog.locator('a[href="/en-ca/category/sneakers"]').first().click();
    await expect(page).toHaveURL(/\/en-ca\/category\/sneakers$/);
    await expect(page.locator('h1')).toContainText('Sneakers');
    await expect(page.locator('.vd-card').first()).toBeVisible();

    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => localStorage.setItem('bcd-theme-v2', t), theme);
      await page.goto('/en-ca/search?q=jacket');
      await page.locator('.vd-card').first().waitFor({ state: 'visible' });
      const searchAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
      expect(searchAudit.violations, `WCAG violations on /search [${theme}]`).toEqual([]);
    }
  });
});
