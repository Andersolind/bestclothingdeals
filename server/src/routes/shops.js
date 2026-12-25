import { store } from '../db/store.js';
import {
  validateVendorWebsiteSubmission,
  validateTrackedVendorShop,
} from '../services/linkValidator.js';
import { detectShopPlatform, discoverShops } from '../services/shopDiscovery.js';

export function listShops(query = {}) {
  const country = String(query.country || '').toUpperCase();
  const province = String(query.province || query.region || '').toUpperCase();
  const platform = String(query.platform || '').toLowerCase();

  const allWithCounts = store.shops.map((s) => {
    const matchingProducts = store.products.filter((p) =>
      p.offers.some((o) => o.shopSlug === s.slug)
    );
    const bestPriceWins = store.products.filter(
      (p) => p.offers[0]?.shopSlug === s.slug
    ).length;
    return {
      ...s,
      country: s.country || 'CA',
      currency: s.currency || 'CAD',
      shipsTo: s.shipsTo || [s.country || 'CA'],
      platform: s.platform || 'custom',
      dealCount: matchingProducts.length,
      bestPriceWins,
    };
  });

  const countryCounts = {};
  for (const s of allWithCounts) {
    countryCounts[s.country] = (countryCounts[s.country] || 0) + 1;
  }

  const countryScoped =
    !country || country === 'ALL'
      ? allWithCounts
      : allWithCounts.filter((s) => s.country === country);

  const shops = countryScoped
    .filter((s) => (!province || province === 'ALL' ? true : s.province === province))
    .filter((s) => (!platform || platform === 'all' ? true : s.platform === platform))
    .sort((a, b) => Number(b.partner) - Number(a.partner) || b.dealCount - a.dealCount);

  const provinces = [...new Set(countryScoped.map((s) => s.province).filter(Boolean))].sort();
  const countries = Object.keys(countryCounts).sort();
  const platforms = [...new Set(countryScoped.map((s) => s.platform).filter(Boolean))].sort();

  return {
    status: 200,
    data: {
      shops,
      provinces,
      countries,
      countryCounts,
      platforms,
      total: countryScoped.length,
      totalAllCountries: allWithCounts.length,
    },
  };
}

export function getShopDetail(slug) {
  const shop = store.shopMap.get(slug);
  if (!shop) {
    return { status: 404, data: { error: 'Shop not found' } };
  }
  const matchingProducts = store.products.filter((p) =>
    p.offers.some((o) => o.shopSlug === shop.slug)
  );
  const bestPriceWins = store.products.filter(
    (p) => p.offers[0]?.shopSlug === shop.slug
  ).length;
  return {
    status: 200,
    data: {
      ...shop,
      dealCount: matchingProducts.length,
      bestPriceWins,
    },
  };
}

export async function validateShop(slug) {
  return validateTrackedVendorShop(slug);
}

export async function discoverNearbyShops(query = {}) {
  const country = String(query.country || 'CA').toUpperCase();
  const region = String(query.region || query.province || '').toUpperCase();
  const city = String(query.city || '').trim();
  const limit = Math.min(20, Math.max(3, Number(query.limit || 10)));
  const result = await discoverShops({
    country,
    region,
    city,
    limit,
    existingShops: store.shops,
    probePlatforms: true,
  });
  return { status: 200, data: result };
}

export async function suggestShop(body = {}) {
  const name = String(body?.name || '').trim();
  const rawWebsite = String(body?.website || '').trim();
  if (!name || !rawWebsite) {
    return { status: 400, data: { error: 'Shop name and website are required' } };
  }

  const validation = await validateVendorWebsiteSubmission(rawWebsite, store.shops);
  if (!validation.valid) {
    return {
      status: validation.duplicate ? 409 : 422,
      data: {
        error: validation.error,
        field: 'website',
        validation,
      },
    };
  }

  // Automatically fingerprint e-commerce platform (Shopify / WooCommerce / Lightspeed / BigCommerce / Magento)
  const platformInfo = await detectShopPlatform(validation.finalUrl || validation.normalizedUrl || rawWebsite);

  try {
    const created = store.suggestShop({
      ...body,
      name,
      website: validation.normalizedUrl || rawWebsite,
      finalUrl: validation.finalUrl,
      verifiedHttpStatus: validation.httpStatus,
      country: body?.country || 'CA',
      platform: platformInfo.platform,
      ingestable: platformInfo.ingestable,
      searchUrl: platformInfo.searchUrl,
    });
    return {
      status: 201,
      data: {
        ok: true,
        suggestion: created,
        validation,
        platform: platformInfo,
      },
    };
  } catch (err) {
    return { status: 400, data: { error: err.message } };
  }
}
