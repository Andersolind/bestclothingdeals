#!/usr/bin/env node
/**
 * Generates a compliant multi-locale XML sitemap with hreflang alternates
 * at client/public/sitemap.xml from the shared SEO catalog manifest.
 * Every URL emitted here matches a build-time prerendered static HTML page.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN } from '../client/src/utils/seo.js';
import {
  SITEMAP_LOCALES,
  loadSeoCatalog,
  buildRouteManifest,
} from './seo-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../client/public/sitemap.xml');
const TODAY = new Date().toISOString().slice(0, 10);

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildEntry(
  suffix,
  { lastmod = TODAY, changefreq = 'daily', priority = '0.8', locales = null } = {}
) {
  const cleanSuffix = suffix ? (suffix.startsWith('/') ? suffix : `/${suffix}`) : '';
  const targetLocales =
    Array.isArray(locales) && locales.length
      ? SITEMAP_LOCALES.filter((l) => locales.includes(l.code))
      : SITEMAP_LOCALES;
  const xDefaultLoc = targetLocales.some((l) => l.code === 'en-ca')
    ? 'en-ca'
    : targetLocales[0]?.code || 'en-ca';
  const xDefaultUrl = `${SITE_ORIGIN}/${xDefaultLoc}${cleanSuffix}`;

  const alternates = [
    ...targetLocales.map(
      (loc) =>
        `    <xhtml:link rel="alternate" hreflang="${loc.hreflang}" href="${escapeXml(`${SITE_ORIGIN}/${loc.code}${cleanSuffix}`)}" />`
    ),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefaultUrl)}" />`,
  ].join('\n');

  return targetLocales.map(
    (loc) => `  <url>
    <loc>${escapeXml(`${SITE_ORIGIN}/${loc.code}${cleanSuffix}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
${alternates}
  </url>`
  );
}

const catalog = loadSeoCatalog();
const routes = buildRouteManifest(catalog, TODAY);
const urlBlocks = [];

for (const route of routes) {
  urlBlocks.push(...buildEntry(route.suffix, route));
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlBlocks.join('\n')}
</urlset>
`;

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, xml, 'utf8');
console.log(
  `[sitemap] Wrote ${urlBlocks.length} localized URLs (${routes.length} unique routes × ${SITEMAP_LOCALES.length} locales) to ${path.relative(process.cwd(), OUTPUT_PATH)}`
);
