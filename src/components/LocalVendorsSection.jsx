'use client';

import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';

export default function LocalVendorsSection({ shops = [] }) {
  const app = useApp();
  if (!shops.length) return null;

  return (
    <section
      id="local-vendors"
      className="vd-section bb-local-vendors"
      data-local-vendors-section=""
      data-locale={app.locale}
      data-country={app.country}
      aria-labelledby="bb-local-vendors-heading"
    >
      <div className="vd-section-head">
        <div className="vd-stack" style={{ gap: '4px' }}>
          <span className="vd-eyebrow">
            {app.t('localVendorsEyebrow')} · {app.currency}
          </span>
          <h2 id="bb-local-vendors-heading" className="vd-heading">
            {app.t('homeLocalVendorsTitle', { n: shops.length })}
          </h2>
          <span className="vd-muted" style={{ fontSize: '14.5px' }}>
            {app.t('homeLocalVendorsSub')}
          </span>
        </div>
        <Link className="vd-link" href={`/${app.locale}/shops`}>
          {app.t('footerAllShops')} →
        </Link>
      </div>

      <div className="bb-vendor-grid">
        {shops.map((shop) => (
          <article
            key={shop.slug}
            className={`bb-vendor-card${shop.partner ? ' bb-vendor-card--partner' : ''}`}
            data-vendor-card=""
            data-vendor-slug={shop.slug}
            data-vendor-country={shop.country}
            data-vendor-currency={shop.currency}
          >
            <div className="bb-vendor-card__head">
              <div className="vd-stack" style={{ gap: '3px', minWidth: 0 }}>
                <Link href={`/${app.locale}/shops/${shop.slug}`} className="bb-vendor-card__name">
                  {shop.name}
                </Link>
                <span className="vd-card__meta">
                  {shop.city}, {shop.province} · {shop.country} ({shop.currency})
                </span>
              </div>
              {shop.partner ? (
                <span className="vd-verified-pill vd-verified-pill--partner">
                  ★ {app.t('partnerBadge')}
                </span>
              ) : shop.verified ? (
                <span className="vd-verified-pill">✓ {app.t('verifiedBadge')}</span>
              ) : null}
            </div>

            <div className="vd-row" style={{ gap: '6px' }}>
              <span className="vd-chip bb-vendor-card__ship">
                {app.locText(shop.shippingNote)}
              </span>
              {shop.platform && shop.platform !== 'custom' && shop.platform !== 'host' && (
                <span
                  className="vd-mono vd-muted"
                  style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em' }}
                >
                  {shop.platform}
                </span>
              )}
            </div>

            <div className="vd-card__foot bb-vendor-card__foot">
              <span className="vd-card__meta">
                <strong>{app.t('dealsUnit', { n: shop.dealCount })}</strong>
              </span>
              <div className="vd-row" style={{ gap: '6px' }}>
                {shop.website && /^https?:\/\//i.test(shop.website) && (
                  <a
                    href={shop.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    data-vendor-website=""
                  >
                    {app.t('visitShopWebsite')} ↗
                  </a>
                )}
                <Link
                  href={`/${app.locale}/shops/${shop.slug}`}
                  className="vd-btn vd-btn--primary vd-btn--sm"
                  data-vendor-deals=""
                >
                  {app.t('viewShopDeals')}
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
