/**
 * Privacy-safe Analytics & Sign-Up Attribution Helper (Google Analytics 4 + Plausible).
 *
 * Activated automatically when build-time Vite env vars are configured in Netlify:
 *   - VITE_GA4_MEASUREMENT_ID   (e.g. G-XXXXXXXXXX)
 *   - VITE_PLAUSIBLE_DOMAIN     (e.g. bestclothingdeals.com)
 *   - VITE_PLAUSIBLE_SCRIPT_URL (optional self-hosted Plausible script URL)
 *
 * Never sends raw PII (emails/phone numbers) to third-party analytics providers.
 */

const SOURCE_STORAGE_KEY = 'bcd_signup_source_v1';
let initialized = false;

function readEnv(key) {
  try {
    return String(import.meta?.env?.[key] || '').trim();
  } catch {
    return '';
  }
}

export function captureSignupAttribution() {
  if (typeof window === 'undefined') return 'direct';
  try {
    const existing = sessionStorage.getItem(SOURCE_STORAGE_KEY);
    const params = new URLSearchParams(window.location.search || '');
    const utmSource = (params.get('utm_source') || '').trim();
    const utmMedium = (params.get('utm_medium') || '').trim();
    const utmCampaign = (params.get('utm_campaign') || '').trim();

    if (utmSource) {
      const parts = [utmSource, utmMedium, utmCampaign].filter(Boolean);
      const tagged = parts.join(' / ').slice(0, 120);
      sessionStorage.setItem(SOURCE_STORAGE_KEY, tagged);
      return tagged;
    }

    if (existing) return existing;

    const ref = String(document.referrer || '').trim();
    if (ref) {
      try {
        const refHost = new URL(ref).hostname.toLowerCase();
        const ownHost = window.location.hostname.toLowerCase();
        if (refHost && refHost !== ownHost) {
          const val = `ref:${refHost}`.slice(0, 120);
          sessionStorage.setItem(SOURCE_STORAGE_KEY, val);
          return val;
        }
      } catch {}
    }

    sessionStorage.setItem(SOURCE_STORAGE_KEY, 'direct');
    return 'direct';
  } catch {
    return 'direct';
  }
}

export function getSignupAttribution() {
  if (typeof window === 'undefined') return 'direct';
  try {
    return sessionStorage.getItem(SOURCE_STORAGE_KEY) || captureSignupAttribution();
  } catch {
    return 'direct';
  }
}

export function initAnalytics() {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;
  captureSignupAttribution();

  const ga4Id = readEnv('VITE_GA4_MEASUREMENT_ID');
  if (ga4Id && /^G-[A-Z0-9]+$/i.test(ga4Id)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', ga4Id, { send_page_view: true });

    if (!document.querySelector('script[data-bcd-ga4]')) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
      s.dataset.bcdGa4 = '1';
      document.head.appendChild(s);
    }
  }

  const plausibleDomain = readEnv('VITE_PLAUSIBLE_DOMAIN');
  if (plausibleDomain) {
    window.plausible =
      window.plausible ||
      function plausible() {
        (window.plausible.q = window.plausible.q || []).push(arguments);
      };

    if (!document.querySelector('script[data-bcd-plausible]')) {
      const s = document.createElement('script');
      s.defer = true;
      s.dataset.domain = plausibleDomain;
      s.dataset.bcdPlausible = '1';
      s.src =
        readEnv('VITE_PLAUSIBLE_SCRIPT_URL') ||
        'https://plausible.io/js/script.tagged-events.js';
      document.head.appendChild(s);
    }
  }
}

export function trackEvent(eventName, params = {}) {
  if (typeof window === 'undefined' || !eventName) return;
  const cleanName = String(eventName).trim();
  const safeParams = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === '') continue;
    // Strip any accidental PII keys
    if (/email|phone|password|token|code/i.test(k)) continue;
    safeParams[k] = typeof v === 'boolean' || typeof v === 'number' ? v : String(v).slice(0, 100);
  }

  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', cleanName, safeParams);
    }
  } catch {}

  try {
    if (typeof window.plausible === 'function') {
      window.plausible(cleanName, { props: safeParams });
    }
  } catch {}

  try {
    window.dispatchEvent(
      new CustomEvent('bcd:analytics', {
        detail: {
          name: cleanName,
          params: safeParams,
          timestamp: new Date().toISOString(),
        },
      })
    );
  } catch {}
}
