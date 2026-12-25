#!/usr/bin/env node
/**
 * Build-time HTML SEO prerenderer for Best Clothing Deals.
 *
 * Reads the Vite-compiled client/dist/index.html template and emits route-specific
 * static HTML files across all 6 locales with exact canonical, hreflang, Open Graph
 * (including product:* tags), Twitter Card (including twitter:url, twitter:image:alt,
 * and product labels), unified Schema.org JSON-LD @graph, and semantic <noscript>
 * deep-link fallbacks so Googlebot, Twitterbot, and social scrapers read every deep
 * link directly in the initial HTTP response without executing JavaScript.
 *
 * Also removes hardcoded homepage canonical/og:url/twitter:url from the fallback
 * SPA shell (client/dist/index.html) so un-prerendered routes never declare /en-ca
 * as their canonical before Vue hydrates.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_LOCALES, getMarket } from '../client/src/config/markets.js';
import { SITE_ORIGIN, SITE_NAME } from '../client/src/utils/seo.js';
import {
  loadSeoCatalog,
  buildRouteManifest,
  buildSeoPayloadForRoute,
} from './seo-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../client/dist');
const INDEX_PATH = path.join(DIST_DIR, 'index.html');

const SEO_START_MARKER = '<!-- SEO:START -->';
const SEO_END_MARKER = '<!-- SEO:END -->';
const PAGE_LD_MARKER = '<!-- PAGE_LD -->';
const NOSCRIPT_MARKER = '<!-- NOSCRIPT_SEO -->';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function serializeJsonLd(obj) {
  return JSON.stringify(obj)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function buildSeoHeadBlock(seo) {
  const lines = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    `<meta name="theme-color" content="#08090d" />`,
    `<meta name="geo.region" content="CA-ON" />`,
    `<meta name="geo.placename" content="Toronto, Ontario" />`,
    `<meta name="geo.position" content="43.6532;-79.3832" />`,
    `<meta name="ICBM" content="43.6532, -79.3832" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`,
  ];

  const alternateLocales =
    Array.isArray(seo.alternateLocales) && seo.alternateLocales.length
      ? seo.alternateLocales
      : SUPPORTED_LOCALES;
  const xDefaultUrl = seo.xDefaultUrl || `${SITE_ORIGIN}/en-ca${seo.suffix}`;

  for (const locCode of alternateLocales) {
    const m = getMarket(locCode);
    lines.push(
      `<link rel="alternate" hreflang="${escapeHtml(m.hreflang)}" href="${escapeHtml(`${SITE_ORIGIN}/${locCode}${seo.suffix}`)}" />`
    );
  }
  lines.push(
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(xDefaultUrl)}" />`
  );

  // Open Graph
  lines.push(`<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`);
  lines.push(`<meta property="og:type" content="${escapeHtml(seo.ogType)}" />`);
  lines.push(`<meta property="og:locale" content="${escapeHtml(seo.ogLocale)}" />`);
  for (const locCode of alternateLocales) {
    if (locCode === seo.locale) continue;
    lines.push(
      `<meta property="og:locale:alternate" content="${escapeHtml(getMarket(locCode).ogLocale)}" />`
    );
  }
  lines.push(`<meta property="og:title" content="${escapeHtml(seo.title)}" />`);
  lines.push(`<meta property="og:description" content="${escapeHtml(seo.description)}" />`);
  lines.push(`<meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}" />`);
  lines.push(`<meta property="og:image" content="${escapeHtml(seo.image)}" />`);
  lines.push(`<meta property="og:image:alt" content="${escapeHtml(seo.imageAlt)}" />`);

  if (seo.ogProduct && seo.ogType === 'product') {
    if (seo.ogProduct.amount != null) {
      lines.push(
        `<meta property="product:price:amount" content="${escapeHtml(seo.ogProduct.amount)}" />`
      );
    }
    if (seo.ogProduct.currency) {
      lines.push(
        `<meta property="product:price:currency" content="${escapeHtml(seo.ogProduct.currency)}" />`
      );
    }
    if (seo.ogProduct.availability) {
      lines.push(
        `<meta property="product:availability" content="${escapeHtml(seo.ogProduct.availability)}" />`
      );
    }
    if (seo.ogProduct.brand) {
      lines.push(
        `<meta property="product:brand" content="${escapeHtml(seo.ogProduct.brand)}" />`
      );
    }
    if (seo.ogProduct.sku) {
      lines.push(
        `<meta property="product:retailer_item_id" content="${escapeHtml(seo.ogProduct.sku)}" />`
      );
    }
  }

  // Twitter / X Card
  lines.push(`<meta name="twitter:card" content="summary_large_image" />`);
  lines.push(`<meta name="twitter:url" content="${escapeHtml(seo.canonicalUrl)}" />`);
  lines.push(`<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`);
  lines.push(`<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`);
  lines.push(`<meta name="twitter:image" content="${escapeHtml(seo.image)}" />`);
  lines.push(`<meta name="twitter:image:alt" content="${escapeHtml(seo.imageAlt)}" />`);

  if (Array.isArray(seo.twitterLabels)) {
    seo.twitterLabels.slice(0, 2).forEach((pair, idx) => {
      if (pair?.label && pair?.data) {
        lines.push(
          `<meta name="twitter:label${idx + 1}" content="${escapeHtml(pair.label)}" />`
        );
        lines.push(
          `<meta name="twitter:data${idx + 1}" content="${escapeHtml(pair.data)}" />`
        );
      }
    });
  }

  return lines.join('\n    ');
}

function buildNoscriptBlock(seo) {
  const seen = new Set();
  const links = [];
  for (const item of seo.noscriptLinks || []) {
    if (!item?.url || !item?.name || seen.has(item.url)) continue;
    seen.add(item.url);
    links.push(`<li><a href="${escapeHtml(item.url)}">${escapeHtml(item.name)}</a></li>`);
  }
  const navHtml = links.length ? `<nav aria-label="Deep links"><ul>${links.join('')}</ul></nav>` : '';
  return `<noscript><main><h1>${escapeHtml(seo.heading || seo.title)}</h1><p>${escapeHtml(seo.description)}</p>${navHtml}</main></noscript>`;
}

function renderHtmlFromTemplate(parts, seo) {
  const headLang = parts.beforeSeo.replace(
    /<html\s+lang="[^"]*"/i,
    `<html lang="${escapeHtml(seo.hreflang)}"`
  );
  const seoBlock = buildSeoHeadBlock(seo);
  const pageLdTag = seo.jsonLd
    ? `<script type="application/ld+json" id="bcd-page-ld">${serializeJsonLd(seo.jsonLd)}</script>`
    : '';
  const noscriptHtml = buildNoscriptBlock(seo);

  return (
    headLang +
    SEO_START_MARKER +
    '\n    ' +
    seoBlock +
    '\n    ' +
    SEO_END_MARKER +
    parts.betweenSeoAndPageLd +
    pageLdTag +
    parts.betweenPageLdAndNoscript +
    noscriptHtml +
    parts.afterNoscript
  );
}

function stripFallbackStaticCanonical(templateHtml) {
  return templateHtml
    .replace(/\s*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/gi, '')
    .replace(/\s*<link\s+rel="alternate"\s+hreflang="[^"]*"\s+href="[^"]*"\s*\/?>/gi, '')
    .replace(/\s*<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/gi, '')
    .replace(/\s*<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/gi, '');
}

function splitTemplate(templateHtml) {
  const seoStartIdx = templateHtml.indexOf(SEO_START_MARKER);
  const seoEndIdx = templateHtml.indexOf(SEO_END_MARKER);
  const pageLdIdx = templateHtml.indexOf(PAGE_LD_MARKER);
  const noscriptIdx = templateHtml.indexOf(NOSCRIPT_MARKER);

  if (seoStartIdx < 0 || seoEndIdx < 0 || pageLdIdx < 0 || noscriptIdx < 0) {
    throw new Error(
      'Missing SEO template markers in client/dist/index.html. Ensure client/index.html contains SEO:START, SEO:END, PAGE_LD, and NOSCRIPT_SEO.'
    );
  }

  return {
    beforeSeo: templateHtml.slice(0, seoStartIdx),
    betweenSeoAndPageLd: templateHtml.slice(seoEndIdx + SEO_END_MARKER.length, pageLdIdx),
    betweenPageLdAndNoscript: templateHtml.slice(pageLdIdx + PAGE_LD_MARKER.length, noscriptIdx),
    afterNoscript: templateHtml.slice(noscriptIdx + NOSCRIPT_MARKER.length),
  };
}

function main() {
  const startedAt = Date.now();
  if (!fs.existsSync(INDEX_PATH)) {
    throw new Error(`Built SPA entry not found at ${INDEX_PATH}. Run "npm --prefix client run build" first.`);
  }

  const templateHtml = fs.readFileSync(INDEX_PATH, 'utf8');
  const parts = splitTemplate(templateHtml);

  const catalog = loadSeoCatalog();
  const routes = buildRouteManifest(catalog);

  // Pre-create parent directories once to avoid redundant mkdirSync calls
  const ensuredDirs = new Set([DIST_DIR]);
  const ensureDir = (dirPath) => {
    if (ensuredDirs.has(dirPath)) return;
    fs.mkdirSync(dirPath, { recursive: true });
    ensuredDirs.add(dirPath);
  };

  let written = 0;

  for (const route of routes) {
    const targetLocales =
      Array.isArray(route.locales) && route.locales.length ? route.locales : SUPPORTED_LOCALES;
    for (const locale of targetLocales) {
      const seo = buildSeoPayloadForRoute(route, locale, catalog);
      const html = renderHtmlFromTemplate(parts, seo);
      const relOut = route.suffix ? `${locale}${route.suffix}.html` : `${locale}.html`;
      const outPath = path.join(DIST_DIR, relOut);
      ensureDir(path.dirname(outPath));
      fs.writeFileSync(outPath, html, 'utf8');
      written += 1;
    }
  }

  // Strip hardcoded /en-ca canonical/og:url/twitter:url from fallback SPA index.html
  // so un-prerendered dynamic routes never declare /en-ca as their canonical before hydration.
  const fallbackHtml = stripFallbackStaticCanonical(templateHtml);
  fs.writeFileSync(INDEX_PATH, fallbackHtml, 'utf8');

  const elapsedMs = Date.now() - startedAt;
  console.log(
    `[prerender-seo] Generated ${written} static HTML deep-link shells (${routes.length} routes × ${SUPPORTED_LOCALES.length} locales) in ${elapsedMs}ms`
  );
}

main();
