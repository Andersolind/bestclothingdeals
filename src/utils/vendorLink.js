'use client';

import { useState, useCallback } from 'react';
import { api } from '../services/api.js';

export function isExternalUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPopupCheckingScreen(popup, shopName, app) {
  try {
    const title = app.t('popupValidatingTitle', { shop: shopName });
    const sub = app.t('popupValidatingSub');
    const htmlLang = app.market?.hreflang || 'en-CA';
    popup.document.open();
    popup.document.write(`<!doctype html>
<html lang="${escapeHtml(htmlLang)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0d14;color:#f3f6fc;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}
    .box{max-width:420px;padding:28px 32px;border-radius:16px;background:#10121a;border:1px solid rgba(240,196,77,.35);box-shadow:0 24px 64px rgba(0,0,0,.55)}
    .spin{width:34px;height:34px;border-radius:50%;border:3px solid rgba(240,196,77,.2);border-top-color:#f0c44d;margin:0 auto 16px;animation:s .75s linear infinite}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:14px;color:#9aa4b8;margin:0;line-height:1.5}
    @keyframes s{to{transform:rotate(360deg)}}
  </style>
</head>
<body>
  <div class="box">
    <div class="spin"></div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(sub)}</p>
  </div>
</body>
</html>`);
    popup.document.close();
  } catch {
    // Ignore cross-origin / blocked document write errors
  }
}

export function useVendorLinkValidator(app) {
  const [linkStates, setLinkStates] = useState({});

  const stateKey = (productSlug, shopSlug) => `${productSlug}::${shopSlug}`;

  const getLinkState = useCallback(
    (productSlug, shopSlug) => linkStates[stateKey(productSlug, shopSlug)] || null,
    [linkStates]
  );

  const getResolvedOfferUrl = useCallback(
    (productSlug, offer) => {
      if (!offer) return '';
      const state = linkStates[stateKey(productSlug, offer.shopSlug)];
      if (state?.url && isExternalUrl(state.url)) {
        return state.url;
      }
      if (app.lang === 'fr' && offer.productUrlFr) return offer.productUrlFr;
      return offer.productUrl || offer.website || '';
    },
    [linkStates, app.lang]
  );

  const handleVendorClick = useCallback(
    async (event, productSlug, offer) => {
      if (!offer) return;
      if (
        event &&
        (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      ) {
        return;
      }
      const rawUrl = getResolvedOfferUrl(productSlug, offer);
      if (!isExternalUrl(rawUrl)) return;

      if (event) event.preventDefault();

      const key = stateKey(productSlug, offer.shopSlug);
      if (linkStates[key]?.status === 'checking') return;

      setLinkStates((prev) => ({ ...prev, [key]: { status: 'checking', url: rawUrl } }));

      let popup = null;
      try {
        popup = window.open('', '_blank');
        if (popup) {
          renderPopupCheckingScreen(popup, offer.shopName || offer.shopSlug, app);
        }
      } catch {
        popup = null;
      }

      try {
        const res = await api.validateVendorLink({
          productSlug,
          shopSlug: offer.shopSlug,
          lang: app.lang,
        });

        if (res?.valid && isExternalUrl(res.url)) {
          const nextStatus = res.fallbackUsed ? 'fallback' : 'verified';
          setLinkStates((prev) => ({
            ...prev,
            [key]: {
              status: nextStatus,
              url: res.url,
              httpStatus: res.httpStatus,
              botProtected: Boolean(res.botProtected),
              reason: res.originalReason || '',
              checkedAt: res.checkedAt,
            },
          }));

          if (res.fallbackUsed) {
            app.showToast(app.t('linkFallbackToast', { shop: offer.shopName }));
          } else {
            app.showToast(app.t('linkVerifiedToast', { shop: offer.shopName }));
          }

          if (popup && !popup.closed) {
            try {
              popup.opener = null;
            } catch {}
            popup.location.replace(res.url);
          } else {
            window.open(res.url, '_blank', 'noopener,noreferrer');
          }
          return;
        }

        if (popup && !popup.closed) {
          popup.close();
        }
        const reason = res?.reason || res?.error || 'HTTP error';
        setLinkStates((prev) => ({
          ...prev,
          [key]: {
            status: 'failed',
            url: rawUrl,
            reason,
            checkedAt: res?.checkedAt || new Date().toISOString(),
          },
        }));
        app.showToast(app.t('linkFailedToast', { shop: offer.shopName, reason }));
      } catch (err) {
        if (popup && !popup.closed) {
          popup.close();
        }
        const reason = err?.message || 'Validation service error';
        setLinkStates((prev) => ({
          ...prev,
          [key]: {
            status: 'failed',
            url: rawUrl,
            reason,
            checkedAt: new Date().toISOString(),
          },
        }));
        app.showToast(app.t('linkFailedToast', { shop: offer.shopName, reason }));
      }
    },
    [app, getResolvedOfferUrl, linkStates]
  );

  return {
    linkStates,
    getLinkState,
    getResolvedOfferUrl,
    handleVendorClick,
  };
}
