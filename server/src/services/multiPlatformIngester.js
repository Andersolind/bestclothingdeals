/**
 * Unified Multi-Platform & Multi-Country Clothing Catalog Ingester.
 * Orchestrates Shopify and WooCommerce adapters across Canada (CA/CAD),
 * United States (US/USD), United Kingdom (GB/GBP), Portugal (PT/EUR), and Italy (IT/EUR).
 * Merges identical styles across boutiques via GTIN/UPC barcodes and canonical keys
 * while preserving each offer's native currency & exact pricing.
 */

import { SHOPS } from '../db/seedData.js';
import { toCad } from '../config/markets.js';
import {
  slugify,
  normalizeBrand,
  classifyClothingProduct,
  buildCanonicalKey,
} from './catalogClassifier.js';
import { crawlShopifyShop } from './shopifyIngester.js';
import { crawlWooCommerceShop } from './woocommerceIngester.js';

const INGESTABLE_PLATFORMS = new Set(['shopify', 'woocommerce']);

function stableIdFromKey(key) {
  let hash = 2166136261;
  const str = String(key || '');
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 200000 + ((hash >>> 0) % 700000);
}

const HIGH_VALUE_SUBCATEGORIES = new Set([
  'jackets-and-coats',
  'parkas-and-puffers',
  'rain-and-wind-shells',
  'vests-and-gilets',
  'blazers-and-trench',
  'hoodies-and-sweatshirts',
  'sweaters-and-cardigans',
  'shirts-and-overshirts',
  'jeans-and-denim',
  'pants-and-chinos',
  'dresses',
  'sneakers',
  'boots',
  'loafers-and-heels',
  'heavyweight-fleece',
  'workwear-and-utility',
  'totes-and-crossbody',
]);

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#8217;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function crawlShopByPlatform(shop, { pagesPerShop = 2 } = {}) {
  const work = (() => {
    switch (shop.platform) {
      case 'shopify':
        return crawlShopifyShop(shop, { pagesPerShop });
      case 'woocommerce':
        return crawlWooCommerceShop(shop, { pagesPerShop: Math.min(2, pagesPerShop) });
      default:
        return Promise.resolve([]);
    }
  })();
  return Promise.race([
    work.catch(() => []),
    new Promise((resolve) => setTimeout(() => resolve([]), 40_000)),
  ]);
}

