'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import ProductCard from '../components/ProductCard.jsx';

export default function SavedView({ initialSaved }) {
  const app = useApp();
  const router = useRouter();
  const [saved, setSaved] = useState(
    initialSaved || { items: [], summary: { count: 0, totalRegular: 0, totalBest: 0, totalSavings: 0 } }
  );

  const loadSaved = useCallback(async () => {
    try {
      const data = await api.getSaved();
      setSaved(data);
    } catch {}
  }, []);

  const savedKey = app.savedSlugs.join(',');
  useEffect(() => {
    loadSaved();
  }, [savedKey, loadSaved]);

  function sendAllToBuilder() {
    (saved.items || []).forEach((p) => app.addToBuild(p.slug));
    router.push(`/${app.locale}/builder`);
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navWardrobe')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-section-head">
          <div className="vd-stack" style={{ gap: '6px' }}>
            <span className="vd-eyebrow">BOOKMARKED DEALS</span>
            <h1 className="vd-display-l">{app.t('wardrobeTitle')}</h1>
            <p className="vd-lead">{app.t('wardrobeSub')}</p>
          </div>

          {saved.items?.length > 0 && (
            <button type="button" className="vd-btn vd-btn--primary" onClick={sendAllToBuilder}>
              ⚡ {app.t('moveAllToBuilder')}
            </button>
          )}
        </div>

        {saved.items?.length > 0 && (
          <div className="bb-telemetry-grid bb-telemetry-grid--3">
            <div className="bb-metric">
              <strong>{formatCAD(saved.summary.totalRegular, app.locale)}</strong>
              <span>{app.t('wardrobeTotalRetail')}</span>
            </div>
            <div className="bb-metric bb-metric--cyan">
              <strong>{formatCAD(saved.summary.totalBest, app.locale)}</strong>
              <span>{app.t('wardrobeTotalBest')}</span>
            </div>
            <div className="bb-metric bb-metric--volt">
              <strong>−{formatCAD(saved.summary.totalSavings, app.locale)}</strong>
              <span>{app.t('wardrobeTotalSaved')}</span>
            </div>
          </div>
        )}

        {saved.items?.length > 0 ? (
          <div className="vd-grid-4">
            {saved.items.map((item) => (
              <ProductCard key={item.slug} product={item} />
            ))}
          </div>
        ) : (
          <div className="vd-empty">
            <p>{app.t('wardrobeEmpty')}</p>
            <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--primary">
              {app.t('allDeals')}
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
