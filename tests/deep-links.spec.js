import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { signInTestSession } from './helpers/authSession.js';

const STATE_FILE = path.resolve('server/data/state.json');
let originalStateSnapshot = null;

test.beforeAll(() => {
  if (fs.existsSync(STATE_FILE)) {
    originalStateSnapshot = fs.readFileSync(STATE_FILE, 'utf8');
  }
});

test.afterAll(() => {
  if (originalStateSnapshot !== null) {
    fs.writeFileSync(STATE_FILE, originalStateSnapshot, 'utf8');
  }
});

test.describe('Deep links & vendor validation flow', () => {
  test('Product page validates vendor deep links, closes popup on 404 failure, and supports verified fallback', async ({ page, request }) => {
    await signInTestSession(page, request);
    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const slug = home.dealOfTheMoment.slug;

    await page.goto(`/en-ca/product/${slug}`);
    await expect(page.locator('h1.vd-product__name')).toBeVisible();

    const firstOfferRow = page.locator('.vd-offers .vd-offer:not(.vd-offer--head)').first();
    const offerLink = firstOfferRow.locator('a[target="_blank"]').first();
    await expect(offerLink).toHaveAttribute('href', /^https:\/\//);

    // 1. Simulate failed vendor validation (HTTP 404) -> popup auto-closes
    await page.route('**/api/links/validate', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          valid: false,
          status: 'invalid',
          httpStatus: 404,
          shopName: 'Test Boutique',
          reason: 'Vendor page returned HTTP 404 (not found)',
          checkedAt: new Date().toISOString(),
        }),
      });
    });

    const [failedPopup] = await Promise.all([
      page.waitForEvent('popup'),
      offerLink.click(),
    ]);

    await expect.poll(() => failedPopup.isClosed(), { timeout: 10_000 }).toBe(true);
    await expect(firstOfferRow.locator('.vd-link-status--err')).toContainText('Link unavailable');
    await expect(page.locator('.vd-toast')).toContainText('HTTP 404');

    // 2. Simulate verified fallback redirect
    await page.unroute('**/api/links/validate');
    await page.route('**/api/links/validate', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          valid: true,
          status: 'fallback',
          httpStatus: 200,
          shopName: 'Test Boutique',
          url: 'https://bestclothingdeals.com/en-ca/deals',
          fallbackUsed: true,
          originalReason: 'Vendor page moved',
          checkedAt: new Date().toISOString(),
        }),
      });
    });

    const [fbPopup] = await Promise.all([
      page.waitForEvent('popup'),
      offerLink.click(),
    ]);
    await expect(firstOfferRow.locator('.vd-link-status--warn')).toContainText('Verified search');
    await fbPopup.close();
  });

  test('Shops directory lists 26 Canadian boutiques and guards invalid/duplicate submissions', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-ca/shops');
    await expect(page.locator('h1')).toContainText('Tracked Canadian clothing boutiques');
    await expect(page.locator('.vd-chip', { hasText: 'All provinces (26)' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Reigning Champ');
    await expect(page.locator('body')).toContainText('Kotn');

    await page.fill('#s-name', 'Local Test Boutique');
    await page.fill('#s-url', 'http://localhost:3001');
    await page.click('button[type="submit"]');
    await expect(page.locator('.vd-form-error')).toContainText('valid public website URL');

    await page.fill('#s-name', 'Kotn Duplicate');
    await page.fill('#s-url', 'https://kotn.com');
    const [dupRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/shops/suggest')),
      page.click('button[type="submit"]'),
    ]);
    expect(dupRes.status()).toBe(409);
    await expect(page.locator('.vd-form-error')).toContainText('already tracked');

    expect(errors).toEqual([]);
  });
});
