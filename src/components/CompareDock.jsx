'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import AsyncPhoto from './AsyncPhoto.jsx';

export default function CompareDock() {
  const app = useApp();
  const pathname = usePathname() || '';
  const isComparePage = /\/compare\/?$/.test(pathname);

  if (!app.compareSlugs.length || isComparePage) return null;

  const selectedItems = app.compareSlugs
    .map((slug) => app.catalogIndex.find((p) => p.slug === slug))
    .filter(Boolean);

  return (
    <div className="bb-dock" role="region" aria-label="Compare tray">
      <span className="vd-eyebrow" style={{ whiteSpace: 'nowrap' }}>
        {app.t('dockComparing', { n: app.compareSlugs.length })}
      </span>

      <div className="bb-dock__thumbs">
        {selectedItems.map((item) => (
          <div key={item.slug} className="bb-dock__chip">
            <span className="bb-dock__thumb">
              <AsyncPhoto src={item.image} alt={app.locText(item.name)} compact />
            </span>
            <span>{app.locText(item.name)}</span>
            <button
              type="button"
              aria-label={`${app.t('removeLabel')} ${app.locText(item.name)}`}
              onClick={() => app.toggleCompare(item.slug)}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="vd-row bb-dock__actions" style={{ gap: '8px' }}>
        <Link href={`/${app.locale}/compare`} className="vd-btn vd-btn--primary vd-btn--sm">
          {app.t('dockOpenMatrix')}
        </Link>
        <button type="button" className="vd-btn vd-btn--ghost vd-btn--sm" onClick={() => app.clearCompare()}>
          {app.t('dockClear')}
        </button>
      </div>
    </div>
  );
}
