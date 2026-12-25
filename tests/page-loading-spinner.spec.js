import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('Page Loading Spinner (Initial DOM Load & SPA Route Transitions)', () => {
  test('embeds critical first-paint boot loader & noscript fallback in prerendered HTML across locales', async ({ request }) => {
    const routes = [
      '/en-ca',
      '/fr-ca',
      '/pt-pt',
      '/it-it',
      '/en-ca/deals',
      '/en-ca/shops',
      '/en-ca/about',
    ];

    for (const route of routes) {
      const res = await request.get(route);
      expect(res.status(), `Status for ${route}`).toBe(200);
      const html = await res.text();
      expect(html).toContain('id="bcd-boot-loader"');
      expect(html).toContain('data-page-loader="boot"');
      expect(html).toContain('role="status"');
      expect(html).toContain('#bcd-boot-loader {\n          display: none !important;');
    }
  });

  test('shows boot spinner until initial DOM & data finish loading, passes WCAG 2.2 AA while active, then removes it', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const theme of ['dark', 'light']) {
      let releaseRun;
      const runGate = new Promise((resolve) => {
        releaseRun = resolve;
      });
      await page.route(
        '**/api/home**',
        async (route) => {
          await runGate;
          await route.continue();
        },
        { times: 1 }
      );

      await page.addInitScript((t) => {
        window.localStorage.setItem('bcd-theme-v1', t);
      }, theme);

      await page.goto('/en-ca', { waitUntil: 'domcontentloaded' });

      const bootLoader = page.locator('#bcd-boot-loader');
      await expect(bootLoader).toBeVisible();
      await expect(bootLoader).toContainText('Loading page…');
      await expect(page.locator('main#contenu')).toHaveAttribute('aria-busy', 'true');

      const loadingAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
      expect(loadingAudit.violations, `WCAG violations while boot loader active [${theme}]`).toEqual([]);

      releaseRun();

      await page.locator('main h1').first().waitFor({ state: 'visible' });
      await expect(bootLoader).toHaveCount(0);
      await expect(page.locator('main#contenu')).not.toHaveAttribute('aria-busy', 'true');
    }

    expect(errors).toEqual([]);
  });

  test('displays localized route loading spinner on SPA transitions until target DOM is ready', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-ca');
    await page.locator('main h1').first().waitFor({ state: 'visible' });
    await expect(page.locator('[data-page-loader]')).toHaveCount(0);

    let releaseProducts;
    const productsGate = new Promise((resolve) => {
      releaseProducts = resolve;
    });
    await page.route(
      '**/api/products?**',
      async (route) => {
        await productsGate;
        await route.continue();
      },
      { times: 1 }
    );

    await page.locator('header .bb-nav a', { hasText: "Today's drops" }).click();

    const routeLoader = page.locator('[data-page-loader="route"]');
    await expect(routeLoader).toBeVisible();
    await expect(routeLoader).toContainText('Loading page…');
    await expect(page.locator('main#contenu')).toHaveAttribute('aria-busy', 'true');

    const routeLoaderAudit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(routeLoaderAudit.violations).toEqual([]);

    releaseProducts();

    await expect(routeLoader).toHaveCount(0);
    await expect(page.locator('main#contenu')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.vd-card').first()).toBeVisible();

    for (const { loc, expectedText } of [
      { loc: 'fr-ca', expectedText: 'Chargement de la page…' },
      { loc: 'pt-pt', expectedText: 'A carregar página…' },
      { loc: 'it-it', expectedText: 'Caricamento pagina…' },
    ]) {
      let releaseLoc;
      const locGate = new Promise((resolve) => {
        releaseLoc = resolve;
      });
      await page.route(
        '**/api/home**',
        async (route) => {
          await locGate;
          await route.continue();
        },
        { times: 1 }
      );

      await page.goto(`/${loc}`, { waitUntil: 'domcontentloaded' });
      const loader = page.locator('#bcd-boot-loader');
      await expect(loader).toBeVisible();
      await expect(loader).toContainText(expectedText);

      releaseLoc();
      await page.locator('main h1').first().waitFor({ state: 'visible' });
      await expect(loader).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test('respects prefers-reduced-motion and removes loader immediately without animation errors', async ({ page, request }) => {
    await signInTestSession(page, request);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en-ca/deals');
    await page.locator('.vd-card').first().waitFor({ state: 'visible' });
    await expect(page.locator('[data-page-loader]')).toHaveCount(0);
    await expect(page.locator('main#contenu')).not.toHaveAttribute('aria-busy', 'true');
  });
});
