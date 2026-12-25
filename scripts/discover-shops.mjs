#!/usr/bin/env node
/**
 * CLI to discover clothing & footwear boutiques via OpenStreetMap Overpass API
 * by country/region/city and fingerprint each shop's e-commerce platform.
 *
 * Usage:
 *   npm run discover:shops -- --country CA --region ON --limit 25
 *   npm run discover:shops -- --country US --region NY --limit 25
 *   npm run discover:shops -- --country GB --city London --limit 25
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOPS } from '../server/src/db/seedData.js';
import { discoverShops } from '../server/src/services/shopDiscovery.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(__dirname, '../server/data/discovered-shops.json');

function parseArgs(argv) {
  const args = { country: 'CA', region: '', city: '', limit: 25 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--country' && argv[i + 1]) args.country = argv[++i];
    else if ((a === '--region' || a === '--province' || a === '--state') && argv[i + 1]) args.region = argv[++i];
    else if (a === '--city' && argv[i + 1]) args.city = argv[++i];
    else if (a === '--limit' && argv[i + 1]) args.limit = Number(argv[++i]) || 25;
  }
  return args;
}

const opts = parseArgs(process.argv.slice(2));
console.log(
  `[discover] Searching clothing boutiques in country=${opts.country}` +
    (opts.region ? ` region=${opts.region}` : '') +
    (opts.city ? ` city=${opts.city}` : '') +
    ` (limit=${opts.limit})...`
);

const result = await discoverShops({
  ...opts,
  existingShops: SHOPS,
  probePlatforms: true,
  onProgress: (shop) => {
    const badge = shop.ingestable ? '★ INGESTABLE' : shop.reachable ? '· reachable' : '✕ unreachable';
    console.log(
      `  ${badge.padEnd(13)} [${shop.platform.padEnd(14)}] ${shop.name} (${shop.city || shop.province || shop.country}) — ${shop.website}`
    );
  },
});

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2), 'utf8');

console.log('\n[discover] Summary:');
console.log(`  Total new shops checked: ${result.count}`);
console.log(`  Ready-to-ingest feeds:   ${result.ingestableCount}`);
console.log('  By platform:', result.byPlatform);
console.log(`  Saved report to ${path.relative(process.cwd(), OUT_FILE)}`);
