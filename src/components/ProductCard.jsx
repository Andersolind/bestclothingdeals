'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { formatCAD, formatInt } from '../i18n/messages.js';
import { getColorwayVisual } from '../utils/colorway.js';
import SparklineSvg from './SparklineSvg.jsx';
import AsyncPhoto from './AsyncPhoto.jsx';

export default function ProductCard({ product, metaMode = 'shops', priority = false }) {
  const app = useApp();
  const [selectedColor, setSelectedColor] = useState(0);

  useEffect(() => {
    setSelectedColor(0);
  }, [product.slug]);

  const colorway = getColorwayVisual(product, selectedColor);
  const productHref =
    selectedColor > 0
      ? `/${app.locale}/product/${product.slug}?color=${selectedColor}`
      : `/${app.locale}/product/${product.slug}`;

  const isSaved = app.savedSlugs.includes(product.slug);
  const isComparing = app.compareSlugs.includes(product.slug);
  const isInBuild = app.buildKit.some((i) => i.slug === product.slug);
  const prodName = app.locText(product.name);

  return (
    <div className="vd-card">
      <div className="vd-card__mediawrap">
        <div className="vd-card__media">
          <div className="bb-color-stage">
            <AsyncPhoto
              src={product.image}
              alt={prodName}
              imgClass="vd-photo"
              imgStyle={colorway.imgStyle}
              priority={priority}
              width={400}
              height={400}
            />
            {colorway.screenStyle && (
              <span className="bb-color-stage__screen" style={colorway.screenStyle} aria-hidden="true" />
            )}
            {colorway.tintStyle && (
              <span className="bb-color-stage__tint" style={colorway.tintStyle} aria-hidden="true" />
            )}
          </div>

          {colorway.activeColor && !colorway.isDefault && (
            <span className="bb-color-pill">
              <span
                className="bb-color-pill__swatch"
                style={{ background: colorway.activeColor.swatch }}
                aria-hidden="true"
              />
              <span>{colorway.activeColor.name}</span>
            </span>
          )}

          <div className="vd-card__badges">
            {product.discountPct > 0 && (
              <span className="vd-badge vd-badge--deal">−{product.discountPct}%</span>
            )}
            {product.isRecordLow && (
              <span className="vd-badge vd-badge--top">{app.t('verdictRecord')}</span>
            )}
          </div>

          <div className="vd-card__quick">
            <button
              type="button"
              className={`bb-card-act${isSaved ? ' is-saved' : ''}`}
              title={isSaved ? app.t('savedBtn') : app.t('saveBtn')}
              aria-label={`${isSaved ? app.t('savedBtn') : app.t('saveBtn')}: ${prodName}`}
              aria-pressed={isSaved}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                app.toggleSaved(product.slug);
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill={isSaved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>

            <button
              type="button"
              className={`bb-card-act${isComparing ? ' is-active' : ''}`}
              title={isComparing ? app.t('comparingBtn') : app.t('compareBtn')}
              aria-label={`${isComparing ? app.t('comparingBtn') : app.t('compareBtn')}: ${prodName}`}
              aria-pressed={isComparing}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                app.toggleCompare(product.slug);
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
              </svg>
            </button>

            <button
              type="button"
              className={`bb-card-act${isInBuild ? ' is-active' : ''}`}
              title={app.t('addToBuild')}
              aria-label={`${app.t('addToBuild')}: ${prodName}`}
              aria-pressed={isInBuild}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                app.addToBuild(product.slug);
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
        </div>

        {product.colors?.length > 1 && (
          <div className="vd-colors" role="group" aria-label={`${product.colors.length} colours`}>
            {product.colors.slice(0, 4).map((c, idx) => (
              <button
                key={c.name}
                type="button"
                className={`vd-colors__dot${!c.inStock ? ' vd-colors__dot--oos' : ''}`}
                aria-label={c.inStock ? c.name : `${c.name} (${app.t('outOfStock')})`}
                title={c.inStock ? c.name : `${c.name} (${app.t('outOfStock')})`}
                aria-pressed={selectedColor === idx}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  setSelectedColor(idx);
                }}
              >
                <span className="vd-colors__swatch" style={{ background: c.swatch }} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="vd-card__score-row">
        <span className="vd-card__brand">{product.brandName}</span>
        {product.dealScore > 0 && (
          <span className="bb-score" title={app.t('dealScoreTooltip')}>
            {app.t('dealScoreLabel')} {product.dealScore}
          </span>
        )}
      </div>

      <span className="vd-card__name">{prodName}</span>

      <div className="vd-price">
        <span className="vd-price__now">{formatCAD(product.bestPrice, app.locale)}</span>
        {product.regularPrice > product.bestPrice && (
          <span className="vd-price__was">{formatCAD(product.regularPrice, app.locale)}</span>
        )}
      </div>

      {product.sparkline?.length > 0 && (
        <div className="vd-card__spark">
          <span className="vd-card__meta" style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>
            {metaMode === 'today' && product.dailyDropDollars > 0
              ? app.t('downToday', { pct: product.dailyDropPct, amt: formatInt(product.dailyDropDollars, app.locale) })
              : metaMode === 'week' && product.weeklyDropDollars > 0
                ? app.t('downThisWeek', { amt: formatInt(product.weeklyDropDollars, app.locale) })
                : app.t('priceTrendLabel', { shop: product.bestShopName })}
          </span>
          <SparklineSvg points={product.sparkline} width={68} height={20} />
        </div>
      )}

      <div className="vd-card__foot">
        <span className="vd-card__meta">
          {product.shopCount === 1 ? app.t('shopCountOne') : app.t('shopsCount', { n: product.shopCount })}
          {' · '}
          <span className={`vd-stock ${product.inStock ? 'vd-stock--in' : 'vd-stock--out'}`}>
            {product.inStock ? app.t('inStock') : app.t('outOfStock')}
          </span>
        </span>
        <span className="vd-link" style={{ fontSize: '13px' }} aria-hidden="true">
          {app.t('see')} →
        </span>
      </div>

      <Link className="vd-card__link" aria-label={prodName} href={productHref} />
    </div>
  );
}
