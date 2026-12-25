# Best Clothing Deals (Vue 3 + Node.js)

A multi-shop international clothing, streetwear, outerwear, and footwear price tracker and deal aggregator branded for **Best Clothing Deals**, built with **Vue 3**, **Vite**, **Pinia**, **Vue Router**, and **Node.js + Express**.

## Highlights

- **Multi-Country & Multi-Locale (`en-ca`, `fr-ca`, `en-us`, `en-gb`, `pt-pt`, `it-it`)** with localized currency formatting (`CAD`, `USD`, `GBP`, `EUR`), provincial/state/VAT-IVA tax math, domestic-only filters, and full `hreflang` SEO across Canada, the US, the UK, Portugal, and Italy
- **Automated Nightly Clothing Deal Scraper Bot (`.github/workflows/nightly-deal-bot.yml`)** running every night at `04:00 UTC` via GitHub Actions (with `workflow_dispatch` manual runs), crawling **Shopify** and **WooCommerce** boutiques across all 5 countries, accumulating genuine day-over-day 180-day price history in `server/data/price-history.json`, generating `server/data/daily-drops-report.json`, optionally posting top drops to Discord/Slack (`DISCORD_WEBHOOK_URL` / `SLACK_WEBHOOK_URL`), and pushing fresh snapshots to auto-deploy on Netlify
- **OpenStreetMap Boutique Discovery & Platform Detector (`npm run discover:shops`)** to discover and fingerprint new clothing & footwear shops by country (`CA`, `US`, `GB`, `PT`, `IT`), region, or city
- **Full-Text Multilingual Fashion Search & 6-Bucket Typeahead** with EN/FR/PT/IT stemming, apparel synonym expansion (`hoodie` ↔ `sweatshirt` ↔ `coton ouaté` ↔ `felpa`, `sneakers` ↔ `trainers` ↔ `baskets` ↔ `sapatilhas`), typo tolerance, SKU/UPC lookup, query-scoped facets, and live retailer search fallback
- **Fashion Editorial Telemetry Theme (Light & Dark)** featuring `Barlow Condensed`, `Outfit`, and `JetBrains Mono`, deal scores, Outfit Builder with free-shipping optimizer, and 180-day price telemetry charts
- **Multi-shop comparison & 180-day price history charts** with interactive hover tooltips, timeframe toggles (`30d` / `90d` / `180d`), shop curve toggles, and a **"Is this a good price?" barometer**
- **JWT Sign-In Portal with Optional 2FA SMS & Free Mailer Adapters**, plus persistent Price Alerts & Nightly Scan simulator stored in `server/data/state.json` (or Netlify Blobs in production)

## Getting Started

```bash
# 1. Install dependencies (if not already installed)
npm run install:all

# 2. Start both the Node Express API (port 3001) and Vite Vue dev server (port 5173)
npm run dev
```

Open **http://localhost:5173/en-ca** (or **/fr-ca**, **/en-us**, **/en-gb**, **/pt-pt**, **/it-it**).

### Production Build & Single-Server Start

```bash
npm run build
npm start
```

Express serves both `/api/*` and the compiled Vue SPA on **http://localhost:3001**.

### Deep Link Validation & Playwright E2E Tests

```bash
# Validate every vendor deep link across all products (EN & FR)
npm run validate:links

# Run Playwright browser E2E + WCAG 2.2 AA accessibility tests
npm run test:e2e
```

### Deploying to Netlify

The repository is pre-configured with `netlify.toml`, a Netlify Function (`netlify/functions/api.mjs`) backed by **Netlify Blobs**, a scheduled sync function (`netlify/functions/sync-catalog.mjs`), and an Edge Function (`netlify/edge-functions/anti-scrape.js`).
