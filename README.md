# Best Clothing Deals (Next.js 15 + React 19 + Node.js)

A multi-shop international clothing, streetwear, outerwear, and footwear price tracker and deal aggregator branded for **Best Clothing Deals**, built with **Next.js 15 App Router**, **React 19**, **Server-Side Rendering (SSR)**, and **Node.js**.

## Highlights

- **Server-Side Rendered Next.js 15 App Router** with self-hosted `next/font/google` typography (`Barlow Condensed`, `Outfit`, `JetBrains Mono`), zero-FOUC theme hydration, zero-CLS layout architecture, per-route code splitting, dynamic `generateMetadata` (`canonical`, `hreflang`, `x-default`, Open Graph, Twitter Cards), and rich Schema.org JSON-LD (`ClothingStore`, `WebSite`, `Product`, `CollectionPage`, `FAQPage`, `WebApplication`, `BreadcrumbList`)
- **Multi-Country & Multi-Locale (`en-ca`, `fr-ca`, `en-us`, `en-gb`, `pt-pt`, `it-it`)** with localized currency formatting (`CAD`, `USD`, `GBP`, `EUR`), provincial/state/VAT-IVA tax math, domestic-only filters, and full `hreflang` SEO across Canada, the US, the UK, Portugal, and Italy
- **Unrestricted Browsing + Optional Daily Drops Newsletter** — every page on the site is completely open to browse without signing in; visitors can optionally subscribe at `/en-ca/daily-newsletter` (or `/en-ca/mailing-list`) to receive personalized daily clothing drops emails with exact dollar savings, 180-day record lows, sizes, and boutique shipping thresholds
- **Automated Nightly Clothing Deal Scraper Bot (`.github/workflows/nightly-deal-bot.yml`)** running every night at `04:00 UTC` via GitHub Actions, crawling **Shopify** and **WooCommerce** boutiques across all 5 countries, accumulating genuine day-over-day 180-day price history in `server/data/price-history.json`, generating `server/data/daily-drops-report.json`, and updating `public/sitemap.xml`
- **Full-Text Multilingual Fashion Search & 6-Bucket Command Palette (`Ctrl+K`)** with EN/FR/PT/IT stemming, apparel synonym expansion, typo tolerance, SKU/UPC lookup, query-scoped facets, and live retailer search fallback
- **Multi-Shop Comparison, Outfit Builder & 180-Day Price Telemetry Charts** with interactive hover tooltips, timeframe toggles (`30d` / `90d` / `180d`), shop curve toggles, free-shipping optimization, and an **"Is this a good price?" barometer**
- **2-Way Authentication (Netlify Functions + Netlify Blobs + Resend)** with scrypt password hashing, isolated short-lived `2fa_challenge` JWTs, Resend transactional emails containing both a 6-digit one-time code and a single-use one-click approval link, optional SMS fallback, HttpOnly JWT cookies, and an Admin Sign-Ups & Email Health Dashboard at `/en-ca/admin`

## Getting Started

```bash
# 1. Install dependencies
npm run install:all

# 2. Start Next.js development server (pages + /api/* route handlers on port 3000)
npm run dev
```

Open **http://localhost:3000/en-ca** (or **/fr-ca**, **/en-us**, **/en-gb**, **/pt-pt**, **/it-it**).

### Production Build & Start

```bash
npm run build
npm start
```

Next.js serves both SSR pages and `/api/*` route handlers on **http://localhost:3000**.

### Deep Link Validation & Playwright E2E Tests

```bash
# Validate every vendor deep link across all products (EN & FR)
npm run validate:links

# Run Playwright browser E2E + WCAG 2.2 AA + Responsive tests
npm run test:e2e
```

### Deploying to Netlify & Enabling Resend 2-Way Authentication

The repository is configured with `netlify.toml` for Next.js, a Netlify Function (`netlify/functions/api.mjs`) backed by **Netlify Blobs**, a scheduled catalog sync function (`netlify/functions/sync-catalog.mjs`), a scheduled **Daily Clothing Drops Newsletter** function (`netlify/functions/send-daily-newsletter.mjs`, running daily at `13:00 UTC`), a Monday weekly roundup (`netlify/functions/send-weekly-digest.mjs`), and an Edge Function (`netlify/edge-functions/anti-scrape.js`).

To activate live **2-way authentication emails with Resend** on Netlify:

1. Create a free API key at [resend.com/api-keys](https://resend.com/api-keys).
2. In **Netlify → Site configuration → Environment variables**, set:
   - `JWT_SECRET` — a 64-character random hex string (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `RESEND_API_KEY` — your Resend API key (`re_...`)
   - `RESEND_FROM_EMAIL` — `onboarding@resend.dev` for sandbox testing, or a verified domain address such as `auth@bestclothingdeals.com`
   - `MAILER_REPLY_TO` *(optional)* — reply-to address (e.g. `info@bestclothingdeals.ca`)
   - `RESEND_WEBHOOK_SECRET` — Resend Webhook signing secret (`whsec_...`) pointing to `https://bestclothingdeals.com/api/webhooks/resend`
   - `ADMIN_EMAILS` — comma-separated list of admin emails (e.g. `info@bestclothingdeals.ca`)
   - `SITE_ORIGIN` — your site URL (e.g. `https://bestclothingdeals.com`)
   - `NEXT_PUBLIC_GA4_MEASUREMENT_ID` and/or `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` *(optional)*
3. Redeploy your site.
