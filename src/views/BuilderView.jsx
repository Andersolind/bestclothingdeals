'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from '../components/AsyncPhoto.jsx';

const PRESET_SLOTS = {
  streetwear: ['streetwear', 'tops-and-knitwear', 'bottoms-and-denim', 'footwear'],
  winter: ['outerwear', 'tops-and-knitwear', 'footwear', 'accessories-and-eyewear'],
  smart: ['outerwear', 'dresses-and-tailoring', 'bottoms-and-denim', 'bags-and-leather'],
};

export default function BuilderView({ initialCatalog = [] }) {
  const app = useApp();
  const [selectedToAdd, setSelectedToAdd] = useState('');

  useEffect(() => {
    if (initialCatalog.length) {
      app.hydrateCatalogPreview(initialCatalog);
    }
  }, [initialCatalog, app.hydrateCatalogPreview]);

  const catalogPool = app.catalogIndex.length ? app.catalogIndex : initialCatalog;

  function applyPreset(name) {
    const slots = PRESET_SLOTS[name] || ['outerwear', 'tops-and-knitwear', 'bottoms-and-denim', 'footwear'];
    const picked = [];
    const seen = new Set();
    for (const catSlug of slots) {
      const match = catalogPool.find((p) => p.categorySlug === catSlug && !seen.has(p.slug));
      if (match) {
        picked.push(match.slug);
        seen.add(match.slug);
      }
    }
    for (const p of catalogPool) {
      if (picked.length >= 4) break;
      if (!seen.has(p.slug)) {
        picked.push(p.slug);
        seen.add(p.slug);
      }
    }
    app.loadBuildPreset(picked);
    app.showToast(app.t('starterBuildLoadedToast'));
  }

  function addSelected() {
    if (!selectedToAdd) return;
    app.addToBuild(selectedToAdd);
    setSelectedToAdd('');
  }

  const kitLines = useMemo(
    () =>
      app.buildKit
        .map((entry) => {
          const product = catalogPool.find((p) => p.slug === entry.slug);
          return product ? { ...entry, product } : null;
        })
        .filter(Boolean),
    [app.buildKit, catalogPool]
  );

  const shopBreakdown = useMemo(() => {
    const map = new Map();
    for (const line of kitLines) {
      const key = line.product.bestShopName || 'Best Clothing Deals';
      const cur = map.get(key) || {
        shopName: key,
        count: 0,
        subtotal: 0,
        freeShipMin: line.product.bestShopFreeShipMin || 99,
      };
      cur.count += line.qty;
      cur.subtotal += line.product.bestPrice * line.qty;
      map.set(key, cur);
    }
    return [...map.values()];
  }, [kitLines]);

  const totals = useMemo(() => {
    const retail = kitLines.reduce((s, l) => s + l.product.regularPrice * l.qty, 0);
    const deal = kitLines.reduce((s, l) => s + l.product.bestPrice * l.qty, 0);
    const saved = Math.max(0, retail - deal);
    const savedPct = retail > 0 ? Math.round((saved / retail) * 100) : 0;
    const shipping = shopBreakdown.reduce((s, g) => s + (g.subtotal >= g.freeShipMin ? 0 : 15), 0);
    const landed = (deal + shipping) * (1 + app.taxRate);
    return { retail, deal, saved, savedPct, landed };
  }, [kitLines, shopBreakdown, app.taxRate]);

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navBuilder')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-stack" style={{ gap: '8px' }}>
          <span className="vd-eyebrow">{app.t('builderEyebrow')}</span>
          <h1 className="vd-display-l">{app.t('builderTitle')}</h1>
          <p className="vd-lead">{app.t('builderSub')}</p>
        </div>

        <div className="vd-row" style={{ gap: '10px' }}>
          <span className="vd-eyebrow">{app.t('builderPresets')}</span>
          <button type="button" className="vd-chip" onClick={() => applyPreset('streetwear')}>
            ⚡ {app.t('presetStreetwear')}
          </button>
          <button type="button" className="vd-chip" onClick={() => applyPreset('winter')}>
            🧥 {app.t('presetWinter')}
          </button>
          <button type="button" className="vd-chip" onClick={() => applyPreset('smart')}>
            ✨ {app.t('presetSmart')}
          </button>
        </div>

        <div className="bb-builder-grid">
          <div className="vd-stack" style={{ gap: '14px' }}>
            <div className="vd-panel" style={{ padding: '16px' }}>
              <div className="vd-row bb-builder-picker" style={{ gap: '10px' }}>
                <select
                  value={selectedToAdd}
                  onChange={(e) => setSelectedToAdd(e.target.value)}
                  className="vd-select"
                  aria-label={app.t('selectBuildItemAria')}
                >
                  <option value="">+ {app.t('selectBuildItemPlaceholder')}</option>
                  {catalogPool.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      [{p.brandName}] {app.locText(p.name)} — {formatCAD(p.bestPrice, app.locale)} (−{p.discountPct}%)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="vd-btn vd-btn--primary"
                  disabled={!selectedToAdd}
                  onClick={addSelected}
                >
                  + {app.t('addToBuild')}
                </button>
              </div>
            </div>

            {kitLines.length > 0 ? (
              <div className="vd-alert-list">
                {kitLines.map((line) => (
                  <article key={line.slug} className="vd-alert bb-kit-line">
                    <Link
                      href={`/${app.locale}/product/${line.product.slug}`}
                      className="vd-alert__media"
                      aria-label={app.locText(line.product.name)}
                      style={{ width: '80px', height: '80px' }}
                    >
                      <AsyncPhoto src={line.product.image} alt={app.locText(line.product.name)} compact />
                    </Link>

                    <div className="vd-stack" style={{ gap: '4px', minWidth: 0 }}>
                      <span className="vd-card__brand">
                        {line.product.brandName} · {line.product.bestShopName}
                      </span>
                      <Link href={`/${app.locale}/product/${line.product.slug}`} className="bb-kit-line__title">
                        {app.locText(line.product.name)}
                      </Link>
                      <div className="vd-price">
                        <span className="vd-price__now" style={{ fontSize: '22px' }}>
                          {formatCAD(line.product.bestPrice * line.qty, app.locale)}
                        </span>
                        <span className="vd-price__was">
                          {formatCAD(line.product.regularPrice * line.qty, app.locale)}
                        </span>
                        <span className="vd-badge vd-badge--deal">−{line.product.discountPct}%</span>
                      </div>
                    </div>

                    <div className="vd-row bb-kit-line__qty" style={{ gap: '6px' }}>
                      <button
                        type="button"
                        className="vd-icon-btn"
                        style={{ width: '40px', height: '40px' }}
                        aria-label={`${app.t('decreaseQtyAria')} ${app.locText(line.product.name)}`}
                        onClick={() => app.setBuildQty(line.slug, line.qty - 1)}
                      >
                        −
                      </button>
                      <span className="vd-mono" style={{ minWidth: '24px', textAlign: 'center', fontWeight: 700 }}>
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        className="vd-icon-btn"
                        style={{ width: '40px', height: '40px' }}
                        aria-label={`${app.t('increaseQtyAria')} ${app.locText(line.product.name)}`}
                        onClick={() => app.setBuildQty(line.slug, line.qty + 1)}
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      className="vd-btn vd-btn--ghost vd-btn--sm bb-kit-line__del"
                      style={{ color: 'var(--stop)' }}
                      aria-label={`${app.t('removeFromBuildAria')}: ${app.locText(line.product.name)}`}
                      onClick={() => app.setBuildQty(line.slug, 0)}
                    >
                      ✕
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="vd-empty">
                <p>{app.t('builderEmpty')}</p>
              </div>
            )}
          </div>

          <aside className="bb-summary-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="vd-eyebrow">{app.t('builderSummaryEyebrow')}</span>
              <select
                value={app.province}
                className="vd-select"
                aria-label={app.t('provinceLabel')}
                style={{ height: '34px', fontSize: '12.5px' }}
                onChange={(e) => app.setProvince(e.target.value)}
              >
                {Object.entries(app.regionOptions).map(([code, info]) => (
                  <option key={code} value={code}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="vd-stack" style={{ gap: '10px', paddingBottom: '14px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="vd-muted">{app.t('builderRetail')}</span>
                <span className="vd-mono" style={{ textDecoration: 'line-through', color: 'var(--ink-muted)' }}>
                  {formatCAD(totals.retail, app.locale)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <strong>{app.t('builderDealTotal')}</strong>
                <strong style={{ font: '800 32px/1 var(--font-display)', color: 'var(--brand)' }}>
                  {formatCAD(totals.deal, app.locale)}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="vd-muted">{app.t('builderYouSave')}</span>
                <span className="vd-badge vd-badge--top">
                  −{formatCAD(totals.saved, app.locale)} (−{totals.savedPct}%)
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', paddingTop: '6px', borderTop: '1px dashed var(--line)' }}>
                <span className="vd-muted">
                  {app.t('taxShowLanded')} ({app.province})
                </span>
                <strong className="vd-mono">{formatCAD(totals.landed, app.locale)}</strong>
              </div>
            </div>

            <div className="vd-stack" style={{ gap: '10px' }}>
              <span className="vd-eyebrow">{app.t('builderShopSplit')}</span>
              {shopBreakdown.map((group) => (
                <div
                  key={group.shopName}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    background: 'var(--surface-sunk)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', marginBottom: '6px' }}>
                    <strong>
                      {group.shopName} ({group.count})
                    </strong>
                    <span className="vd-mono">{formatCAD(group.subtotal, app.locale)}</span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '99px', background: 'var(--surface-elevated)', overflow: 'hidden', marginBottom: '6px' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.round((group.subtotal / group.freeShipMin) * 100))}%`,
                        height: '100%',
                        background: group.subtotal >= group.freeShipMin ? 'var(--brand)' : 'var(--cyan)',
                      }}
                    />
                  </div>
                  <span
                    className="vd-mono"
                    style={{
                      fontSize: '11.5px',
                      color: group.subtotal >= group.freeShipMin ? 'var(--brand)' : 'var(--ink-muted)',
                    }}
                  >
                    {group.subtotal >= group.freeShipMin
                      ? `✓ ${app.t('freeShipUnlocked')}`
                      : app.t('freeShipAway', { amt: Math.ceil(group.freeShipMin - group.subtotal) })}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
