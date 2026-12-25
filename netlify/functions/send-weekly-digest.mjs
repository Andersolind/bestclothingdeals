/**
 * Netlify Scheduled Function: sends personalized Weekly Clothing Deals & Drops
 * digest emails every Monday at 13:00 UTC (8:00 AM EST / 9:00 AM EDT) via Resend.
 *
 * Reads subscribers & live catalog from Netlify Blobs (`best-clothing-deals`),
 * matches deals to each subscriber's followed categories, brands, shops, discount
 * threshold, and locale/currency, and persists updated delivery logs & run stats
 * back to Netlify Blobs.
 */

import { getStore } from '@netlify/blobs';
import { store } from '../../server/src/db/store.js';
import { runWeeklyDigestBatch } from '../../server/src/services/weeklyDigest.js';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_STATE_KEY = 'state';
const BLOB_CATALOG_KEY = 'live-catalog';

export const config = {
  schedule: '0 13 * * 1',
};

export default async function handler() {
  try {
    const blobStore = getStore(BLOB_STORE_NAME);
    const [savedState, liveCatalog] = await Promise.all([
      blobStore.get(BLOB_STATE_KEY, { type: 'json' }).catch(() => null),
      blobStore.get(BLOB_CATALOG_KEY, { type: 'json' }).catch(() => null),
    ]);

    if (liveCatalog) {
      store.applyLiveCatalog(liveCatalog);
    }
    if (savedState) {
      store.applyState(savedState);
    }

    const origin =
      String(process.env.SITE_ORIGIN || process.env.URL || 'https://bestclothingdeals.com')
        .trim()
        .replace(/\/+$/, '');

    const result = await runWeeklyDigestBatch({
      origin,
      triggeredBy: 'netlify-schedule',
      force: false,
    });

    if (store.isDirty) {
      await blobStore.setJSON(BLOB_STATE_KEY, store.state);
      store.isDirty = false;
    }

    console.log(
      `[send-weekly-digest] Weekly digest complete: sent=${result.run.sentCount}, skipped=${result.run.skippedCount}, failed=${result.run.failedCount}, total=${result.run.totalSubscribers}`
    );

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[send-weekly-digest] Failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
