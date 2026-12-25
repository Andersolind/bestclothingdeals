import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { applyAndRecordPriceHistory } from '../server/src/services/priceHistoryTracker.js';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('Multi-Country Expansion, Multi-Platform Feeds & Locales (CA / US / UK / PT / IT)', () => {
  test('API serves 5-country boutiques, Shopify + WooCommerce feeds, location facets, and localized suggest hrefs', async ({ request }) => {
    const caShops = await (await request.get('/api/shops?country=CA')).json();
    const usShops = await (await request.get('/api/shops?country=US')).json();
    const gbShops = await (await request.get('/api/shops?country=GB')).json();
    const ptShops = await (await request.get('/api/shops?country=PT')).json();
    const itShops = await (await request.get('/api/shops?country=IT')).json();
    const allShops = await (await request.get('/api/shops?country=ALL')).json();

    expect(caShops.total).toBe(26);
    expect(usShops.total).toBeGreaterThanOrEqual(12);
    expect(gbShops.total).toBeGreaterThanOrEqual(10);
    expect(ptShops.total).toBeGreaterThanOrEqual(8);
    expect(itShops.total).toBeGreaterThanOrEqual(10);
    expect(allShops.total).toBe(caShops.total + usShops.total + gbShops.total + ptShops.total + itShops.total);
    expect(allShops.platforms).toEqual(expect.arrayContaining(['shopify', 'woocommerce']));

    for (const cc of ['CA', 'US', 'GB', 'PT', 'IT']) {
      const res = await request.get(`/api/products?country=${cc}&domesticOnly=1&limit=8`);
      expect(res.status()).toBe(200);
      const data = await res.json();
      expect(data.total, `Expected live domestic clothing products in ${cc}`).toBeGreaterThanOrEqual(10);
      expect(data.facets.countries.some((c) => c.code === cc)).toBe(true);
    }

    const usSug = await (await request.get('/api/products/suggest?q=hoodie&locale=en-us')).json();
    expect(usSug.categories.some((c) => c.href.startsWith('/en-us/'))).toBe(true);

    const gbSug = await (await request.get('/api/products/suggest?q=jacket&locale=en-gb')).json();
    expect(gbSug.categories.some((c) => c.href.startsWith('/en-gb/'))).toBe(true);

    const ptSug = await (await request.get('/api/products/suggest?q=sneakers&locale=pt-pt')).json();
    expect(ptSug.categories.some((c) => c.href.startsWith('/pt-pt/'))).toBe(true);

    const itSug = await (await request.get('/api/products/suggest?q=sneakers&locale=it-it')).json();
    expect(itSug.categories.some((c) => c.href.startsWith('/it-it/'))).toBe(true);
  });

  test('en-us, en-gb, pt-pt, and it-it locales render localized currency, SEO hreflang tags, boutiques, and pass WCAG 2.2 AA', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-us');
    await page.locator('main h1').waitFor({ state: 'visible' });
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/en-us');
    await expect(page.locator('link[rel="alternate"][hreflang="en-CA"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/en-ca');
    await expect(page.locator('link[rel="alternate"][hreflang="fr-CA"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/fr-ca');
    await expect(page.locator('link[rel="alternate"][hreflang="en-US"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/en-us');
    await expect(page.locator('link[rel="alternate"][hreflang="en-GB"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/en-gb');
    await expect(page.locator('link[rel="alternate"][hreflang="pt-PT"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/pt-pt');
    await expect(page.locator('link[rel="alternate"][hreflang="it-IT"]')).toHaveAttribute('href', 'https://bestclothingdeals.com/it-it');
    await expect(page.locator('.bb-header .bb-logo__sub')).toContainText('USD');

    const usHomeAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(usHomeAudit.violations).toEqual([]);

    await page.locator('.bb-header .vd-toggle button', { hasText: 'UK' }).click();
    await expect(page).toHaveURL(/\/en-gb$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
    await expect(page.locator('.bb-header .bb-logo__sub')).toContainText('GBP');
    await expect(page.locator('.vd-price__now').first()).toContainText('£');

    await page.locator('.bb-header .vd-toggle button', { hasText: 'PT' }).click();
    await expect(page).toHaveURL(/\/pt-pt$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT');
    await expect(page).toHaveTitle(/Portugal|Promoções|Moda/i);
    await expect(page.locator('.bb-header nav.bb-nav')).toContainText('Lojas');
    await expect(page.locator('.vd-price__now').first()).toContainText('€');

    const ptHomeAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(ptHomeAudit.violations).toEqual([]);

    await page.goto('/pt-pt/shops');
    await expect(page.locator('h1')).toContainText('Portugal');
    await expect(page.locator('main')).toContainText('ISTO.');
    await expect(page.locator('main')).toContainText('La Paz');

    await page.locator('.bb-header .vd-toggle button', { hasText: 'IT' }).click();
    await expect(page).toHaveURL(/\/it-it\/shops$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'it-IT');
    await expect(page.locator('h1')).toContainText('Italia');
    await expect(page.locator('main')).toContainText('Velasca');
    await expect(page.locator('main')).toContainText('Slam Jam');

    await page.goto('/it-it');
    await page.locator('main h1').waitFor({ state: 'visible' });
    await expect(page.locator('.vd-price__now').first()).toContainText('€');
    const itHomeAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(itHomeAudit.violations).toEqual([]);

    await page.goto('/it-it/faq');
    await expect(page.locator('h1')).toContainText('Domande frequenti');
    await page.goto('/pt-pt/faq');
    await expect(page.locator('h1')).toContainText('Perguntas frequentes');

    await page.goto('/en-gb/shops');
    await expect(page.locator('h1')).toContainText('UK');
    await expect(page.locator('main')).toContainText('Wax London');
    await expect(page.locator('main')).toContainText('Goodhood');

    await page.locator('.vd-chip', { hasText: /United States/ }).click();
    await expect(page.locator('main')).toContainText('Kith');
    await expect(page.locator('main')).toContainText('Bodega');

    await page.goto('/en-us/deals');
    await page.locator('.vd-card').first().waitFor({ state: 'visible' });
    await page.locator('.vd-switch-row', { hasText: 'Domestic shops only' }).click();
    await expect(page.locator('.vd-card').first()).toBeVisible();

    const usDealsAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(usDealsAudit.violations).toEqual([]);

    expect(errors).toEqual([]);
  });

  test('Nightly price history ledger detects genuine day-over-day price drops and new record lows', async () => {
    const day1Products = [
      {
        slug: '201234-reigning-champ-heavyweight-hoodie',
        brandName: 'Reigning Champ',
        name: { en: 'Heavyweight Fleece Pullover Hoodie' },
        bestPrice: 220,
        regularPrice: 260,
        discountPct: 15,
        countries: ['CA'],
        offers: [{ shopSlug: 'reigning-champ', price: 220 }],
      },
    ];
    const day1 = applyAndRecordPriceHistory(day1Products, {}, '2026-04-01');
    expect(day1.report.freshDropsCount).toBe(0);
    expect(day1.ledger['201234-reigning-champ-heavyweight-hoodie'].allTimeLow).toBe(220);

    const day2Products = [
      {
        ...day1Products[0],
        bestPrice: 165,
        discountPct: 37,
        offers: [{ shopSlug: 'reigning-champ', price: 165 }],
      },
    ];
    const day2 = applyAndRecordPriceHistory(day2Products, day1.ledger, '2026-04-02');
    expect(day2.report.freshDropsCount).toBe(1);
    expect(day2.report.newRecordLowsCount).toBe(1);
    expect(day2.products[0].isTodaysDrop).toBe(true);
    expect(day2.products[0].dailyDropDollars).toBe(55);
    expect(day2.products[0].dailyDropPct).toBe(25);
    expect(day2.products[0].allTimeLow).toBe(165);
    expect(day2.products[0].realPoints).toHaveLength(2);
  });

  test('sitemap.xml includes all 6 locales with hreflang alternates and SEO-friendly ASCII slugs', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const xml = await res.text();
    for (const loc of ['en-ca', 'fr-ca', 'en-us', 'en-gb', 'pt-pt', 'it-it']) {
      expect(xml).toContain(`<loc>https://bestclothingdeals.com/${loc}</loc>`);
    }
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThanOrEqual(500);
    const badSlugs = locs.filter((u) => !/^https:\/\/bestclothingdeals\.com\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/[a-z0-9-]+)*$/.test(u));
    expect(badSlugs).toEqual([]);
  });
});
