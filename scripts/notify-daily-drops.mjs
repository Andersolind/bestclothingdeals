#!/usr/bin/env node
/**
 * Formats the nightly scrape report for GitHub Actions Job Summary and
 * optionally dispatches fresh clothing price drops to Discord or Slack webhooks
 * when DISCORD_WEBHOOK_URL or SLACK_WEBHOOK_URL is configured.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const META_PATH = path.resolve(__dirname, '../server/data/live-catalog-meta.json');
const DROPS_PATH = path.resolve(__dirname, '../server/data/daily-drops-report.json');
const SITE_ORIGIN = 'https://bestclothingdeals.com';

const meta = fs.existsSync(META_PATH) ? JSON.parse(fs.readFileSync(META_PATH, 'utf8')) : null;
const report = fs.existsSync(DROPS_PATH) ? JSON.parse(fs.readFileSync(DROPS_PATH, 'utf8')) : null;

if (!meta) {
  console.log('[notify] No live-catalog-meta.json found; skipping.');
  process.exit(0);
}

const countrySummary = Object.entries(meta.countryCounts || {})
  .map(([cc, count]) => `**${cc}**: ${count}`)
  .join(' · ');

const platformSummary = Object.entries(meta.platformStats || {})
  .map(([plat, count]) => `${plat}: ${count}`)
  .join(' · ');

const topDropsLines = (report?.topFreshDrops || []).slice(0, 8).map(
  (d) =>
    `- **${d.brandName} ${d.name}** — dropped **-${d.dailyDropPct}%** ($${d.previousPrice} → $${d.bestPrice} CAD) · ${SITE_ORIGIN}/en-ca/product/${d.slug}`
);

const summaryMd = [
  `## Nightly Clothing Deal Sync (${meta.syncedAt})`,
  '',
  `- **Products indexed:** ${meta.count} (${meta.onSaleCount} on sale · ${meta.multiShopCount} multi-shop · ${meta.crossBorderCount || 0} cross-border)`,
  `- **Markets:** ${countrySummary}`,
  `- **Scrapers:** ${platformSummary}`,
  `- **Fresh day-over-day price drops:** ${report?.freshDropsCount || 0} · **New record lows:** ${report?.newRecordLowsCount || 0}`,
  '',
  ...(topDropsLines.length
    ? ['### Top Fresh Drops Today', ...topDropsLines]
    : ['_Baseline prices recorded; fresh day-over-day price drops will be detected on subsequent nightly runs._']),
].join('\n');

console.log(summaryMd);

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMd}\n`, 'utf8');
}

if (process.env.DISCORD_WEBHOOK_URL && topDropsLines.length) {
  try {
    await fetch(process.env.DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: `**Best Clothing Deals — Nightly Deal Drops (${report.date})**\n${topDropsLines.slice(0, 5).join('\n')}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    console.log('[notify] Posted drops to Discord webhook.');
  } catch (err) {
    console.warn('[notify] Discord webhook failed:', err.message);
  }
}

if (process.env.SLACK_WEBHOOK_URL && topDropsLines.length) {
  try {
    await fetch(process.env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `Best Clothing Deals — Nightly Deal Drops (${report.date})\n${topDropsLines.slice(0, 5).join('\n')}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    console.log('[notify] Posted drops to Slack webhook.');
  } catch (err) {
    console.warn('[notify] Slack webhook failed:', err.message);
  }
}
