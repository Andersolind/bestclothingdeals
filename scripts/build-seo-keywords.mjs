#!/usr/bin/env node
/**
 * Audits Best Clothing Deals' curated SEO keyword taxonomy (server/src/config/seoKeywords.js)
 * and writes an auditable summary report to server/data/seo-keywords-report.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEO_KEYWORDS, SEO_KEYWORDS_META } from '../server/src/config/seoKeywords.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_REPORT_PATH = path.resolve(__dirname, '../server/data/seo-keywords-report.json');

const byLocale = {};
const byIntent = {};
const byTargetType = {};

for (const k of SEO_KEYWORDS) {
  byLocale[k.locale] = (byLocale[k.locale] || 0) + 1;
  byIntent[k.intent] = (byIntent[k.intent] || 0) + 1;
  byTargetType[k.targetType] = (byTargetType[k.targetType] || 0) + 1;
}

const report = {
  generatedAt: new Date().toISOString(),
  meta: SEO_KEYWORDS_META,
  totalUniqueKeywords: SEO_KEYWORDS.length,
  byLocale,
  byIntent,
  byTargetType,
};

fs.mkdirSync(path.dirname(OUT_REPORT_PATH), { recursive: true });
fs.writeFileSync(OUT_REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
console.log(`[build-keywords] Wrote keyword report (${SEO_KEYWORDS.length} keywords) to ${path.relative(process.cwd(), OUT_REPORT_PATH)}`);
