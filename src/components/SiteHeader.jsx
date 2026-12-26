'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import BrandLogo from './BrandLogo.jsx';

export default function SiteHeader() {
  const app = useApp();
  const pathname = usePathname() || '/en-ca';
  const router = useRouter();
  const [megaOpen, setMegaOpen] = useState(false);

  useEffect(() => {
    setMegaOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onKeydown(e) {
      if (e.key === 'Escape' && megaOpen) setMegaOpen(false);
    }
    window.addEventListener('keydown', onKeydown);
    return () => window.removeEventListener('keydown', onKeydown);
  }, [megaOpen]);

  function switchLocale(nextLocale) {
    if (app.locale === nextLocale) return;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const fullPath = `${pathname}${search}${hash}`;
    const pathRest = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|\?|#|$)/i.test(fullPath)
      ? fullPath.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)/i, '')
      : '';
    router.push(`/${nextLocale}${pathRest}`);
  }

  return (
    <>
      <header className="bb-header">
        <BrandLogo />

        <nav className="bb-nav" aria-label="Primary navigation">
          <button
            type="button"
            className="bb-nav__link"
            aria-expanded={megaOpen}
            onClick={() => setMegaOpen((o) => !o)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            {app.t('navCategories')}
          </button>

          <Link className="bb-nav__link bb-nav__link--sale" href={`/${app.locale}/todays-drops`} onClick={() => setMegaOpen(false)}>
            {app.t('navTodaysDrops')}
          </Link>

          <Link className="bb-nav__link" href={`/${app.locale}/builder`} onClick={() => setMegaOpen(false)}>
            {app.t('navBuilder')}
            {app.buildKit.length > 0 && <span className="bb-nav__pill">{app.buildKit.length}</span>}
          </Link>

          <Link className="bb-nav__link" href={`/${app.locale}/brands`} onClick={() => setMegaOpen(false)}>
            {app.t('navBrands')}
          </Link>

          <Link className="bb-nav__link" href={`/${app.locale}/shops`} onClick={() => setMegaOpen(false)}>
            {app.t('navShops')}
          </Link>

          <Link
            className="bb-nav__link"
            href={`/${app.locale}/mailing-list`}
            rel="nofollow"
            data-nav-newsletter=""
            onClick={() => setMegaOpen(false)}
          >
            {app.t('navNewsletter')}
          </Link>
        </nav>

        <button
          type="button"
          className="bb-cmd-trigger"
          onClick={() => app.setCommandOpen(true)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="bb-cmd-trigger__label">{app.t('cmdSearchTrigger')}</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>

        <div className="bb-actions">
          <Link
            href={`/${app.locale}/saved`}
            rel="nofollow"
            className="vd-icon-btn bb-act-icon"
            title={app.t('navWardrobe')}
          >
            <span className="vd-sr">{app.t('navWardrobe')}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            {app.savedSlugs.length > 0 && (
              <span className="vd-bell__dot vd-bell__dot--cyan">{app.savedSlugs.length}</span>
            )}
          </Link>

          <Link
            href={`/${app.locale}/alerts`}
            rel="nofollow"
            className="vd-icon-btn bb-act-icon"
            title={app.t('navAlerts')}
          >
            <span className="vd-sr">{app.t('navAlerts')}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {app.alertsCount > 0 && <span className="vd-bell__dot">{app.alertsCount}</span>}
          </Link>

          <div className="vd-toggle bb-locale-toggle" role="group" aria-label="Region and language">
            <button type="button" aria-pressed={app.locale === 'fr-ca'} title="Canada (Français · CAD)" onClick={() => switchLocale('fr-ca')}>FR</button>
            <button type="button" aria-pressed={app.locale === 'en-ca'} title="Canada (English · CAD)" onClick={() => switchLocale('en-ca')}>EN</button>
            <button type="button" aria-pressed={app.locale === 'en-us'} title="United States (USD)" onClick={() => switchLocale('en-us')}>US</button>
            <button type="button" aria-pressed={app.locale === 'en-gb'} title="United Kingdom (GBP)" onClick={() => switchLocale('en-gb')}>UK</button>
            <button type="button" aria-pressed={app.locale === 'pt-pt'} title="Portugal (EUR · IVA incl.)" onClick={() => switchLocale('pt-pt')}>PT</button>
            <button type="button" aria-pressed={app.locale === 'it-it'} title="Italy (EUR · IVA incl.)" onClick={() => switchLocale('it-it')}>IT</button>
          </div>

          {app.user?.isAdmin && (
            <Link
              href={`/${app.locale}/admin`}
              rel="nofollow"
              className="vd-icon-btn bb-act-icon"
              title={app.t('adminTitle')}
              data-header-admin=""
            >
              <span className="vd-sr">{app.t('adminTitle')}</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </Link>
          )}

          <Link
            href={`/${app.locale}/signin`}
            rel="nofollow"
            className={`vd-icon-btn bb-act-icon${app.user ? ' bb-act-icon--authed' : ''}`}
            title={app.user ? `${app.t('authAccountTitle')} (${app.user.name})` : app.t('authSignInTitle')}
            data-header-signin=""
          >
            <span className="vd-sr">{app.user ? app.t('authAccountTitle') : app.t('authSignInTitle')}</span>
            {app.user ? (
              <span className="bb-user-monogram" aria-hidden="true">
                {(app.user.name || app.user.email || 'U').slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            )}
          </Link>

          <button
            type="button"
            className="vd-icon-btn bb-act-icon"
            aria-label={app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')}
            title={app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')}
            onClick={() => app.toggleTheme()}
          >
            {app.theme === 'dark' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
          </button>
        </div>

        {megaOpen && (
          <div className="vd-mega" role="region" aria-label="Categories">
            <div className="vd-section-head">
              <span className="vd-eyebrow">{app.t('dealsByCategory')}</span>
              <Link className="vd-link" href={`/${app.locale}/deals`} onClick={() => setMegaOpen(false)}>
                {app.t('megaAllDeals')}
              </Link>
            </div>
            <div className="vd-mega__grid">
              {app.categories.slice(0, 6).map((cat) => (
                <div key={cat.slug} className="vd-mega__col">
                  <Link
                    className="vd-mega__title"
                    href={`/${app.locale}/category/${cat.slug}`}
                    onClick={() => setMegaOpen(false)}
                  >
                    <span>{app.locText(cat.name)}</span>
                    <span className="vd-mega__deals">{cat.dealCount}</span>
                  </Link>
                  <ul>
                    {(cat.subcategories || [])
                      .filter((s) => s.dealCount > 0)
                      .map((sub) => (
                        <li key={sub.slug}>
                          <Link
                            href={`/${app.locale}/category/${sub.slug}`}
                            onClick={() => setMegaOpen(false)}
                          >
                            {app.locText(sub.name)}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            {app.categories.length > 6 && (
              <div className="vd-row" style={{ borderTop: '1px solid var(--line)', paddingTop: '14px' }}>
                {app.categories.slice(6).map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/${app.locale}/category/${cat.slug}`}
                    className="vd-chip"
                    onClick={() => setMegaOpen(false)}
                  >
                    {app.locText(cat.name)} <b>{cat.dealCount}</b>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {megaOpen && <div className="vd-scrim" onClick={() => setMegaOpen(false)} />}

      <nav className="bb-m-nav" aria-label="Mobile quick links">
        <button
          type="button"
          className="bb-nav__link"
          aria-expanded={megaOpen}
          onClick={() => setMegaOpen((o) => !o)}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          {app.t('navCategories')}
        </button>
        <Link className="bb-nav__link" href={`/${app.locale}/deals`}>{app.t('navExplore')}</Link>
        <Link className="bb-nav__link bb-nav__link--sale" href={`/${app.locale}/todays-drops`}>{app.t('navTodaysDrops')}</Link>
        <Link className="bb-nav__link" href={`/${app.locale}/builder`}>{app.t('navBuilder')}</Link>
        <Link className="bb-nav__link" href={`/${app.locale}/compare`}>{app.t('navCompare')}</Link>
        <Link className="bb-nav__link" href={`/${app.locale}/brands`}>{app.t('navBrands')}</Link>
        <Link className="bb-nav__link" href={`/${app.locale}/shops`}>{app.t('navShops')}</Link>
        <Link className="bb-nav__link" href={`/${app.locale}/mailing-list`} rel="nofollow">{app.t('navNewsletter')}</Link>
      </nav>
    </>
  );
}
