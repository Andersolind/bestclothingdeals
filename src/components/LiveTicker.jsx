'use client';

import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { formatCAD } from '../i18n/messages.js';

export default function LiveTicker() {
  const app = useApp();
  if (!app.tickerDrops.length) return null;

  return (
    <aside className="bb-ticker" aria-label="Live clothing price drops">
      <span className="bb-ticker__tag">
        <span className="bb-pulse" aria-hidden="true" />
        {app.t('tickerLive')}
      </span>
      <div className="bb-ticker__rail">
        <div className="bb-ticker__track">
          {app.tickerDrops.map((drop, idx) => (
            <Link
              key={`${drop.slug}-${idx}`}
              href={`/${app.locale}/product/${drop.slug}`}
              className="bb-ticker__item"
            >
              <span className="vd-card__brand" style={{ fontSize: '10.5px' }}>
                {drop.brandName}
              </span>
              <strong>{app.locText(drop.name)}</strong>
              <span className="vd-mono">{formatCAD(drop.bestPrice, app.locale)}</span>
              <span className="bb-ticker__drop">−{drop.discountPct}%</span>
            </Link>
          ))}
          {app.tickerDrops.map((drop, idx) => (
            <Link
              key={`${drop.slug}-dup-${idx}`}
              href={`/${app.locale}/product/${drop.slug}`}
              className="bb-ticker__item"
              aria-hidden="true"
              tabIndex={-1}
            >
              <span className="vd-card__brand" style={{ fontSize: '10.5px' }}>
                {drop.brandName}
              </span>
              <strong>{app.locText(drop.name)}</strong>
              <span className="vd-mono">{formatCAD(drop.bestPrice, app.locale)}</span>
              <span className="bb-ticker__drop">−{drop.discountPct}%</span>
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}
