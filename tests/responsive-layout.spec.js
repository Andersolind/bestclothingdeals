import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: Math.round(document.documentElement.scrollWidth),
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: scrollWidth (${metrics.scrollWidth}) exceeded viewport (${metrics.innerWidth})`
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

test.describe('Responsive Layout Verification (Mobile, Tablet & Desktop)', () => {
  test('Mobile (360x800 & 390x844): zero overflow, crisp 2-row header, collapsible filters, and WCAG 2.2 AA', async ({ page, request }) => {
    await signInTestSession(page, request);
    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const slugs = (home.allCatalogPreview || []).slice(0, 2).map((p) => p.slug);
    const sampleSlug = home.dealOfTheMoment.slug;

    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript((s) => {
        localStorage.setItem('bcd-compare', JSON.stringify(s));
      }, slugs);

      const routes = [
        '/en-ca',
        '/pt-pt',
        '/en-ca/deals',
        `/en-ca/product/${sampleSlug}`,
        '/en-ca/shops',
        '/en-ca/brands',
        '/en-ca/builder',
        '/en-ca/compare',
        '/en-ca/alerts',
        '/en-ca/saved',
      ];

      for (const route of routes) {
        await page.goto(route);
        await page.locator('main h1').first().waitFor({ state: 'visible' });
        await assertNoHorizontalOverflow(page, `mobile-${width} ${route}`);
        const headerBox = await page.locator('.bb-header').boundingBox();
        expect(headerBox?.height, `mobile-${width} header height on ${route}`).toBeLessThanOrEqual(108);
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en-ca/deals');
    await page.locator('.vd-card').first().waitFor({ state: 'visible' });
    const filtersPanel = page.locator('#catalog-filters-panel');
    await expect(filtersPanel).toBeHidden();
    const filterBtn = page.locator('.bb-m-filters-btn');
    await expect(filterBtn).toBeVisible();
    await filterBtn.click();
    await expect(filtersPanel).toBeVisible();
    await assertNoHorizontalOverflow(page, 'mobile-390 /en-ca/deals (filters open)');
    await filtersPanel.locator('.vd-drawer-close').click();
    await expect(filtersPanel).toBeHidden();

    await page.locator('.bb-m-nav button', { hasText: 'Categories' }).click();
    await expect(page.locator('.vd-mega')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.vd-mega')).toHaveCount(0);

    await page.goto('/en-ca');
    await page.locator('main h1').waitFor({ state: 'visible' });
    const mobileHomeAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(mobileHomeAxe.violations).toEqual([]);
  });

  test('Tablet (768x1024 & 1024x768): single-row header, zero overflow across key routes', async ({ page, request }) => {
    await signInTestSession(page, request);
    const home = await (await request.get('/api/home?locale=en-ca')).json();
    const sampleSlug = home.dealOfTheMoment.slug;
    for (const vp of [
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of ['/en-ca', '/pt-pt', '/en-ca/deals', '/en-ca/builder', '/en-ca/compare', `/en-ca/product/${sampleSlug}`]) {
        await page.goto(route);
        await page.locator('main h1').first().waitFor({ state: 'visible' });
        await assertNoHorizontalOverflow(page, `tablet-${vp.width} ${route}`);
        const headerBox = await page.locator('.bb-header').boundingBox();
        expect(headerBox?.height, `tablet-${vp.width} header height on ${route}`).toBeLessThanOrEqual(76);
      }
      await expect(page.locator('.bb-m-nav')).toBeVisible();
    }
  });

  test('Desktop (1280x800 & 1440x900): full single-row header with zero overflow, sidebar always visible', async ({ page, request }) => {
    await signInTestSession(page, request);
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of ['/en-ca', '/pt-pt', '/it-it', '/en-ca/deals', '/en-ca/builder', '/en-ca/compare']) {
        await page.goto(route);
        await page.locator('main h1').first().waitFor({ state: 'visible' });
        await assertNoHorizontalOverflow(page, `desktop-${vp.width} ${route}`);
        const headerBox = await page.locator('.bb-header').boundingBox();
        expect(headerBox?.height, `desktop-${vp.width} header height on ${route}`).toBeLessThanOrEqual(76);
      }
      await page.goto('/en-ca/deals');
      await expect(page.locator('#catalog-filters-panel')).toBeVisible();
      await expect(page.locator('.bb-header .bb-nav')).toBeVisible();
    }
  });
});
