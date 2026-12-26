/**
 * Netlify Scheduled Function: sends the Weekly Clothing Drops Roundup every
 * Monday at 13:30 UTC (staggered 30 min after the Daily Drops Newsletter to
 * avoid concurrent Netlify Blobs writes) for subscribers who chose `weekly`.
 */

import { getStore } from '@netlify/blobs';
import { store } from '../../server/src/db/store.js';
import { runDailyNewsletterBatch } from '../../server/src/services/dailyNewsletter.js';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_STATE_KEY = 'state';
const BLOB_CATALOG_KEY = 'live-catalog';

export const config = {
  schedule: '30 13 * * 1',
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
      triggeredBy: 'netlify-weekly-schedule',
      cadences: ['weekly'],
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
