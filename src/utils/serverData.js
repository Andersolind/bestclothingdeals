/**
 * Server-side data helpers for Next.js App Router Server Components.
 * Reads directly from the in-memory store (synced with Netlify Blobs on Netlify)
 * so SSR pages render immediately with zero client-side API waterfalls.
 */

import { getHome } from '../../server/src/routes/home.js';
import { listProducts, getProductDetail } from '../../server/src/routes/products.js';
import { listBrands, getBrandDetail } from '../../server/src/routes/brands.js';
import { listShops, getShopDetail } from '../../server/src/routes/shops.js';
import { listAlerts } from '../../server/src/routes/alerts.js';
import { getSaved } from '../../server/src/routes/saved.js';
import { getNewsletterPreferences } from '../../server/src/routes/newsletter.js';

export function getServerShellBootstrap(locale = 'en-ca') {
  const { data } = getHome({ locale });
  return {
    categories: data.categories || [],
    tickerDrops: data.tickerDrops || [],
    stats: data.stats || {},
    alertsCount: data.alertsCount || 0,
    triggeredAlertsCount: data.triggeredAlertsCount || 0,
    followedBrands: data.followedBrands || [],
    savedSlugs: data.savedSlugs || [],
  };
}

export function getServerHomeData(locale = 'en-ca') {
  return getHome({ locale }).data;
}

export function getServerProductsData(query = {}) {
  return listProducts(query).data;
}

export function getServerProductDetail(slug, locale = 'en-ca') {
  const res = getProductDetail(slug, { locale });
  return res.status === 200 ? res.data : null;
}

export function getServerBrandsData() {
  return listBrands().data;
}

export function getServerBrandDetail(slug) {
  const res = getBrandDetail(slug);
  return res.status === 200 ? res.data : null;
}

export function getServerShopsData(query = {}) {
  return listShops(query).data;
}

export function getServerShopDetail(slug) {
  const res = getShopDetail(slug);
  return res.status === 200 ? res.data : null;
}

export function getServerAlertsData() {
  return listAlerts().data;
}

export function getServerSavedData() {
  return getSaved().data;
}

export function getServerNewsletterData(locale = 'en-ca') {
  const res = getNewsletterPreferences({ query: { locale } });
  return res.status === 200 ? res.data : null;
}
