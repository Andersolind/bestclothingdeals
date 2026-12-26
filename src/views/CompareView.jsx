'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import { isExternalUrl, useVendorLinkValidator } from '../utils/vendorLink.js';
import AsyncPhoto from '../components/AsyncPhoto.jsx';

export default function CompareView({ initialCatalog = [] }) {
  const app = useApp();
  const [items, setItems] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const { getLinkState, getResolvedOfferUrl, handleVendorClick } = useVendorLinkValidator(app);

  useEffect(() => {
    if (initialCatalog.length) {
      app.hydrateCatalogPreview(initialCatalog);
    }
  }, [initialCatalog, app.hydrateCatalogPreview]);

  const catalogPool = app.catalogIndex.length ? app.catalogIndex : initialCatalog;
  const compareKey = app.compareSlugs.join(',');

  const loadComparison = useCallback(async (slugs) => {
    if (!slugs.length) {
      setItems([]);
      setHasLoaded(true);
      return;
    }
    try {
      const res = await api.compareProducts(slugs);
      setItems(res.items || []);
    } catch {}
    setHasLoaded(true);
  }, []);

  useEffect(() => {
    loadComparison(app.compareSlugs);
  }, [compareKey, loadComparison]);

  const availableToAdd = useMemo(
    () => catalogPool.filter((p) => !app.compareSlugs.includes(p.slug)),
    [catalogPool, app.compareSlugs]
  );

  const lowestPrice = items.length ? Math.min(...items.map((i) => i.bestPrice)) : 0;
  const highestDiscount = items.length ? Math.max(...items.map((i) => i.discountPct)) : 0;
  const highestScore = items.length ? Math.max(...items.map((i) => i.dealScore || 0)) : 0;

  function getBestVendorUrl(item) {
    const offer = item?.offers?.[0];
    if (!offer) return '';
    const url = getResolvedOfferUrl(item.slug, offer);
    return isExternalUrl(url) ? url : '';
  }

  function getBestOfferState(item) {
    const offer = item?.offers?.[0];
    if (!offer || !item?.slug) return null;
    return getLinkState(item.slug, offer.shopSlug);
  }

  function onQuickAdd(e) {
    const slug = e.target.value;
    if (!slug) return;
    app.toggleCompare(slug);
    e.target.value = '';
  }

  function loadDemoPair() {
    app.clearCompare();
    catalogPool
      .slice(0, 3)
      .map((p) => p.slug)
      .forEach((s) => app.toggleCompare(s));
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navCompare')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-section-head">
          <div className="vd-stack" style={{ gap: '6px' }}>
            <span className="vd-eyebrow">{app.t('compareEyebrow')}</span>
            <h1 className="vd-display-l">{app.t('compareTitle')}</h1>
            <p className="vd-lead">{app.t('compareSub')}</p>
          </div>
          <div className="vd-row bb-compare-controls">
            {availableToAdd.length > 0 && items.length < 4 && (
              <select className="vd-select" aria-label={app.t('addGearCompareAria')} onChange={onQuickAdd} defaultValue="">
                <option value="">+ {app.t('addGearComparePlaceholder')}</option>
                {availableToAdd.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.brandName} — {app.locText(p.name)} ({formatCAD(p.bestPrice, app.locale)})
                  </option>
                ))}
              </select>
            )}
            {items.length > 0 && (
              <button
                type="button"
                className="vd-btn vd-btn--secondary"
                onClick={() => {
                  app.clearCompare();
                  setItems([]);
                }}
              >
                {app.t('dockClear')}
              </button>
            )}
          </div>
        </div>

        {items.length > 0 ? (
          <div className="bb-matrix-wrap">
            <table className="bb-matrix">
              <thead>
                <tr>
                  <th scope="col" className="bb-matrix__label">
                    {app.t('gearColHeader')}
                  </th>
                  {items.map((item) => (
                    <th key={item.slug} scope="col" style={{ minWidth: '220px' }}>
                      <div className="vd-stack" style={{ gap: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="vd-card__brand">{item.brandName}</span>
                          <button
                            type="button"
                            className="vd-btn vd-btn--ghost vd-btn--sm"
                            aria-label={`${app.t('removeLabel')} ${app.locText(item.name)}`}
                            onClick={() => app.toggleCompare(item.slug)}
                          >
                            ✕
                          </button>
                        </div>
                        <Link
                          href={`/${app.locale}/product/${item.slug}`}
                          className="vd-card__media"
                          aria-label={app.locText(item.name)}
                          style={{ aspectRatio: '16/11' }}
                        >
                          <AsyncPhoto src={item.image} alt={app.locText(item.name)} />
                        </Link>
                        <Link href={`/${app.locale}/product/${item.slug}`} className="bb-matrix__prod-link">
                          {app.locText(item.name)}
                        </Link>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowPrice')}
                  </th>
                  {items.map((item) => (
                    <td key={`p-${item.slug}`}>
                      <div className="vd-price">
                        <span className={`vd-price__now${item.bestPrice === lowestPrice ? ' bb-matrix__win' : ''}`}>
                          {formatCAD(item.bestPrice, app.locale)}
                        </span>
                        <span className="vd-price__was">{formatCAD(item.regularPrice, app.locale)}</span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowSavings')}
                  </th>
                  {items.map((item) => (
                    <td key={`d-${item.slug}`}>
                      <span className="vd-badge vd-badge--deal">−{item.discountPct}%</span>
                      <span
                        className={`vd-mono${item.discountPct === highestDiscount ? ' bb-matrix__win' : ''}`}
                        style={{ marginLeft: '8px' }}
                      >
                        −{formatCAD(item.regularPrice - item.bestPrice, app.locale)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowScore')}
                  </th>
                  {items.map((item) => (
                    <td key={`s-${item.slug}`}>
                      <span
                        className="bb-score"
                        style={
                          item.dealScore === highestScore
                            ? { borderColor: 'var(--brand)', boxShadow: 'var(--shadow-glow)' }
                            : undefined
                        }
                      >
                        {app.t('dealScoreLabel')} {item.dealScore} / 100
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowVerdict')}
                  </th>
                  {items.map((item) => (
                    <td key={`v-${item.slug}`}>
                      <span className={`vd-badge ${item.barometer?.verdict === 'record' ? 'vd-badge--top' : 'vd-badge--cyan'}`}>
                        {item.barometer?.verdict === 'record' ? app.t('verdictRecord') : app.t('verdictGood')}
                      </span>
                      <div className="vd-card__meta" style={{ marginTop: '6px' }}>
                        {app.t('barometerLowLabel')}: {formatCAD(item.allTimeLow, app.locale)}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowShops')}
                  </th>
                  {items.map((item) => (
                    <td key={`sh-${item.slug}`}>
                      <strong>{item.bestShopName}</strong>
                      <div className="vd-card__meta" style={{ marginTop: '4px' }}>
                        {app.t('shopsCount', { n: item.shopCount })} ·{' '}
                        <span className={`vd-stock ${item.inStock ? 'vd-stock--in' : 'vd-stock--out'}`}>
                          {item.inStock ? app.t('inStock') : app.t('outOfStock')}
                        </span>
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    {app.t('compareRowSpecs')}
                  </th>
                  {items.map((item) => (
                    <td key={`sp-${item.slug}`}>
                      {Object.entries(item.specs?.[app.lang] || item.specs?.en || {}).map(([k, val]) => (
                        <div key={k} style={{ fontSize: '13px', marginBottom: '5px' }}>
                          <span className="vd-muted">{k}:</span> <strong>{val}</strong>
                        </div>
                      ))}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="bb-matrix__label">
                    ACTION
                  </th>
                  {items.map((item) => {
                    const vendorUrl = getBestVendorUrl(item);
                    const state = getBestOfferState(item);
                    return (
                      <td key={`a-${item.slug}`}>
                        <div className="vd-stack" style={{ gap: '8px' }}>
                          <Link href={`/${app.locale}/product/${item.slug}`} className="vd-btn vd-btn--primary vd-btn--sm">
                            {app.t('seeTheDeal')} →
                          </Link>
                          {vendorUrl && (
                            <a
                              href={vendorUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`vd-btn vd-btn--secondary vd-btn--sm${state?.status === 'checking' ? ' is-validating' : ''}`}
                              aria-busy={state?.status === 'checking'}
                              onClick={(e) => {
                                const offer = item?.offers?.[0];
                                if (offer) handleVendorClick(e, item.slug, offer);
                              }}
                            >
                              {state?.status === 'checking'
                                ? app.t('validatingLink')
                                : `${app.t('goToShop')} (${item.bestShopName}) ↗`}
                            </a>
                          )}
                          <button
                            type="button"
                            className="vd-btn vd-btn--secondary vd-btn--sm"
                            onClick={() => app.addToBuild(item.slug)}
                          >
                            ⚡ {app.t('addToBuild')}
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        ) : hasLoaded ? (
          <div className="vd-empty">
            <p>{app.t('compareEmpty')}</p>
            <div className="vd-row">
              <button type="button" className="vd-btn vd-btn--primary" onClick={loadDemoPair}>
                {app.t('loadSampleCompareBtn')}
              </button>
              <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--secondary">
                {app.t('allDeals')}
              </Link>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
