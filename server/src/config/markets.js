/**
 * Multi-country / multi-locale market configuration shared across API & ingestion.
 * Supports Canada (EN/FR, CAD), United States (EN, USD), United Kingdom (EN, GBP),
 * Portugal (PT, EUR), and Italy (IT, EUR).
 */

export const SUPPORTED_LOCALES = ['en-ca', 'fr-ca', 'en-us', 'en-gb', 'pt-pt', 'it-it'];

// Approximate FX rates relative to 1 CAD (base canonical comparison currency).
// Offers also preserve their native currency & exact native price.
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
    shortLabel: 'CA · EN',
    flagCode: 'CA',
    defaultRegion: 'ON',
    taxIncluded: false,
    regions: {
      ON: { label: 'ON (13% HST)', rate: 0.13 },
      QC: { label: 'QC (14.975%)', rate: 0.14975 },
      BC: { label: 'BC (12%)', rate: 0.12 },
      AB: { label: 'AB (5% GST)', rate: 0.05 },
      NS: { label: 'NS (14% HST)', rate: 0.14 },
      MB: { label: 'MB (12%)', rate: 0.12 },
      SK: { label: 'SK (11%)', rate: 0.11 },
      NB: { label: 'NB (15% HST)', rate: 0.15 },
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
    shortLabel: 'CA · FR',
    flagCode: 'CA',
    defaultRegion: 'QC',
    taxIncluded: false,
    regions: {
      QC: { label: 'QC (14,975 %)', rate: 0.14975 },
      ON: { label: 'ON (13 % TVH)', rate: 0.13 },
      BC: { label: 'BC (12 %)', rate: 0.12 },
      AB: { label: 'AB (5 % TPS)', rate: 0.05 },
      NS: { label: 'NS (14 % TVH)', rate: 0.14 },
      MB: { label: 'MB (12 %)', rate: 0.12 },
      SK: { label: 'SK (11 %)', rate: 0.11 },
      NB: { label: 'NB (15 % TVH)', rate: 0.15 },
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
    shortLabel: 'US · USD',
    flagCode: 'US',
    defaultRegion: 'CA',
    taxIncluded: false,
    regions: {
      CA: { label: 'CA (8.25%)', rate: 0.0825 },
      NY: { label: 'NY (8.875%)', rate: 0.08875 },
      CO: { label: 'CO (7.75%)', rate: 0.0775 },
      WA: { label: 'WA (9.2%)', rate: 0.092 },
      UT: { label: 'UT (7.25%)', rate: 0.0725 },
      AZ: { label: 'AZ (8.4%)', rate: 0.084 },
      TX: { label: 'TX (8.25%)', rate: 0.0825 },
      OR: { label: 'OR (0% tax)', rate: 0 },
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
    shortLabel: 'UK · GBP',
    flagCode: 'GB',
    defaultRegion: 'LDN',
    taxIncluded: true, // UK retail prices include 20% VAT
    regions: {
      LDN: { label: 'England · London (VAT incl.)', rate: 0 },
      LAN: { label: 'North West / Lake District (VAT incl.)', rate: 0 },
      BST: { label: 'South West / Bristol (VAT incl.)', rate: 0 },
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
    shortLabel: 'PT · EUR',
    flagCode: 'PT',
    defaultRegion: 'LIS',
    taxIncluded: true, // Portuguese retail prices include 23% IVA
    regions: {
      LIS: { label: 'Lisboa (IVA incl.)', rate: 0 },
      PRT: { label: 'Porto (IVA incl.)', rate: 0 },
      BRG: { label: 'Braga / Minho (IVA incl.)', rate: 0 },
      COI: { label: 'Coimbra / Centro (IVA incl.)', rate: 0 },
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
    shortLabel: 'IT · EUR',
    flagCode: 'IT',
    defaultRegion: 'LOM',
    taxIncluded: true, // Italian retail prices include 22% IVA
    regions: {
      LOM: { label: 'Lombardia · Milano (IVA incl.)', rate: 0 },
      VEN: { label: 'Veneto · Verona / Dolomiti (IVA incl.)', rate: 0 },
      TAA: { label: 'Trentino-Alto Adige · Bolzano (IVA incl.)', rate: 0 },
      PIE: { label: 'Piemonte · Torino (IVA incl.)', rate: 0 },
      EMR: { label: 'Emilia-Romagna · Bologna (IVA incl.)', rate: 0 },
      TOS: { label: 'Toscana · Firenze (IVA incl.)', rate: 0 },
      LAZ: { label: 'Lazio · Roma (IVA incl.)', rate: 0 },
    },
  },
};

export function getMarket(locale = 'en-ca') {
  return MARKETS[String(locale || 'en-ca').toLowerCase()] || MARKETS['en-ca'];
}

export function toCad(amount, currency = 'CAD') {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const rate = FX_TO_CAD[String(currency || 'CAD').toUpperCase()] || 1;
  return Math.round(n * rate * 100) / 100;
}

export function fromCad(cadAmount, targetCurrency = 'CAD') {
  const n = Number(cadAmount);
  if (!Number.isFinite(n)) return 0;
  const rate = FX_TO_CAD[String(targetCurrency || 'CAD').toUpperCase()] || 1;
  return Math.round((n / rate) * 100) / 100;
}
