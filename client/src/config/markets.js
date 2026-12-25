/**
 * Client-side multi-country / multi-locale market configuration for Best Clothing Deals.
 * Matches server/src/config/markets.js for en-ca, fr-ca, en-us, en-gb, pt-pt, and it-it.
 */

export const SUPPORTED_LOCALES = ['en-ca', 'fr-ca', 'en-us', 'en-gb', 'pt-pt', 'it-it'];

export const FX_TO_CAD = {
  CAD: 1,
  USD: 1.38,
  GBP: 1.76,
  EUR: 1.49,
  AUD: 0.90,
};

export const MARKETS = {
  'en-ca': {
    locale: 'en-ca',
    lang: 'en',
    country: 'CA',
    countryName: { en: 'Canada', fr: 'Canada' },
    currency: 'CAD',
    currencySymbol: '$',
    hreflang: 'en-CA',
    ogLocale: 'en_CA',
    shortLabel: 'EN',
    radarSub: 'CANADA FASHION RADAR // CAD',
    heroLocation: 'TORONTO · VANCOUVER · MONTREAL · CAD',
    defaultRegion: 'ON',
    taxIncluded: false,
    regions: {
      ON: { label: 'ON (13%)', rate: 0.13 },
      QC: { label: 'QC (14.975%)', rate: 0.14975 },
      BC: { label: 'BC (12%)', rate: 0.12 },
      AB: { label: 'AB (5%)', rate: 0.05 },
      NS: { label: 'NS (14%)', rate: 0.14 },
      MB: { label: 'MB (12%)', rate: 0.12 },
      SK: { label: 'SK (11%)', rate: 0.11 },
      NB: { label: 'NB (15%)', rate: 0.15 },
    },
  },
  'fr-ca': {
    locale: 'fr-ca',
    lang: 'fr',
    country: 'CA',
    countryName: { en: 'Canada', fr: 'Canada' },
    currency: 'CAD',
    currencySymbol: '$',
    hreflang: 'fr-CA',
    ogLocale: 'fr_CA',
    shortLabel: 'FR',
    radarSub: 'RADAR MODE CANADA // CAD',
    heroLocation: 'MONTRÉAL · TORONTO · VANCOUVER · CAD',
    defaultRegion: 'QC',
    taxIncluded: false,
    regions: {
      QC: { label: 'QC (14,975 %)', rate: 0.14975 },
      ON: { label: 'ON (13 %)', rate: 0.13 },
      BC: { label: 'BC (12 %)', rate: 0.12 },
      AB: { label: 'AB (5 %)', rate: 0.05 },
      NS: { label: 'NS (14 %)', rate: 0.14 },
      MB: { label: 'MB (12 %)', rate: 0.12 },
      SK: { label: 'SK (11 %)', rate: 0.11 },
      NB: { label: 'NB (15 %)', rate: 0.15 },
    },
  },
  'en-us': {
    locale: 'en-us',
    lang: 'en',
    country: 'US',
    countryName: { en: 'United States', fr: 'États-Unis' },
    currency: 'USD',
    currencySymbol: '$',
    hreflang: 'en-US',
    ogLocale: 'en_US',
    shortLabel: 'US',
    radarSub: 'US FASHION DEAL RADAR // USD',
    heroLocation: 'NYC · LA · BOSTON · CHICAGO · SF · USD',
    defaultRegion: 'NY',
    taxIncluded: false,
    regions: {
      NY: { label: 'NY (8.875%)', rate: 0.08875 },
      CA: { label: 'CA (8.25%)', rate: 0.0825 },
      CO: { label: 'CO (7.75%)', rate: 0.0775 },
      WA: { label: 'WA (9.2%)', rate: 0.092 },
      UT: { label: 'UT (7.25%)', rate: 0.0725 },
      AZ: { label: 'AZ (8.4%)', rate: 0.084 },
      TX: { label: 'TX (8.25%)', rate: 0.0825 },
      OR: { label: 'OR (0%)', rate: 0 },
    },
  },
  'en-gb': {
    locale: 'en-gb',
    lang: 'en',
    country: 'GB',
    countryName: { en: 'United Kingdom', fr: 'Royaume-Uni' },
    currency: 'GBP',
    currencySymbol: '£',
    hreflang: 'en-GB',
    ogLocale: 'en_GB',
    shortLabel: 'UK',
    radarSub: 'UK FASHION DEAL RADAR // GBP',
    heroLocation: 'LONDON · MANCHESTER · BRIGHTON · BRISTOL · GBP',
    defaultRegion: 'LDN',
    taxIncluded: true,
    regions: {
      LDN: { label: 'London (VAT incl.)', rate: 0 },
      LAN: { label: 'North West (VAT incl.)', rate: 0 },
      BST: { label: 'South West (VAT incl.)', rate: 0 },
      STS: { label: 'Midlands (VAT incl.)', rate: 0 },
      SCT: { label: 'Scotland (VAT incl.)', rate: 0 },
      WLS: { label: 'Wales (VAT incl.)', rate: 0 },
    },
  },
  'pt-pt': {
    locale: 'pt-pt',
    lang: 'pt',
    country: 'PT',
    countryName: { en: 'Portugal', fr: 'Portugal', pt: 'Portugal', it: 'Portogallo' },
    currency: 'EUR',
    currencySymbol: '€',
    hreflang: 'pt-PT',
    ogLocale: 'pt_PT',
    shortLabel: 'PT',
    radarSub: 'RADAR MODA PORTUGAL // EUR',
    heroLocation: 'LISBOA · PORTO · BRAGA · EUR · IVA INCL.',
    defaultRegion: 'LIS',
    taxIncluded: true,
    regions: {
      LIS: { label: 'Lisboa (IVA incl.)', rate: 0 },
      PRT: { label: 'Porto (IVA incl.)', rate: 0 },
      BRG: { label: 'Braga (IVA incl.)', rate: 0 },
      COI: { label: 'Coimbra (IVA incl.)', rate: 0 },
      FAR: { label: 'Algarve (IVA incl.)', rate: 0 },
      MAD: { label: 'Madeira (IVA incl.)', rate: 0 },
    },
  },
  'it-it': {
    locale: 'it-it',
    lang: 'it',
    country: 'IT',
    countryName: { en: 'Italy', fr: 'Italie', pt: 'Itália', it: 'Italia' },
    currency: 'EUR',
    currencySymbol: '€',
    hreflang: 'it-IT',
    ogLocale: 'it_IT',
    shortLabel: 'IT',
    radarSub: 'RADAR MODA ITALIA // EUR',
    heroLocation: 'MILANO · FIRENZE · TORINO · ROMA · EUR · IVA INCL.',
    defaultRegion: 'LOM',
    taxIncluded: true,
    regions: {
      LOM: { label: 'Lombardia (IVA incl.)', rate: 0 },
      VEN: { label: 'Veneto (IVA incl.)', rate: 0 },
      TAA: { label: 'Alto Adige (IVA incl.)', rate: 0 },
      PIE: { label: 'Piemonte (IVA incl.)', rate: 0 },
      EMR: { label: 'Emilia-Romagna (IVA incl.)', rate: 0 },
      TOS: { label: 'Toscana (IVA incl.)', rate: 0 },
      LAZ: { label: 'Lazio (IVA incl.)', rate: 0 },
    },
  },
};

