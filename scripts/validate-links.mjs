#!/usr/bin/env node
/**
 * Validates every vendor deep link across all products (EN + FR) and shop integrity.
 * Usage:
 *   node scripts/validate-links.mjs
 *   node scripts/validate-links.mjs --product=<slug>
 *   node scripts/validate-links.mjs --offline
 */
import { store } from '../server/src/db/store.js';
import {
  normalizePublicUrl,
  validateVendorOfferLink,
} from '../server/src/services/linkValidator.js';

const args = process.argv.slice(2);
const offlineOnly = args.includes('--offline');
const productArg = args.find((a) => a.startsWith('--product='));
const productFilter = productArg ? productArg.slice('--product='.length).trim() : '';

async function run() {
  console.log('=== Best Clothing Deals — Deep Link & Catalog Integrity Validator ===');

  const structuralErrors = [];
  const shopCounts = new Map(store.shops.map((s) => [s.slug, 0]));

  for (const shop of store.shops) {
    if (shop.slug === 'best-clothing-deals') continue;
    const check = normalizePublicUrl(shop.website);
    if (!check.ok) {
      structuralErrors.push(`Shop "${shop.slug}" has invalid website: ${shop.website} (${check.error})`);
    }
    if (!shop.searchUrl || !/^https:\/\//i.test(shop.searchUrl)) {
      structuralErrors.push(`Shop "${shop.slug}" is missing a valid https:// searchUrl`);
    }
  }

  for (const p of store.products) {
    const offers = store.getEnrichedOffers(p);
    for (const o of offers) {
      if (!store.shopMap.has(o.shopSlug)) {
        structuralErrors.push(`Product "${p.slug}" references unknown shop "${o.shopSlug}"`);
        continue;
      }
      shopCounts.set(o.shopSlug, (shopCounts.get(o.shopSlug) || 0) + 1);
      if (o.shopSlug === 'best-clothing-deals') continue;
      if (!o.isDirectProductLink) {
        structuralErrors.push(`Offer ${p.slug} @ ${o.shopSlug} is missing a direct product deep link`);
      }
      const checkEn = normalizePublicUrl(o.productUrl);
      if (!checkEn.ok) {
        structuralErrors.push(`Offer ${p.slug} @ ${o.shopSlug} invalid EN url: ${o.productUrl}`);
      }
      if (o.productUrlFr && o.productUrlFr !== o.productUrl) {
        const checkFr = normalizePublicUrl(o.productUrlFr);
        if (!checkFr.ok) {
          structuralErrors.push(`Offer ${p.slug} @ ${o.shopSlug} invalid FR url: ${o.productUrlFr}`);
        }
      }
    }
  }

  if (structuralErrors.length) {
    console.error('\nSTRUCTURAL ERRORS:');
    structuralErrors.forEach((e) => console.error('  ✗', e));
    process.exit(1);
  }
  console.log(`✓ Structural checks passed (${store.shops.length} shops, ${store.products.length} products)`);

  if (offlineOnly) {
    console.log('✓ Offline validation complete.');
    return;
  }

  const products = productFilter
    ? store.products.filter((p) => p.slug === productFilter || String(p.id) === productFilter)
    : store.products.slice(0, 60);

  if (!products.length) {
    console.error(`No product found matching "${productFilter}"`);
    process.exit(1);
  }

  const jobs = [];
  for (const p of products) {
    for (const o of store.getEnrichedOffers(p)) {
      if (o.shopSlug === 'best-clothing-deals') continue;
      jobs.push({ productSlug: p.slug, shopSlug: o.shopSlug, lang: 'en', url: o.productUrl });
    }
  }

  console.log(`\nValidating ${jobs.length} live vendor deep links...`);

  const lastByHost = new Map();
  let verified = 0;
  let botProtected = 0;
  const fallbacks = [];
  const failures = [];

  for (const job of jobs) {
    const host = new URL(job.url).hostname;
    const prev = lastByHost.get(host) || 0;
    const wait = Math.max(0, prev + 650 - Date.now());
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));

    const res = await validateVendorOfferLink({
      productSlug: job.productSlug,
      shopSlug: job.shopSlug,
      lang: job.lang,
    });
    const d = res.data || {};
    if (d.httpStatus > 0) lastByHost.set(host, Date.now());
    const label = `${job.productSlug} @ ${job.shopSlug} [${job.lang.toUpperCase()}]`;

    if (d.valid && d.status === 'verified') {
      verified++;
      console.log(`  [PASS] ${label} -> HTTP ${d.httpStatus} | ${d.pageTitle?.slice(0, 75) || d.url}`);
    } else if (d.valid && d.status === 'bot_protected') {
      botProtected++;
      console.log(`  [WAF ] ${label} -> HTTP ${d.httpStatus} (bot-protected) | ${d.url}`);
    } else if (d.valid && d.status === 'fallback') {
      fallbacks.push({ ...job, ...d });
      console.warn(`  [WARN] ${label} -> FALLBACK USED (${d.originalReason}) -> ${d.url}`);
    } else {
      failures.push({ ...job, ...d });
      console.error(`  [FAIL] ${label} -> ${d.reason || d.error || 'Unknown error'} | ${job.url}`);
    }
  }

  console.log('\n=== SUMMARY ===');
  console.log(`Total checked:  ${jobs.length}`);
  console.log(`Verified (200): ${verified}`);
  console.log(`WAF-protected:  ${botProtected}`);
  console.log(`Fallbacks:      ${fallbacks.length}`);
  console.log(`Failures:       ${failures.length}`);

  if (failures.length > 0 || fallbacks.length > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
