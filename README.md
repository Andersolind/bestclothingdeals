# Best Clothing Deals (Vue 3 + Node.js)

A multi-shop international clothing, streetwear, outerwear, and footwear price tracker and deal aggregator branded for **Best Clothing Deals**, built with **Vue 3**, **Vite**, **Pinia**, **Vue Router**, and **Node.js + Express**.

## Highlights

- **Multi-Country & Multi-Locale (`en-ca`, `fr-ca`, `en-us`, `en-gb`, `pt-pt`, `it-it`)** with localized currency formatting (`CAD`, `USD`, `GBP`, `EUR`), provincial/state/VAT-IVA tax math, domestic-only filters, and full `hreflang` SEO across Canada, the US, the UK, Portugal, and Italy
- **Automated Nightly Clothing Deal Scraper Bot (`.github/workflows/nightly-deal-bot.yml`)** running every night at `04:00 UTC` via GitHub Actions (with `workflow_dispatch` manual runs), crawling **Shopify** and **WooCommerce** boutiques across all 5 countries, accumulating genuine day-over-day 180-day price history in `server/data/price-history.json`, generating `server/data/daily-drops-report.json`, optionally posting top drops to Discord/Slack (`DISCORD_WEBHOOK_URL` / `SLACK_WEBHOOK_URL`), and pushing fresh snapshots to auto-deploy on Netlify
- **OpenStreetMap Boutique Discovery & Platform Detector (`npm run discover:shops`)** to discover and fingerprint new clothing & footwear shops by country (`CA`, `US`, `GB`, `PT`, `IT`), region, or city
- **Full-Text Multilingual Fashion Search & 6-Bucket Typeahead** with EN/FR/PT/IT stemming, apparel synonym expansion (`hoodie` ↔ `sweatshirt` ↔ `coton ouaté` ↔ `felpa`, `sneakers` ↔ `trainers` ↔ `baskets` ↔ `sapatilhas`), typo tolerance, SKU/UPC lookup, query-scoped facets, and live retailer search fallback
- **Fashion Editorial Telemetry Theme (Light & Dark)** featuring `Barlow Condensed`, `Outfit`, and `JetBrains Mono`, deal scores, Outfit Builder with free-shipping optimizer, and 180-day price telemetry charts
- **Multi-shop comparison & 180-day price history charts** with interactive hover tooltips, timeframe toggles (`30d` / `90d` / `180d`), shop curve toggles, and a **"Is this a good price?" barometer**
- **2-Way Authentication (Netlify Functions + Netlify Blobs + Resend)** with scrypt password hashing, isolated short-lived `2fa_challenge` JWTs, Resend transactional emails containing both a 6-digit one-time code and a single-use one-click approval link, optional SMS fallback, HttpOnly JWT cookies, and persistent Price Alerts stored in `server/data/state.json` (or Netlify Blobs in production)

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

### Deploying to Netlify & Enabling Resend 2-Way Authentication

The repository is pre-configured with `netlify.toml`, a Netlify Function (`netlify/functions/api.mjs`) backed by **Netlify Blobs**, a scheduled catalog sync function (`netlify/functions/sync-catalog.mjs`), a scheduled **Daily Clothing Drops Newsletter** function (`netlify/functions/send-daily-newsletter.mjs`, running every day at `13:00 UTC`) plus a Monday weekly roundup function (`netlify/functions/send-weekly-digest.mjs`, running Mondays at `13:30 UTC`), and an Edge Function (`netlify/edge-functions/anti-scrape.js`). Every page on the site is completely open and unrestricted to browse — sign-up is optional and only needed when a user wants to subscribe to the Daily Drops Newsletter or member account features.

To activate live **2-way authentication emails with Resend** on Netlify:

1. Create a free API key at [resend.com/api-keys](https://resend.com/api-keys).
2. In **Netlify → Site configuration → Environment variables**, set:
   - `JWT_SECRET` — a 64-character random hex string (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `RESEND_API_KEY` — your Resend API key (`re_...`)
   - `RESEND_FROM_EMAIL` — `onboarding@resend.dev` for immediate sandbox testing, or a verified domain address such as `auth@bestclothingdeals.com` once your domain DNS records (SPF, DKIM, DMARC) are verified in Resend
   - `MAILER_REPLY_TO` *(optional)* — reply-to address for user replies (e.g. `support@bestclothingdeals.com` or your Resend Inbound address)
   - `RESEND_WEBHOOK_SECRET` — Resend Webhook signing secret (`whsec_...`) after pointing a Resend Webhook to `https://bestclothingdeals.com/api/webhooks/resend` (subscribe to `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, `email.delivery_delayed`, and `email.received`)
   - `ADMIN_EMAILS` — comma-separated list of admin emails (e.g. `you@bestclothingdeals.com`) to unlock the **Admin Sign-Ups & Email Health Dashboard** at `/en-ca/admin`
   - `SITE_ORIGIN` — your site URL (e.g. `https://bestclothingdeals.com` or your `*.netlify.app` URL)
   - `VITE_GA4_MEASUREMENT_ID` and/or `VITE_PLAUSIBLE_DOMAIN` *(optional)* — enable third-party analytics tracking for `sign_up_started`, `sign_up`, `two_factor_verified`, `login`, and `newsletter_signup` events
3. Redeploy your site. Every new account sign-up requires **2-way email (or SMS) confirmation** before any `HttpOnly` JWT session cookie is issued: users receive a Resend email with both a **6-digit one-time code** (10-minute expiry, 5-attempt lockout) and a **one-click approval link** that also auto-unlocks the waiting browser tab while displaying live send & delivery status. Sign-up logs, CSV exports, Resend delivery/bounce/inbound logs, and a round-trip Send & Receive Test tool are available at `/en-ca/admin` for verified `ADMIN_EMAILS` accounts. All users, sign-up events, email delivery logs, and single-use OTP nonces persist automatically in **Netlify Blobs**.
