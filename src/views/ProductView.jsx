'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD, formatInt, formatNativeCurrency } from '../i18n/messages.js';
import { getColorwayVisual } from '../utils/colorway.js';
import { isExternalUrl, useVendorLinkValidator } from '../utils/vendorLink.js';
import PriceBarometer from '../components/PriceBarometer.jsx';
import PriceHistoryChart from '../components/PriceHistoryChart.jsx';
import ProductCard from '../components/ProductCard.jsx';
import AsyncPhoto from '../components/AsyncPhoto.jsx';

const PriceAlertModal = dynamic(() => import('../components/PriceAlertModal.jsx'), { ssr: false });

export default function ProductView({ initialProduct }) {
  const app = useApp();
  const searchParams = useSearchParams();
  const [product, setProduct] = useState(initialProduct);
  const [selectedColor, setSelectedColor] = useState(0);
  const [selectedSize, setSelectedSize] = useState(0);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [showLanded, setShowLanded] = useState(true);

  const { getLinkState, getResolvedOfferUrl, handleVendorClick } = useVendorLinkValidator(app);

  useEffect(() => {
    setProduct(initialProduct);
    const qColor = Number(searchParams?.get('color'));
    const maxColor = (initialProduct?.colors?.length || 1) - 1;
    setSelectedColor(
      Number.isInteger(qColor) && qColor >= 0 && qColor <= maxColor ? qColor : 0
    );
    setSelectedSize(0);
  }, [initialProduct, searchParams]);

  const reloadProduct = useCallback(async () => {
    if (!product?.slug) return;
    try {
      const data = await api.getProduct(product.slug, app.locale);
      setProduct(data);
    } catch {}
  }, [product?.slug, app.locale]);

  const bestOffer = product?.offers?.[0] || null;
  const currentSpecs = useMemo(() => {
    if (!product?.specs) return {};
    return product.specs[app.lang] || product.specs.en || {};
  }, [product, app.lang]);

  const activePrice = product?.sizes?.[selectedSize]?.price || product?.bestPrice || 0;
  const activeVariantLabel = useMemo(() => {
    const parts = [];
    if (product?.colors?.[selectedColor]) parts.push(product.colors[selectedColor].name);
    if (product?.sizes?.[selectedSize]) parts.push(product.sizes[selectedSize].label);
    return parts.join(' · ');
  }, [product, selectedColor, selectedSize]);

  if (!product) {
    return (
      <section className="vd-section" style={{ paddingTop: '32px', maxWidth: '720px' }}>
        <div className="vd-empty">
          <h1 className="vd-heading">{app.t('noResults')}</h1>
          <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--primary">
            {app.t('allDeals')}
          </Link>
        </div>
      </section>
    );
  }

  const isSaved = app.savedSlugs.includes(product.slug);
  const isComparing = app.compareSlugs.includes(product.slug);
  const colorway = getColorwayVisual(product, selectedColor);

  const getOfferUrl = (offer) => getResolvedOfferUrl(product.slug, offer);
  const getOfferState = (offer) => (offer ? getLinkState(product.slug, offer.shopSlug) : null);
  const landedCost = (offer) => {
    const ship = offer.price >= (offer.freeShippingMin ?? 125) ? 0 : 15;
    return Math.round((offer.price + ship) * (1 + app.taxRate) * 100) / 100;
  };

  const bestOfferUrl = getOfferUrl(bestOffer);
  const bestOfferState = getOfferState(bestOffer);

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        {product.category && (
          <span className="vd-crumbs__item">
            <Link href={`/${app.locale}/category/${product.category.slug}`}>
              {app.locText(product.category.name)}
            </Link>
          </span>
        )}
        {product.subcategory && (
          <span className="vd-crumbs__item">
            <Link href={`/${app.locale}/category/${product.subcategory.slug}`}>
              {app.locText(product.subcategory.name)}
            </Link>
          </span>
        )}
        <span className="vd-crumbs__item" aria-current="page">
          {app.locText(product.name)}
        </span>
      </nav>

      <section className="vd-product">
        <div className="vd-product__left">
          <div className="vd-product__media">
            <div className="bb-color-stage">
              <AsyncPhoto
                src={product.image}
                alt={app.locText(product.name)}
                imgStyle={colorway.imgStyle}
                priority
                width={640}
                height={640}
              />
              {colorway.screenStyle && (
                <span className="bb-color-stage__screen" style={colorway.screenStyle} aria-hidden="true" />
              )}
              {colorway.tintStyle && (
                <span className="bb-color-stage__tint" style={colorway.tintStyle} aria-hidden="true" />
              )}
            </div>
            <div className="vd-card__badges">
              {product.discountPct > 0 && (
                <span className="vd-badge vd-badge--deal vd-badge--lg">−{product.discountPct}%</span>
              )}
              {product.barometer?.verdict === 'record' && (
                <span className="vd-badge vd-badge--top">{app.t('verdictRecord')}</span>
              )}
              {product.dealScore > 0 && (
                <span className="bb-score" title={app.t('dealScoreTooltip')}>
                  {app.t('dealScoreLabel')} {product.dealScore}
                </span>
              )}
            </div>
            {colorway.activeColor && (
              <span className="bb-color-pill">
                <span
                  className="bb-color-pill__swatch"
                  style={{ background: colorway.activeColor.swatch }}
                  aria-hidden="true"
                />
                <span>{colorway.activeColor.name}</span>
              </span>
            )}
          </div>

          <div className="vd-panel">
            <dl className="vd-specs">
              <div className="vd-spec">
                <dt>{app.t('specsTitle')}</dt>
                <dd className="vd-eyebrow">{product.brandName}</dd>
              </div>
              {Object.entries(currentSpecs).map(([key, val]) => (
                <div key={key} className="vd-spec">
                  <dt>{key}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
              <div className="vd-spec">
                <dt>{app.t('skuLabel')}</dt>
                <dd className="vd-mono">{product.sku}</dd>
              </div>
              {product.upc && (
                <div className="vd-spec">
                  <dt>{app.t('upcLabel')}</dt>
                  <dd className="vd-mono">{product.upc}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <div className="vd-product__right">
          <div className="vd-stack" style={{ gap: '8px' }}>
            <Link className="vd-product__brand" href={`/${app.locale}/brands/${product.brandSlug}`}>
              {product.brandName}
            </Link>
            <h1 className="vd-product__name">{app.locText(product.name)}</h1>
            <p className="vd-muted" style={{ fontSize: '16px', lineHeight: '24px' }}>
              {app.locText(product.summary)}
            </p>
          </div>

          <div className="vd-buy">
            {(product.colors?.length > 0 || product.sizes?.length > 0) && (
              <div className="vd-stack" style={{ gap: '16px' }}>
                {product.colors?.length > 0 && (
                  <div className="vd-stack" style={{ gap: '8px' }}>
                    <span className="vd-eyebrow">
                      {app.t('colorLabel')}:{' '}
                      <strong style={{ color: 'var(--ink)', textTransform: 'none', letterSpacing: 0, fontFamily: 'var(--font-sans)' }}>
                        {product.colors[selectedColor]?.name}
                      </strong>
                    </span>
                    <div className="vd-row" style={{ gap: '8px' }}>
                      {product.colors.map((c, idx) => (
                        <button
                          key={c.name}
                          type="button"
                          className={`vd-chip${!c.inStock ? ' vd-chip--oos' : ''}`}
                          aria-pressed={selectedColor === idx}
                          onClick={() => setSelectedColor(idx)}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: '13px',
                              height: '13px',
                              borderRadius: '50%',
                              background: c.swatch,
                              border: '1px solid rgba(255,255,255,0.35)',
                              display: 'inline-block',
                            }}
                          />
                          <span>{c.name}</span>
                          {!c.inStock && <span className="vd-chip__oos">({app.t('outOfStock')})</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {product.sizes?.length > 0 && (
                  <div className="vd-stack" style={{ gap: '8px' }}>
                    <span className="vd-eyebrow">{app.t('sizeLabel')}</span>
                    <div className="vd-row" style={{ gap: '8px' }}>
                      {product.sizes.map((s, idx) => (
                        <button
                          key={s.label}
                          type="button"
                          className="vd-chip"
                          aria-pressed={selectedSize === idx}
                          disabled={!s.inStock}
                          onClick={() => setSelectedSize(idx)}
                        >
                          <span>{s.label}</span>
                          {s.inStock && (
                            <span className="vd-chip__hint">{formatCAD(s.price, app.locale)}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="vd-buy__deal">
              <div className="vd-stack" style={{ gap: '8px' }}>
                {(product.barometer?.verdict === 'record' || product.discountPct > 0) && (
                  <span
                    className={`vd-insight${product.barometer?.verdict === 'record' ? ' vd-insight--hot' : ''}`}
                  >
                    {product.barometer?.verdict === 'record'
                      ? app.t('recordLowInsight')
                      : app.t('goodDealInsight', {
                          amt: formatInt(product.barometer?.savingsDollars || 0, app.locale),
                          pct: product.discountPct,
                        })}
                  </span>
                )}

                <div className="vd-buy__top">
                  <span className="vd-buy__price">{formatCAD(activePrice, app.locale)}</span>
                  {product.discountPct > 0 && product.regularPrice > activePrice && (
                    <div className="vd-stack" style={{ gap: '2px' }}>
                      <span className="vd-price__was">{formatCAD(product.regularPrice, app.locale)}</span>
                      <span className="vd-price__off">−{product.discountPct}%</span>
                    </div>
                  )}
                </div>

                <span className="vd-card__meta">
                  {app.t('bestPriceAt', { shop: bestOffer?.shopName })} ·{' '}
                  <span className={`vd-stock ${bestOffer?.inStock ? 'vd-stock--in' : 'vd-stock--out'}`}>
                    {bestOffer?.inStock ? app.t('inStock') : app.t('outOfStock')}
                  </span>
                </span>

                <div className="vd-watchers">
                  <span className="vd-eyes" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>{app.t('watchersText', { n: product.watchersCount })}</span>
                </div>
              </div>

              <div className="vd-buy__actions">
                {isExternalUrl(bestOfferUrl) ? (
                  <a
                    href={bestOfferUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`vd-btn vd-btn--primary${bestOfferState?.status === 'checking' ? ' is-validating' : ''}`}
                    aria-busy={bestOfferState?.status === 'checking'}
                    style={{ minHeight: '50px' }}
                    onClick={(e) => handleVendorClick(e, product.slug, bestOffer)}
                  >
                    {bestOfferState?.status === 'checking'
                      ? app.t('validatingLink')
                      : `${app.t('viewAtShop', { shop: bestOffer?.shopName })} ↗`}
                  </a>
                ) : (
                  <Link
                    href={`/${app.locale}/shops/${bestOffer?.shopSlug || 'best-clothing-deals'}`}
                    className="vd-btn vd-btn--primary"
                    style={{ minHeight: '50px' }}
                  >
                    {app.t('viewAtShop', { shop: bestOffer?.shopName })} →
                  </Link>
                )}

                {bestOfferState?.status === 'failed' && (
                  <span className="vd-link-status vd-link-status--err">
                    ✕ {bestOfferState.reason || app.t('linkFailedBadge')}
                  </span>
                )}
                {bestOfferState?.status === 'verified' && (
                  <span className="vd-link-status vd-link-status--ok">
                    ✓ {app.t('linkVerifiedBadge')}
                  </span>
                )}
                {bestOfferState?.status === 'fallback' && (
                  <span className="vd-link-status vd-link-status--warn">
                    ↺ {app.t('linkFallbackBadge')}
                  </span>
                )}

                <button
                  type="button"
                  className={`vd-btn ${product.existingAlerts?.length ? 'vd-btn--watching' : 'vd-btn--watch'}`}
                  onClick={() => setAlertModalOpen(true)}
                >
                  🔔 {product.existingAlerts?.length ? app.t('alertActive') : app.t('setPriceAlert')}
                </button>

                <div className="vd-row" style={{ gap: '8px' }}>
                  <button
                    type="button"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => app.toggleSaved(product.slug)}
                  >
                    {isSaved ? `♥ ${app.t('savedBtn')}` : `♡ ${app.t('navWardrobe')}`}
                  </button>
                  <button
                    type="button"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => app.toggleCompare(product.slug)}
                  >
                    {isComparing ? `✓ ${app.t('comparingBtn')}` : `+ ${app.t('compareBtn')}`}
                  </button>
                  <button
                    type="button"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => app.addToBuild(product.slug)}
                  >
                    ⚡ {app.t('addToBuild')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {product.barometer && (
            <PriceBarometer barometer={product.barometer} discountPct={product.discountPct} />
          )}

          <section className="vd-stack" style={{ gap: '12px' }}>
            <div className="vd-section-head">
              <h2 className="vd-heading">{app.t('compareShopsTitle')}</h2>
            </div>

            <div className="bb-taxbar">
              <div className="vd-row" style={{ gap: '10px' }}>
                <span className="vd-eyebrow">{app.t('taxEstimatorLabel')}</span>
                <select
                  value={app.province}
                  className="vd-select"
                  style={{ height: '36px', fontSize: '13px' }}
                  aria-label={app.t('provinceLabel')}
                  onChange={(e) => app.setProvince(e.target.value)}
                >
                  {Object.entries(app.regionOptions).map(([code, info]) => (
                    <option key={code} value={code}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="vd-toggle" role="group" aria-label={app.t('taxEstimatorLabel')}>
                <button type="button" aria-pressed={!showLanded} onClick={() => setShowLanded(false)}>
                  {app.t('taxShowBase')}
                </button>
                <button type="button" aria-pressed={showLanded} onClick={() => setShowLanded(true)}>
                  {app.t('taxShowLanded')}
                </button>
              </div>
            </div>

            <div className="vd-offers" role="table" aria-label={app.t('compareShopsTitle')}>
              <div className="vd-offer vd-offer--head" role="row">
                <span role="columnheader">{app.t('colShop')}</span>
                <span role="columnheader">{app.t('colShipping')}</span>
                <span role="columnheader">{app.t('colStock')}</span>
                <span role="columnheader">
                  {showLanded ? app.t('taxShowLanded') : app.t('colPrice')}
                </span>
                <span role="columnheader">
                  <span className="vd-sr">{app.t('goToShop')}</span>
                </span>
              </div>

              {(product.offers || []).map((offer, idx) => {
                const offerUrl = getOfferUrl(offer);
                const offerState = getOfferState(offer);
                return (
                  <div
                    key={offer.shopSlug}
                    className={`vd-offer${idx === 0 && offer.inStock ? ' vd-offer--best' : ''}${!offer.inStock ? ' vd-offer--muted' : ''}`}
                    role="row"
                  >
                    <div className="vd-offer__shop" role="cell">
                      <div className="vd-offer__name">
                        <Link
                          href={`/${app.locale}/shops/${offer.shopSlug}`}
                          style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: '24px' }}
                        >
                          {offer.shopName}
                        </Link>
                        {offer.partner ? (
                          <span className="vd-verified-pill vd-verified-pill--partner">
                            ★ {app.t('partnerBadge')}
                          </span>
                        ) : offer.verified ? (
                          <span className="vd-verified-pill">✓ {app.t('verifiedBadge')}</span>
                        ) : null}
                      </div>
                      <span className="vd-offer__checked">
                        {offer.city}, {offer.province}
                        {offer.country && offer.country !== app.country ? ` (${offer.country})` : ''} ·{' '}
                        {app.t('checkedAgo', { time: offer.checkedAgo })}
                      </span>
                    </div>

                    <span className="vd-card__meta vd-offer__ship" role="cell">
                      {app.locText(offer.shippingNote)}
                      {showLanded && (
                        <>
                          <br />
                          <strong style={{ color: 'var(--brand)', fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>
                            {offer.price >= (offer.freeShippingMin ?? 125)
                              ? app.t('taxFreeShip')
                              : app.t('taxEstShip')}
                          </strong>
                        </>
                      )}
                    </span>

                    <span
                      className={`vd-stock vd-offer__stock ${offer.inStock ? 'vd-stock--in' : 'vd-stock--out'}`}
                      role="cell"
                    >
                      {offer.inStock ? app.t('inStock') : app.t('outOfStock')}
                    </span>

                    <div className="vd-price vd-offer__price" role="cell">
                      <span className="vd-price__now">
                        {formatCAD(showLanded ? landedCost(offer) : offer.price, app.locale)}
                      </span>
                      {offer.currency && offer.currency !== app.currency && offer.nativePrice ? (
                        <span className="vd-card__meta" style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                          {formatNativeCurrency(offer.nativePrice, offer.currency, app.locale)} {offer.currency}
                        </span>
                      ) : showLanded ? (
                        <span className="vd-card__meta" style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                          ({app.province} tax incl.)
                        </span>
                      ) : offer.discountPct > 0 ? (
                        <span className="vd-price__off">−{offer.discountPct}%</span>
                      ) : null}
                    </div>

                    <div className="vd-offer__cta" role="cell">
                      {isExternalUrl(offerUrl) ? (
                        <a
                          href={offerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`vd-btn vd-btn--sm ${idx === 0 && offer.inStock ? 'vd-btn--primary' : 'vd-btn--secondary'}${offerState?.status === 'checking' ? ' is-validating' : ''}`}
                          aria-busy={offerState?.status === 'checking'}
                          onClick={(e) => handleVendorClick(e, product.slug, offer)}
                        >
                          {offerState?.status === 'checking'
                            ? app.t('validatingLink')
                            : `${app.t('goToShop')} ↗`}
                        </a>
                      ) : (
                        <Link
                          href={`/${app.locale}/shops/${offer.shopSlug}`}
                          className={`vd-btn vd-btn--sm ${idx === 0 && offer.inStock ? 'vd-btn--primary' : 'vd-btn--secondary'}`}
                        >
                          {app.t('goToShop')} →
                        </Link>
                      )}
                      {offerState?.status === 'verified' && (
                        <span className="vd-link-status vd-link-status--ok">
                          ✓ {app.t('linkVerifiedBadge')}
                        </span>
                      )}
                      {offerState?.status === 'fallback' && (
                        <span className="vd-link-status vd-link-status--warn">
                          ↺ {app.t('linkFallbackBadge')}
                        </span>
                      )}
                      {offerState?.status === 'failed' && (
                        <span className="vd-link-status vd-link-status--err" title={offerState.reason}>
                          ✕ {app.t('linkFailedBadge')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </section>

      <section className="vd-section" style={{ paddingTop: 0 }}>
        <PriceHistoryChart series={product.historySeries} />
      </section>

      {product.related?.length > 0 && (
        <section className="vd-section" style={{ paddingTop: 0 }}>
          <h2 className="vd-heading">{app.t('relatedDeals')}</h2>
          <div className="vd-grid-4">
            {product.related.map((item) => (
              <ProductCard key={item.slug} product={item} />
            ))}
          </div>
        </section>
      )}

      {alertModalOpen && (
        <PriceAlertModal
          product={product}
          variantLabel={activeVariantLabel}
          onClose={() => setAlertModalOpen(false)}
          onCreated={reloadProduct}
        />
      )}
    </div>
  );
}
