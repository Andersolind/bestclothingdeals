'use client';

import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from './AsyncPhoto.jsx';

export default function PriceAlertModal({ product, variantLabel = '', onClose, onCreated }) {
  const app = useApp();
  const targetInputEl = useRef(null);
  const [targetPrice, setTargetPrice] = useState(Math.max(1, Math.round(product.bestPrice * 0.9)));
  const [email, setEmail] = useState(app.user?.email || 'info@bestclothingdeals.ca');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    targetInputEl.current?.focus();
    function onKeydown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKeydown);
    return () => window.removeEventListener('keydown', onKeydown);
  }, [onClose]);

  async function submitAlert(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createAlert({
        productSlug: product.slug,
        variantLabel,
        targetPrice: Number(targetPrice),
        email,
      });
      await app.refreshBootstrap({ force: true });
      app.showToast(app.t('alertCreatedToast'));
      onCreated?.();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="vd-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alert-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="vd-modal">
        <div className="vd-modal__head">
          <div className="vd-stack" style={{ gap: '4px' }}>
            <span className="vd-eyebrow">{app.t('navAlerts')}</span>
            <h2 id="alert-modal-title" className="vd-heading">
              {app.t('alertModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            className="vd-icon-btn"
            aria-label={app.t('closeModalAria')}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="vd-modal__prod">
          <span className="vd-modal__thumb">
            <AsyncPhoto src={product.image} alt={app.locText(product.name)} compact />
          </span>
          <div className="vd-stack" style={{ gap: '2px', minWidth: 0 }}>
            <span className="vd-card__brand">{product.brandName}</span>
            <strong style={{ fontSize: '15px', lineHeight: '20px' }}>{app.locText(product.name)}</strong>
            <span className="vd-card__meta">
              {app.t('currentBestPrice')}: <strong>{formatCAD(product.bestPrice, app.locale)}</strong>
              {variantLabel ? ` · ${variantLabel}` : ''}
            </span>
          </div>
        </div>

        <form className="vd-form" onSubmit={submitAlert}>
          <div className="vd-form__field">
            <label className="vd-eyebrow" htmlFor="alert-target">
              {app.t('targetPriceLabel')}
            </label>
            <div className="vd-alert-input">
              <span className="vd-alert-input__cur">{app.market.currencySymbol}</span>
              <input
                ref={targetInputEl}
                id="alert-target"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                type="number"
                step="0.01"
                min="1"
                required
              />
            </div>
            <div className="vd-row" style={{ gap: '6px', marginTop: '6px' }}>
              {[5, 10, 15, 20].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className="vd-chip"
                  style={{ minHeight: '32px', fontSize: '12px' }}
                  onClick={() =>
                    setTargetPrice(Math.max(1, Math.round(product.bestPrice * (1 - pct / 100))))
                  }
                >
                  −{pct}% ({formatCAD(Math.round(product.bestPrice * (1 - pct / 100)), app.locale)})
                </button>
              ))}
            </div>
          </div>

          <div className="vd-form__field">
            <label className="vd-eyebrow" htmlFor="alert-email">
              {app.t('emailLabel')}
            </label>
            <div className="vd-alert-input vd-alert-input--text">
              <input
                id="alert-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                placeholder="info@bestclothingdeals.ca"
              />
            </div>
          </div>

          {error && <p style={{ color: 'var(--deal-ink)', fontWeight: 700 }}>{error}</p>}

          <button
            type="submit"
            className="vd-btn vd-btn--primary vd-btn--block"
            disabled={saving}
            style={{ minHeight: '52px' }}
          >
            {app.t('createAlertBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}