export async function ingestMultiPlatformCatalog({
  countries = ['CA', 'US', 'GB', 'PT', 'IT'],
  pagesPerShop = 2,
  maxProducts = 2600,
  excludeSlugs = new Set(),
  onProgress = null,
} = {}) {
  const countrySet = new Set(countries.map((c) => String(c).toUpperCase()));
  const targetShops = SHOPS.filter(
    (s) =>
      s.website &&
      INGESTABLE_PLATFORMS.has(s.platform) &&
      countrySet.has(String(s.country || 'CA').toUpperCase())
  );

  const merged = new Map();
  const gtinToKey = new Map();
  const shopStats = {};
  const platformStats = { shopify: 0, woocommerce: 0 };

  const processResults = (results) => {
    for (const { shop, items } of results) {
      for (const item of items) {
        if (!item?.url || !/^https:\/\//i.test(item.url)) continue;
        if (!item?.image || !/^https:\/\//i.test(item.image)) continue;
        const brand = normalizeBrand(item.vendor, item.title);
        const { categorySlug, subCategorySlug } = classifyClothingProduct(item);
        const currency = String(item.currency || shop.currency || 'CAD').toUpperCase();
        const priceCad = toCad(item.bestPrice, currency);
        const regularCad = Math.max(priceCad, toCad(item.regularPrice, currency));
        if (!priceCad || priceCad < 8) continue;

        const gtin = String(item.gtin || '').replace(/\D/g, '');
        const hasValidGtin = gtin.length >= 11 && gtin.length <= 14;
        const modelKey = buildCanonicalKey(brand.slug, item.title, subCategorySlug);

        const canonicalKey = (hasValidGtin && gtinToKey.get(gtin)) || modelKey;
        const existing = merged.get(canonicalKey);

        const existingMinCad = existing
          ? Math.min(...existing.offers.map((o) => o.price))
          : 0;
        const priceRatioOk =
          !existing ||
          Math.max(existingMinCad, priceCad) / Math.max(1, Math.min(existingMinCad, priceCad)) <= 2.4;

        const targetKey = existing && !priceRatioOk ? `${canonicalKey}::${shop.slug}` : canonicalKey;
        if (hasValidGtin && !gtinToKey.has(gtin)) {
          gtinToKey.set(gtin, targetKey);
        }

        const offer = {
          shopSlug: shop.slug,
          country: shop.country || 'CA',
          currency,
          nativePrice: item.bestPrice,
          nativeRegularPrice: item.regularPrice,
          price: priceCad,
          regularPrice: regularCad,
          inStock: item.inStock,
          checkedAgo: 'today',
          url: item.url,
        };

        const targetEntry = merged.get(targetKey);
        if (targetEntry) {
          const idx = targetEntry.offers.findIndex((o) => o.shopSlug === shop.slug);
          if (idx === -1) {
            targetEntry.offers.push(offer);
          } else if (
            (offer.inStock && !targetEntry.offers[idx].inStock) ||
            (offer.inStock === targetEntry.offers[idx].inStock &&
              offer.price < targetEntry.offers[idx].price)
          ) {
            targetEntry.offers[idx] = offer;
          }
          if (!targetEntry.sizes.length && item.sizes?.length) targetEntry.sizes = item.sizes;
          if (!targetEntry.colors.length && item.colors?.length) targetEntry.colors = item.colors;
          if (!targetEntry.sku && item.sku) targetEntry.sku = item.sku;
          if (!targetEntry.upc && hasValidGtin) targetEntry.upc = gtin;
        } else {
          const cleanSummary = stripHtml(item.body_html).slice(0, 170);
          const fallbackSummaryEn = `${brand.name} ${item.title} tracked live across independent clothing & footwear boutiques.`;
          const fallbackSummaryFr = `${brand.name} ${item.title} suivi en direct dans les boutiques mode partenaires.`;
          merged.set(targetKey, {
            canonicalKey: targetKey,
            brandSlug: brand.slug,
            brandName: brand.name,
            brandCountry: brand.country,
            categorySlug,
            subCategorySlug,
            titleEn: item.title,
            titleFr: item.title,
            summaryEn: cleanSummary || fallbackSummaryEn,
            summaryFr: cleanSummary || fallbackSummaryFr,
            image: item.image,
            sku: item.sku || slugify(item.handle).slice(0, 18).toUpperCase(),
            upc: hasValidGtin ? gtin : '',
            sizes: item.sizes || [],
            colors: item.colors || [],
            offers: [offer],
          });
        }
      }
    }
  };

  const crawlOne = async (shop) => {
    const items = await crawlShopByPlatform(shop, { pagesPerShop });
    shopStats[shop.slug] = {
      count: items.length,
      country: shop.country,
      platform: shop.platform,
    };
    platformStats[shop.platform] = (platformStats[shop.platform] || 0) + items.length;
    if (onProgress) onProgress(shop, items.length);
    return { shop, items };
  };

  // Round-robin interleave shops across countries so every market gets fair early coverage
  const byCountryQueues = new Map();
  for (const s of targetShops) {
    const cc = String(s.country || 'CA').toUpperCase();
    if (!byCountryQueues.has(cc)) byCountryQueues.set(cc, []);
    byCountryQueues.get(cc).push(s);
  }
  const orderedShops = [];
  let more = true;
  while (more) {
    more = false;
    for (const q of byCountryQueues.values()) {
      if (q.length) {
        orderedShops.push(q.shift());
        more = true;
      }
    }
  }

  const concurrency = 4;
  for (let i = 0; i < orderedShops.length; i += concurrency) {
    const batch = orderedShops.slice(i, i + concurrency);
    const results = await Promise.all(batch.map(crawlOne));
    processResults(results);
    if (i + concurrency < orderedShops.length) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  const finalized = [];
  const usedSlugs = new Set(excludeSlugs);
  const usedIds = new Set();

  for (const entry of merged.values()) {
    entry.offers.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price);
    const bestOffer = entry.offers[0];
    if (!bestOffer) continue;

    const bestPrice = bestOffer.price;
    const regularPrice = Math.max(
      bestOffer.regularPrice,
      ...entry.offers.map((o) => o.regularPrice || o.price)
    );
    const discountPct =
      regularPrice > bestPrice ? Math.round(((regularPrice - bestPrice) / regularPrice) * 100) : 0;
    const inStock = entry.offers.some((o) => o.inStock);
    const offerCountries = [...new Set(entry.offers.map((o) => o.country || 'CA'))];

    const baseSlug = slugify(`${entry.brandSlug}-${entry.titleEn}`).slice(0, 62);
    if (!baseSlug) continue;
    let id = stableIdFromKey(entry.canonicalKey);
    while (usedIds.has(id) || usedSlugs.has(`${id}-${baseSlug}`)) {
      id += 1;
    }
    const slug = `${id}-${baseSlug}`;
    usedIds.add(id);
    usedSlugs.add(slug);

    const keepScore =
      (entry.offers.length > 1 ? 120 + entry.offers.length * 25 : 0) +
      (offerCountries.length > 1 ? 45 : 0) +
      (discountPct > 0 ? 75 + discountPct : 0) +
      (inStock ? 35 : 0) +
      (entry.sizes.length ? 15 : 0) +
      (HIGH_VALUE_SUBCATEGORIES.has(entry.subCategorySlug) ? 40 : 0);

    finalized.push({
      keepScore,
      countries: offerCountries,
      record: {
        id,
        slug,
        sku: entry.sku,
        upc: entry.upc,
        brandSlug: entry.brandSlug,
        brandName: entry.brandName,
        brandCountry: entry.brandCountry,
        categorySlug: entry.categorySlug,
        subCategorySlug: entry.subCategorySlug,
        name: { en: entry.titleEn, fr: entry.titleFr },
        summary: { en: entry.summaryEn, fr: entry.summaryFr },
        image: entry.image,
        regularPrice,
        bestPrice,
        discountPct,
        inStock,
        countries: offerCountries,
        sizes: entry.sizes,
        colors: entry.colors,
        offers: entry.offers,
      },
    });
  }

  finalized.sort((a, b) => b.keepScore - a.keepScore || b.record.discountPct - a.record.discountPct);
  const selectedSet = new Set();
  const selected = [];

  const minPerCountry = Math.min(420, Math.floor(maxProducts / Math.max(1, countries.length + 0.4)));
  for (const cc of countries) {
    let taken = 0;
    for (const f of finalized) {
      if (taken >= minPerCountry) break;
      if (selectedSet.has(f.record.slug)) continue;
      if (f.countries.includes(cc)) {
        selectedSet.add(f.record.slug);
        selected.push(f.record);
        taken += 1;
      }
    }
  }
  for (const f of finalized) {
    if (selected.length >= maxProducts) break;
    if (selectedSet.has(f.record.slug)) continue;
    selectedSet.add(f.record.slug);
    selected.push(f.record);
  }

  const categoryCounts = {};
  const subCategoryCounts = {};
  const countryCounts = {};
  let multiShopCount = 0;
  let crossBorderCount = 0;
  let onSaleCount = 0;

  for (const p of selected) {
    categoryCounts[p.categorySlug] = (categoryCounts[p.categorySlug] || 0) + 1;
    subCategoryCounts[p.subCategorySlug] = (subCategoryCounts[p.subCategorySlug] || 0) + 1;
    for (const cc of p.countries) {
      countryCounts[cc] = (countryCounts[cc] || 0) + 1;
    }
    if (p.offers.length > 1) multiShopCount += 1;
    if (p.countries.length > 1) crossBorderCount += 1;
    if (p.discountPct > 0) onSaleCount += 1;
  }

  return {
    syncedAt: new Date().toISOString(),
    totalScannedUnique: finalized.length,
    count: selected.length,
    multiShopCount,
    crossBorderCount,
    onSaleCount,
    countryCounts,
    platformStats,
    shopStats,
    categoryCounts,
    subCategoryCounts,
    products: selected,
  };
}
