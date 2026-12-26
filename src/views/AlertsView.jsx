'use client';

import { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from '../components/AsyncPhoto.jsx';

export default function AlertsView({ initialData }) {
  const app = useApp();
  const [alerts, setAlerts] = useState(initialData?.alerts || []);
  const [counts, setCounts] = useState(
    initialData?.counts || { all: 0, triggered: 0, armed: 0, paused: 0 }
  );
  const [activeTab, setActiveTab] = useState('all');
  const [scanning, setScanning] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState(0);

  const filteredAlerts = useMemo(() => {
    if (activeTab === 'all') return alerts;
    return alerts.filter((a) => a.status === activeTab);
  }, [alerts, activeTab]);

  const reloadAlerts = useCallback(async () => {
    try {
      const res = await api.getAlerts();
      setAlerts(res.alerts || []);
      if (res.counts) setCounts(res.counts);
      await app.refreshBootstrap({ force: true });
    } catch {}
  }, [app]);

  function startEdit(alert) {
    setEditingId(alert.id);
    setEditPrice(alert.targetPrice);
  }

  async function saveTarget(e, alert) {
    e.preventDefault();
    await api.updateAlert(alert.id, { targetPrice: Number(editPrice) });
    setEditingId(null);
    await reloadAlerts();
    app.showToast(app.t('targetUpdatedToast'));
  }

  async function togglePause(alert) {
    await api.updateAlert(alert.id, { paused: !alert.paused });
    await reloadAlerts();
  }

  async function removeAlert(id) {
    await api.deleteAlert(id);
    await reloadAlerts();
    app.showToast(app.t('alertRemovedToast'));
  }

  async function runScan() {
    setScanning(true);
    try {
      const res = await api.runNightlyScan();
      await reloadAlerts();
      const count = res.dropped?.length || 0;
      app.showToast(app.t('scanCompleteToast', { count }));
    } finally {
      setScanning(false);
    }
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navAlerts')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-section-head" style={{ flexWrap: 'wrap' }}>
          <div className="vd-stack" style={{ gap: '8px' }}>
            <h1 className="vd-display-l">{app.t('alertsPageTitle')}</h1>
            <p className="vd-lead">{app.t('alertsPageSub')}</p>
          </div>

          <button type="button" className="vd-btn vd-btn--primary" disabled={scanning} onClick={runScan}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
            {scanning ? app.t('scanning') : app.t('simulateScanBtn')}
          </button>
        </div>

        <div className="vd-tabs" role="group" aria-label={app.t('alertsPageTitle')}>
          <button type="button" className="vd-tab" aria-pressed={activeTab === 'all'} onClick={() => setActiveTab('all')}>
            {app.t('tabAll')} <span>{counts.all}</span>
          </button>
          <button type="button" className="vd-tab" aria-pressed={activeTab === 'triggered'} onClick={() => setActiveTab('triggered')}>
            {app.t('tabTriggered')} <span>{counts.triggered}</span>
          </button>
          <button type="button" className="vd-tab" aria-pressed={activeTab === 'armed'} onClick={() => setActiveTab('armed')}>
            {app.t('tabArmed')} <span>{counts.armed}</span>
          </button>
          <button type="button" className="vd-tab" aria-pressed={activeTab === 'paused'} onClick={() => setActiveTab('paused')}>
            {app.t('tabPaused')} <span>{counts.paused}</span>
          </button>
        </div>

        {filteredAlerts.length > 0 ? (
          <div className="vd-alert-list">
            {filteredAlerts.map((alert) => (
              <article
                key={alert.id}
                className={`vd-alert${alert.status === 'triggered' ? ' vd-alert--hit' : ''}`}
              >
                {alert.product && (
                  <Link
                    href={`/${app.locale}/product/${alert.product.slug}`}
                    className="vd-alert__media"
                    aria-label={app.locText(alert.product.name)}
                  >
                    <AsyncPhoto src={alert.product.image} alt={app.locText(alert.product.name)} compact />
                  </Link>
                )}

                <div className="vd-stack" style={{ gap: '6px', minWidth: 0 }}>
                  <div className="vd-row" style={{ gap: '8px' }}>
                    <span className={`vd-state vd-state--${alert.status}`}>
                      {alert.status === 'triggered'
                        ? app.t('statusTriggered')
                        : alert.status === 'paused'
                          ? app.t('statusPaused')
                          : app.t('statusArmed')}
                    </span>
                    {alert.product && <span className="vd-card__brand">{alert.product.brandName}</span>}
                  </div>

                  {alert.product && (
                    <Link
                      href={`/${app.locale}/product/${alert.product.slug}`}
                      style={{ font: '700 17px/24px var(--font-sans)', textDecoration: 'none', display: 'inline-block' }}
                    >
                      {app.locText(alert.product.name)}
                    </Link>
                  )}

                  <span className="vd-card__meta">
                    {alert.variantLabel} · {alert.email}
                  </span>

                  {editingId === alert.id && (
                    <form className="vd-row" style={{ marginTop: '6px' }} onSubmit={(e) => saveTarget(e, alert)}>
                      <input
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        type="number"
                        step="0.01"
                        min="1"
                        className="vd-facet-search"
                        aria-label={app.t('targetPriceLabel')}
                        style={{ width: '130px', height: '38px' }}
                      />
                      <button type="submit" className="vd-btn vd-btn--primary vd-btn--sm">
                        {app.t('saveTarget')}
                      </button>
                      <button
                        type="button"
                        className="vd-btn vd-btn--ghost vd-btn--sm"
                        aria-label={app.t('cancelLabel')}
                        onClick={() => setEditingId(null)}
                      >
                        ✕
                      </button>
                    </form>
                  )}
                </div>

                <div className="vd-alert__prices" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="vd-stack" style={{ gap: '2px' }}>
                    <span className="vd-eyebrow">{app.t('targetLabel')}</span>
                    <strong style={{ font: '700 22px/1 var(--font-display)' }}>
                      {formatCAD(alert.targetPrice, app.locale)}
                    </strong>
                  </div>
                  {alert.product && (
                    <div className="vd-stack" style={{ gap: '2px' }}>
                      <span className="vd-eyebrow">{app.t('nowLabel')}</span>
                      <strong
                        style={{
                          font: '700 22px/1 var(--font-display)',
                          ...(alert.status === 'triggered' ? { color: 'var(--deal-ink)' } : {}),
                        }}
                      >
                        {formatCAD(alert.product.bestPrice, app.locale)}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="vd-stack vd-alert__controls" style={{ alignItems: 'flex-end', gap: '10px' }}>
                  <div className="vd-row" style={{ gap: '8px' }}>
                    <span className="vd-card__meta">{app.t('pauseLabel')}</span>
                    <button
                      type="button"
                      role="switch"
                      className="vd-switch-track"
                      aria-label={alert.paused ? app.t('resumeAlertAria') : app.t('pauseAlertAria')}
                      aria-checked={!alert.paused}
                      onClick={() => togglePause(alert)}
                    />
                  </div>

                  <div className="vd-row" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className="vd-btn vd-btn--secondary vd-btn--sm"
                      onClick={() => startEdit(alert)}
                    >
                      {app.t('editTarget')}
                    </button>
                    <button
                      type="button"
                      className="vd-btn vd-btn--ghost vd-btn--sm"
                      style={{ color: 'var(--stop)' }}
                      onClick={() => removeAlert(alert.id)}
                    >
                      {app.t('deleteAlert')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="vd-empty">
            <p>{app.t('emptyAlerts')}</p>
            <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--primary">
              {app.t('footerBandCta')}
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
