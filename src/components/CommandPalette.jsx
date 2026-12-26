'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from './AsyncPhoto.jsx';

const emptyResults = () => ({
  queries: [],
  scoped: [],
  categories: [],
  brands: [],
  shops: [],
  products: [],
  total: 0,
});

export default function CommandPalette() {
  const app = useApp();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(emptyResults);
  const inputEl = useRef(null);
  const timerRef = useRef(null);

  const fetchSuggest = useCallback(
    async (term) => {
      try {
        const res = await api.suggestProducts(term, app.lang, app.locale);
        setResults(res);
      } catch {}
    },
    [app.lang, app.locale]
  );

  useEffect(() => {
    setQ('');
    setResults(emptyResults());
    fetchSuggest('');
    const focusTimer = setTimeout(() => inputEl.current?.focus(), 0);
    return () => {
      clearTimeout(focusTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [fetchSuggest]);

  function close() {
    app.setCommandOpen(false);
  }

  function go(path) {
    close();
    router.push(path);
  }

  function onInput(val) {
    setQ(val);
    if (timerRef.current) clearTimeout(timerRef.current);
    const trimmed = val.trim();
    if (!trimmed) {
      fetchSuggest('');
      return;
    }
    if (trimmed.length < 2) {
      setResults(emptyResults());
      return;
    }
    timerRef.current = setTimeout(() => fetchSuggest(trimmed), 120);
  }

  function submitSearch(e) {
    e.preventDefault();
    const val = q.trim();
    close();
    if (val) {
      router.push(`/${app.locale}/search?q=${encodeURIComponent(val)}`);
    } else {
      router.push(`/${app.locale}/deals`);
    }
  }

  return (
    <div
      className="bb-cmdk-layer"
      role="dialog"
      aria-modal="true"
      aria-label={app.t('cmdSearchTrigger')}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="bb-cmdk">
        <form className="bb-cmdk__bar" onSubmit={submitSearch}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputEl}
            value={q}
            type="search"
            placeholder={app.t('cmdPlaceholder')}
            aria-label={app.t('cmdPlaceholder')}
            autoComplete="off"
            onChange={(e) => onInput(e.target.value)}
          />
          <button type="button" className="vd-btn vd-btn--ghost vd-btn--sm" onClick={close}>
            ESC<span className="vd-sr"> — {app.t('closeSearch')}</span>
          </button>
        </form>

        <div className="bb-cmdk__body">
          {results.queries?.length > 0 && (
            <>
              <div className="bb-cmdk__label">
                {q.trim() ? app.t('cmdSuggestedQueries') : app.t('cmdTrending')}
              </div>
              <div className="bb-cmdk__chips">
                {results.queries.map((item) => (
                  <button
                    key={item.text}
                    type="button"
                    className="vd-chip"
                    onClick={() => go(item.href)}
                  >
                    # {item.text}
                  </button>
                ))}
              </div>
            </>
          )}

          {results.scoped?.length > 0 && (
            <>
              <div className="bb-cmdk__label">{app.t('cmdScoped')}</div>
              {results.scoped.map((sc) => (
                <Link
                  key={`${sc.brandSlug}-${sc.categorySlug}`}
                  href={sc.href}
                  className="bb-cmdk__item"
                  onClick={close}
                >
                  <span className="vd-badge vd-badge--top">{sc.brand}</span>
                  <strong>{app.locText(sc.category)}</strong>
                  <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>
                    {app.t('resultsCount', { n: sc.count })}
                  </span>
                </Link>
              ))}
            </>
          )}

          {results.categories?.length > 0 && (
            <>
              <div className="bb-cmdk__label">{app.t('cmdCategories')}</div>
              {results.categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={cat.href}
                  className="bb-cmdk__item"
                  onClick={close}
                >
                  <span className="vd-badge vd-badge--cyan">
                    {cat.parent ? app.locText(cat.parent) : app.t('navCategories')}
                  </span>
                  <strong>{app.locText(cat.name)}</strong>
                  <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>
                    {app.t('cmdInStock', { n: cat.inStock })}
                    {cat.onSale > 0 ? ` · ${app.t('cmdOnSale', { n: cat.onSale })}` : ''}
                  </span>
                </Link>
              ))}
            </>
          )}

          {results.products?.length > 0 && (
            <>
              <div className="bb-cmdk__label">{app.t('allDeals')}</div>
              {results.products.map((item) => (
                <Link
                  key={item.slug}
                  href={`/${app.locale}/product/${item.slug}`}
                  className="bb-cmdk__item"
                  onClick={close}
                >
                  <span className="bb-cmdk__thumb">
                    <AsyncPhoto src={item.image} alt={app.locText(item.name)} compact />
                  </span>
                  <span className="vd-stack" style={{ gap: '2px', flex: 1, minWidth: 0 }}>
                    <span className="vd-card__brand">{item.brandName}</span>
                    <strong style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {app.locText(item.name)}
                    </strong>
                  </span>
                  {item.discountPct > 0 && (
                    <span className="vd-badge vd-badge--deal">−{item.discountPct}%</span>
                  )}
                  <span className="vd-mono" style={{ fontWeight: 700, color: 'var(--brand)' }}>
                    {formatCAD(item.bestPrice, app.locale)}
                  </span>
                </Link>
              ))}

              {q.trim() && results.total > results.products.length && (
                <button
                  type="button"
                  className="bb-cmdk__item bb-cmdk__all"
                  onClick={submitSearch}
                >
                  <strong>{app.t('cmdSeeAllResults', { n: results.total, q: q.trim() })}</strong>
                </button>
              )}
            </>
          )}

          {results.brands?.length > 0 && (
            <>
              <div className="bb-cmdk__label">{app.t('navBrands')}</div>
              {results.brands.map((b) => (
                <Link
                  key={b.slug}
                  href={`/${app.locale}/brands/${b.slug}`}
                  className="bb-cmdk__item"
                  onClick={close}
                >
                  <strong>{b.name}</strong>
                  <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>
                    {app.t('resultsCount', { n: b.dealCount })}
                  </span>
                </Link>
              ))}
            </>
          )}

          {results.shops?.length > 0 && (
            <>
              <div className="bb-cmdk__label">{app.t('cmdShops')}</div>
              {results.shops.map((s) => (
                <Link
                  key={s.slug}
                  href={s.href}
                  className="bb-cmdk__item"
                  onClick={close}
                >
                  <strong>{s.name}</strong>
                  <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>
                    {s.city}, {s.province}
                  </span>
                </Link>
              ))}
            </>
          )}

          <div className="bb-cmdk__label">{app.t('cmdQuickActions')}</div>
          <button type="button" className="bb-cmdk__item" onClick={() => go(`/${app.locale}/builder`)}>
            <span className="vd-badge vd-badge--top">LOOK</span>
            <strong>{app.t('builderTitle')}</strong>
            <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>{app.buildKit.length} items</span>
          </button>
          <button type="button" className="bb-cmdk__item" onClick={() => go(`/${app.locale}/compare`)}>
            <span className="vd-badge vd-badge--cyan">VS</span>
            <strong>{app.t('compareTitle')}</strong>
            <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>{app.compareSlugs.length}/4</span>
          </button>
          <button type="button" className="bb-cmdk__item" onClick={() => go(`/${app.locale}/saved`)}>
            <span className="vd-badge vd-badge--deal">♥</span>
            <strong>{app.t('wardrobeTitle')}</strong>
            <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>{app.savedSlugs.length}</span>
          </button>
          <button type="button" className="bb-cmdk__item" onClick={() => go(`/${app.locale}/alerts`)}>
            <span className="vd-badge vd-badge--cyan">BELL</span>
            <strong>{app.t('alertsPageTitle')}</strong>
            <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>{app.alertsCount}</span>
          </button>
          <button type="button" className="bb-cmdk__item" onClick={() => go(`/${app.locale}/mailing-list`)}>
            <span className="vd-badge vd-badge--top">DAILY</span>
            <strong>{app.t('mailingListNavLabel')}</strong>
            <span className="vd-mono vd-muted" style={{ marginLeft: 'auto' }}>{app.t('dailyNewsletterBadge')}</span>
          </button>
          <button
            type="button"
            className="bb-cmdk__item"
            onClick={() => {
              app.toggleTheme();
              close();
            }}
          >
            <span className="vd-badge vd-badge--top">UI</span>
            <strong>{app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')}</strong>
          </button>
        </div>

        <div className="bb-cmdk__foot">
          <span>{app.t('cmdHintEsc')}</span>
          <span>BEST CLOTHING DEALS // {app.currency}</span>
        </div>
      </div>
    </div>
  );
}
