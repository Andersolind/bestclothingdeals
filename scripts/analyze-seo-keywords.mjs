#!/usr/bin/env node
/**
 * Online Keyword Analyzer for Best Clothing Deals.
 * Queries Google Suggest across all 6 supported locales (en-ca, fr-ca, en-us, en-gb, pt-pt, it-it)
 * for clothing, streetwear, outerwear & footwear deals and saves analysis to server/data/seo-keyword-analysis.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../server/data/seo-keyword-analysis.json');

const LOCALE_SEEDS = {
  'en-ca': { hl: 'en', gl: 'ca', seeds: ['clothing deals canada', 'streetwear sale canada', 'winter coat sale canada', 'sneakers sale canada', 'selvedge denim canada', 'reigning champ sale'] },
  'fr-ca': { hl: 'fr', gl: 'ca', seeds: ['rabais vetements canada', 'manteau hiver solde quebec', 'espadrilles en solde canada', 'coton ouate solde'] },
  'en-us': { hl: 'en', gl: 'us', seeds: ['clothing deals usa', 'streetwear sale online', 'sneaker deals usd', 'outerwear clearance usa'] },
  'en-gb': { hl: 'en', gl: 'gb', seeds: ['clothing deals uk', 'menswear sale uk', 'trainers sale uk', 'wool coat sale uk'] },
  'pt-pt': { hl: 'pt', gl: 'pt', seeds: ['promocoes roupa portugal', 'sapatilhas em promocao portugal', 'casacos saldos portugal'] },
  'it-it': { hl: 'it', gl: 'it', seeds: ['offerte abbigliamento italia', 'sneakers in offerta italia', 'maglioni cashmere saldi italia'] },
};

async function fetchGoogleSuggest(seed, hl, gl) {
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&gl=${gl}&q=${encodeURIComponent(seed)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.[1]) ? data[1].map(String) : [];
  } catch {
    return [];
  }
}

const out = { analyzedAt: new Date().toISOString(), byLocale: {} };
for (const [locale, cfg] of Object.entries(LOCALE_SEEDS)) {
  const suggestions = new Set();
  for (const seed of cfg.seeds) {
    const hits = await fetchGoogleSuggest(seed, cfg.hl, cfg.gl);
    hits.forEach((h) => suggestions.add(h.toLowerCase().trim()));
  }
  out.byLocale[locale] = [...suggestions];
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 2), 'utf8');
console.log(`[analyze-keywords] Saved online suggestions to ${path.relative(process.cwd(), OUT_PATH)}`);