export function isSupportedLocale(loc) {
  return SUPPORTED_LOCALES.includes(String(loc || '').toLowerCase());
}

export function getMarket(locale = 'en-ca') {
  return MARKETS[String(locale || 'en-ca').toLowerCase()] || MARKETS['en-ca'];
}

export function convertFromCad(cadAmount, locale = 'en-ca') {
  const n = Number(cadAmount || 0);
  if (!Number.isFinite(n)) return 0;
  const market = getMarket(locale);
  const rate = FX_TO_CAD[market.currency] || 1;
  return Math.round((n / rate) * 100) / 100;
}

export const COUNTRY_LABELS = {
  CA: { en: 'Canada', fr: 'Canada', pt: 'Canadá', it: 'Canada' },
  US: { en: 'United States', fr: 'États-Unis', pt: 'Estados Unidos', it: 'Stati Uniti' },
  GB: { en: 'United Kingdom', fr: 'Royaume-Uni', pt: 'Reino Unido', it: 'Regno Unito' },
  PT: { en: 'Portugal', fr: 'Portugal', pt: 'Portugal', it: 'Portogallo' },
  IT: { en: 'Italy', fr: 'Italie', pt: 'Itália', it: 'Italia' },
};

const LOCALES_BY_COUNTRY = {
  CA: ['en-ca', 'fr-ca'],
  US: ['en-us'],
  GB: ['en-gb'],
  PT: ['pt-pt'],
  IT: ['it-it'],
};

export const DISTINCT_LANGUAGE_LOCALES = ['en-ca', 'fr-ca', 'pt-pt', 'it-it'];

export function getNativeLocalesForCountries(countries = []) {
  const out = [];
  const seen = new Set();
  for (const raw of countries || []) {
    const cc = String(raw || '').toUpperCase();
    for (const loc of LOCALES_BY_COUNTRY[cc] || []) {
      if (!seen.has(loc)) {
        seen.add(loc);
        out.push(loc);
      }
    }
  }
  return out.length ? out : ['en-ca', 'fr-ca'];
}
