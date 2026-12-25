/**
 * Netlify Scheduled Function (lightweight backup): refreshes live multi-platform
 * clothing catalog across CA, US, GB, PT, and IT into Netlify Blobs.
 * Primary full nightly scrape + 180-day price history ledger runs via
 * .github/workflows/nightly-deal-bot.yml.
 */
import { getStore } from '@netlify/blobs';
import { buildSeedProducts } from '../../server/src/db/seedData.js';
import { ingestMultiPlatformCatalog } from '../../server/src/services/multiPlatformIngester.js';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_CATALOG_KEY = 'live-catalog';

export const config = {
  schedule: '0 4 * * *',
};

export default async function handler() {
  try {
    const excludeSlugs = new Set(buildSeedProducts().map((p) => p.slug));
    const result = await ingestMultiPlatformCatalog({
      countries: ['CA', 'US', 'GB', 'PT', 'IT'],
      pagesPerShop: 2,
      maxProducts: 2400,
      excludeSlugs,
    });

    const blobStore = getStore(BLOB_STORE_NAME);
    await blobStore.setJSON(BLOB_CATALOG_KEY, {
      syncedAt: result.syncedAt,
      products: result.products,
    });

    console.log(
      `[sync-catalog] Saved ${result.count} live clothing products (${result.onSaleCount} on sale, ${result.multiShopCount} multi-shop, countries: ${JSON.stringify(result.countryCounts)})`
    );
    return new Response(
      JSON.stringify({
        ok: true,
        syncedAt: result.syncedAt,
        count: result.count,
        onSaleCount: result.onSaleCount,
        multiShopCount: result.multiShopCount,
        countryCounts: result.countryCounts,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[sync-catalog] Nightly catalog sync failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
