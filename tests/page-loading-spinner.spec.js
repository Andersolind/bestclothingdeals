import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInTestSession } from './helpers/authSession.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('SSR Immediate First-Paint & Route Transitions (Next.js App Router)', () => {
  test('serves immediate SSR HTML across locales with zero blocking boot-loader overlay', async ({ request }) => {
    const routes = [
      { path: '/en-ca', lang: 'en-CA' },
      { path: '/fr-ca', lang: 'fr-CA' },
      { path: '/pt-pt', lang: 'pt-PT' },
      { path: '/it-it', lang: 'it-IT' },
      { path: '/en-ca/deals', lang: 'en-CA' },
      { path: '/en-ca/shops', lang: 'en-CA' },
      { path: '/en-ca/about', lang: 'en-CA' },
    ];

    for (const { path, lang } of routes) {
      const res = await request.get(path);
      expect(res.status(), `Status for ${path}`).toBe(200);
      const html = await res.text();
      expect(html).toContain(`lang="${lang}"`);
      expect(html).toContain('<h1');
      expect(html).toContain('<main');
      // Blocking SPA boot loader must be gone so LCP renders on first paint
      expect(html).not.toContain('id="bcd-boot-loader"');
    }
  });

  test('renders primary heading immediately without layout-blocking spinner and passes WCAG 2.2 AA in both themes', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const theme of ['dark', 'light']) {
      await page.addInitScript((t) => {
        window.localStorage.setItem('bcd-theme-v1', t);
      }, theme);

      await page.goto('/en-ca', { waitUntil: 'domcontentloaded' });

      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.locator('#bcd-boot-loader')).toHaveCount(0);
      await expect(page.locator('main#contenu')).not.toHaveAttribute('aria-busy', 'true');

      const audit = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
      expect(audit.violations, `WCAG violations on /en-ca [${theme}]`).toEqual([]);
    }

    expect(errors).toEqual([]);
  });

  test('navigates smoothly between App Router routes across locales without errors', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/en-ca');
    await page.locator('main h1').first().waitFor({ state: 'visible' });

    await page.locator('header .bb-nav a', { hasText: "Today's drops" }).click();
    await page.waitForURL('**/en-ca/todays-drops');
    await expect(page.locator('.vd-card').first()).toBeVisible();

    for (const loc of ['fr-ca', 'pt-pt', 'it-it']) {
      await page.goto(`/${loc}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.locator('#bcd-boot-loader')).toHaveCount(0);
    }

    expect(errors).toEqual([]);
  });

  test('respects prefers-reduced-motion cleanly without animation or console errors', async ({ page, request }) => {
    await signInTestSession(page, request);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en-ca/deals');
    await page.locator('.vd-card').first().waitFor({ state: 'visible' });
    await expect(page.locator('#bcd-boot-loader')).toHaveCount(0);
    await expect(page.locator('main#contenu')).not.toHaveAttribute('aria-busy', 'true');
    expect(errors).toEqual([]);
  });
});
