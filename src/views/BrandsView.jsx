'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';

export default function BrandsView({ initialBrands = [] }) {
  const app = useApp();
  const [brands, setBrands] = useState(initialBrands);
  const [activeLetter, setActiveLetter] = useState('ALL');

  const letters = useMemo(
    () => [...new Set(brands.map((b) => b.name[0].toUpperCase()))].sort(),
    [brands]
  );

  const visibleBrands = useMemo(() => {
    if (activeLetter === 'ALL') return brands;
    return brands.filter((b) => b.name[0].toUpperCase() === activeLetter);
  }, [brands, activeLetter]);

  async function toggleFollow(brand) {
    const res = await api.toggleFollowBrand(brand.slug);
    setBrands((prev) =>
      prev.map((b) => (b.slug === brand.slug ? { ...b, following: res.following } : b))
    );
    app.setFollowedBrands(res.followedBrands || []);
    app.showToast(res.following ? app.t('followingBrand', { brand: brand.name }) : brand.name);
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navBrands')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-stack" style={{ gap: '8px' }}>
          <h1 className="vd-display-l">{app.t('brandsTitle')}</h1>
          <p className="vd-lead">{app.t('brandsSub')}</p>
        </div>

        <div className="vd-row" style={{ gap: '8px' }}>
          <button
            type="button"
            className="vd-chip"
            aria-pressed={activeLetter === 'ALL'}
            onClick={() => setActiveLetter('ALL')}
          >
            {app.t('allShort')} ({brands.length})
          </button>
          {letters.map((letter) => (
            <button
              key={letter}
              type="button"
              className="vd-chip"
              style={{ minWidth: '40px', justifyContent: 'center', padding: '0 10px' }}
              aria-pressed={activeLetter === letter}
              onClick={() => setActiveLetter(letter)}
            >
              {letter}
            </button>
          ))}
        </div>

        <div className="vd-grid-4">
          {visibleBrands.map((brand) => (
            <div key={brand.slug} className="vd-card" style={{ padding: '20px', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <Link href={`/${app.locale}/brands/${brand.slug}`} className="bb-brand-card__title">
                  {brand.name}
                </Link>
                {brand.maxDiscount > 0 && (
                  <span className="vd-badge vd-badge--deal">
                    <span>−{brand.maxDiscount}%</span>
                  </span>
                )}
              </div>

              <span className="vd-card__meta">
                {brand.country} · <strong>{app.t('dealsUnit', { n: brand.dealCount })}</strong>
              </span>

              <div className="vd-row" style={{ marginTop: 'auto', justifyContent: 'space-between' }}>
                <Link href={`/${app.locale}/brands/${brand.slug}`} className="vd-link">
                  {app.t('seeDealsArrow')}
                </Link>
                <button
                  type="button"
                  className={`vd-btn vd-btn--sm ${brand.following ? 'vd-btn--primary' : 'vd-btn--secondary'}`}
                  onClick={() => toggleFollow(brand)}
                >
                  {brand.following ? '✓' : '+'} {brand.following ? app.t('followingShort') : app.t('followShort')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
