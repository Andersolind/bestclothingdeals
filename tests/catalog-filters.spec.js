import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function waitForDealsReady(page) {
  await page.locator('main h1').first().waitFor({ state: 'visible', timeout: 15_000 });
  await expect(page.locator('[data-page-loader]')).toHaveCount(0);
  await page.locator('.vd-card').first().waitFor({ state: 'visible', timeout: 15_000 });
}

test.describe('Instant Catalog & Home Filters (onchange + Active Filter Button)', () => {
  test('activates Filters button and filters catalog instantly on every onchange option', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-ca/deals');
    await waitForDealsReady(page);

    const filtersBtn = page.locator('.bb-m-filters-btn');
    const filtersHead = page.locator('.vd-filters__head');
    const countEl = page.locator('.vd-list-head__count');
    const initialCountText = (await countEl.textContent()) || '';

    await expect(filtersBtn).toBeVisible();
    await expect(filtersBtn).toHaveAttribute('data-filters-active', 'false');
    await expect(filtersBtn).not.toHaveClass(/is-active/);

    // 1. Toggle "On sale only"
    const saleRow = page.locator('.vd-switch-row', { hasText: 'On sale only' });
    await saleRow.click();
    await expect(saleRow).toHaveClass(/is-active/);
    await expect(filtersBtn).toHaveAttribute('data-filters-active', 'true');
    await expect(filtersBtn.locator('.bb-nav__pill')).toHaveText('1');
    await expect(filtersHead).toHaveClass(/is-active/);

    // 2. Toggle "In stock only"
    const inStockRow = page.locator('.vd-switch-row', { hasText: 'In stock only' });
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/products') && r.status() === 200),
      inStockRow.click(),
    ]);
    await expect(filtersBtn.locator('.bb-nav__pill')).toHaveText('2');

    // 3. Select first Brand facet checkbox -> cards match selected brand
    const brandSection = page.locator('.vd-filter', { has: page.locator('h2', { hasText: /^Brand$/ }) });
    const firstBrandRow = brandSection.locator('.vd-check').first();
    const firstBrandName = (await firstBrandRow.locator('span').first().textContent())?.trim() || '';
    await firstBrandRow.click();
    await expect(firstBrandRow).toHaveClass(/is-active/);
    await expect(filtersBtn.locator('.bb-nav__pill')).toHaveText('3');
    await expect(page.locator('[data-active-filters]')).toContainText(firstBrandName);

    // 4. Enter Min & Max price -> Apply becomes active & updates grid
    const priceSection = page.locator('.vd-filter', { has: page.locator('h2', { hasText: /Price/i }) });
    const minInput = priceSection.locator('input[type="number"]').nth(0);
    const maxInput = priceSection.locator('input[type="number"]').nth(1);
    const applyBtn = priceSection.locator('button[type="submit"]');

    await minInput.fill('30');
    await maxInput.fill('400');
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/products') && r.status() === 200),
      maxInput.dispatchEvent('change'),
    ]);

    await expect(applyBtn).toHaveAttribute('data-price-active', 'true');
    await expect(filtersBtn.locator('.bb-nav__pill')).toHaveText('4');
    await expect(page.locator('.vd-list__main')).not.toHaveAttribute('aria-busy', 'true');

    // 5. WCAG 2.2 AA audit in dark & light with active filters
    await page.evaluate(() => window.scrollTo(0, 0));
    const darkAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(darkAudit.violations, 'WCAG violations on /en-ca/deals [dark]').toEqual([]);

    await page.locator('header .bb-act-icon[aria-label*="light" i]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(250);
    await page.evaluate(() => window.scrollTo(0, 0));
    const lightAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(lightAudit.violations, 'WCAG violations on /en-ca/deals [light]').toEqual([]);

    // 6. Clear all
    await page.locator('.vd-filters__head .vd-filters__clear').click();
    await expect(filtersBtn).toHaveAttribute('data-filters-active', 'false');
    await expect(countEl).toHaveText(initialCountText);

    // 7. Country radio chip + Boutique checkbox
    const countrySection = page.locator('.vd-filter', { has: page.locator('h2', { hasText: /Shop country/i }) });
    const ukChip = countrySection.locator('label.vd-chip', { hasText: 'United Kingdom' });
    await ukChip.click();
    await expect(ukChip).toHaveClass(/is-active/);
    await expect(page.locator('.vd-card').first()).toBeVisible();

    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/products') && r.status() === 200),
      countrySection.locator('label.vd-chip', { hasText: 'All countries' }).click(),
    ]);
    await expect(filtersBtn).toHaveAttribute('data-filters-active', 'false');

    const shopSection = page.locator('.vd-filter', { has: page.locator('h2', { hasText: /Boutique/i }) });
    const firstShopRow = shopSection.locator('.vd-check').first();
    const firstShopName = (await firstShopRow.locator('span').first().textContent())?.trim() || '';
    await firstShopRow.click();
    await expect(firstShopRow).toHaveClass(/is-active/);
    await expect(page.locator('[data-active-filters]')).toContainText(firstShopName);

    expect(errors).toEqual([]);
  });

  test('mobile (390x844): full-screen Filters sheet has circular Close X, Search size, Gender, live count button, and WCAG 2.2 AA', async ({ page, request }) => {
    await signInTestSession(page, request);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en-ca/deals');
    await waitForDealsReady(page);

    const filtersBtn = page.locator('.bb-m-filters-btn');
    const panel = page.locator('#catalog-filters-panel');
    await expect(panel).toBeHidden();

    await filtersBtn.click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('.vd-drawer-close')).toBeVisible();

    const seeBtn = panel.locator('[data-see-products-btn]');
    await expect(seeBtn).toBeVisible();
    const initialSeeText = (await seeBtn.textContent()) || '';
    expect(initialSeeText).toMatch(/See \d+ items/);

    await panel.locator('[data-filter-gender] .vd-check', { hasText: 'Women' }).click();
    await expect(seeBtn).not.toHaveText(initialSeeText);

    const sizeSearchInput = panel.locator('[data-filter-size] input[type="search"]');
    await sizeSearchInput.fill('small');
    const smallRow = panel.locator('[data-filter-size] .vd-check', { hasText: 'Small (S)' });
    await expect(smallRow).toBeVisible();
    await smallRow.click();

    const sheetAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(sheetAudit.violations).toEqual([]);

    await seeBtn.click();
    await expect(panel).toBeHidden();
    await expect(filtersBtn).toHaveAttribute('data-filters-active', 'true');
    await expect(filtersBtn.locator('.bb-nav__pill')).toHaveText('2');
  });

  test('Gender and 12-tier Size ladder facets work via API', async ({ request }) => {
    const baseData = await (await request.get('/api/products?locale=en-ca&limit=8')).json();
    expect(baseData.facets.genders.map((g) => g.code)).toEqual(['male', 'female']);
    expect(baseData.facets.genders.find((g) => g.code === 'male')?.count).toBeGreaterThan(10);
    expect(baseData.facets.genders.find((g) => g.code === 'female')?.count).toBeGreaterThan(10);
    expect(baseData.facets.sizes.map((s) => s.code)).toEqual([
      'XXS', 'XS', 'XS/S', 'S', 'S/M', 'M', 'M/L', 'L', 'L/XL', 'XL', 'XL/XXL', 'XXL',
    ]);
    for (const code of ['XS', 'S', 'M', 'L', 'XL']) {
      expect(baseData.facets.sizes.find((s) => s.code === code)?.count, `Count for size ${code}`).toBeGreaterThan(10);
    }
  });
});
