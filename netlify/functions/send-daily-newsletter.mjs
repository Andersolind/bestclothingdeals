/**
 * Netlify Scheduled Function: sends the personalized Daily Clothing Drops
 * Newsletter every morning at 13:00 UTC (8:00 AM EST / 9:00 AM EDT) via Resend.
 *
 * Reads subscribers & live catalog from Netlify Blobs (`best-clothing-deals`),
 * builds detailed daily drop emails (prices, dollar savings, 180-day record
 * lows & range, Deal Score, boutique + shipping notes, available sizes & colors)
 * for all active `daily` and `drops_only` subscribers, and persists updated
 * delivery logs & run stats back to Netlify Blobs.
 */

import { getStore } from '@netlify/blobs';
import { store } from '../../server/src/db/store.js';
import { runDailyNewsletterBatch } from '../../server/src/services/dailyNewsletter.js';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_STATE_KEY = 'state';
const BLOB_CATALOG_KEY = 'live-catalog';

export const config = {
  schedule: '0 13 * * *',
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

    const result = await runDailyNewsletterBatch({
      origin,
      triggeredBy: 'netlify-daily-schedule',
      cadences: ['daily', 'drops_only'],
      force: false,
    });

    if (store.isDirty) {
      await blobStore.setJSON(BLOB_STATE_KEY, store.state);
      store.isDirty = false;
    }

    console.log(
      `[send-daily-newsletter] Daily newsletter complete: sent=${result.run.sentCount}, skipped=${result.run.skippedCount}, failed=${result.run.failedCount}, total=${result.run.totalSubscribers}`
    );

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[send-daily-newsletter] Failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
