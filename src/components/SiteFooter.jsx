'use client';

import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import BrandLogo from './BrandLogo.jsx';

export default function SiteFooter() {
  const app = useApp();

  return (
    <footer className="vd-footer">
      <div className="vd-footer__body">
        <div className="vd-footer__about">
          <BrandLogo />
          <p>{app.t('footerAbout')}</p>
          <span className="vd-mono" style={{ color: 'var(--brand)', fontSize: '12px' }}>
            ● {app.t('footerCraft')}
          </span>
        </div>

        <nav className="vd-footer__cols" aria-label="Footer">
          <div>
            <p className="vd-footer__label">{app.t('footerExplore')}</p>
            <ul>
              <li><Link href={`/${app.locale}/deals`}>{app.t('allDeals')}</Link></li>
              <li><Link href={`/${app.locale}/category/outerwear`}>{app.t('footerOuterwear')}</Link></li>
              <li><Link href={`/${app.locale}/category/footwear`}>{app.t('footerFootwear')}</Link></li>
              <li><Link href={`/${app.locale}/category/streetwear`}>{app.t('footerStreetwear')}</Link></li>
              <li><Link href={`/${app.locale}/brands`}>{app.t('footerAllBrands')}</Link></li>
              <li><Link href={`/${app.locale}/shops`}>{app.t('footerAllShops')}</Link></li>
            </ul>
          </div>

          <div>
            <p className="vd-footer__label">{app.t('footerToolsHeading')}</p>
            <ul>
              <li><Link href={`/${app.locale}/builder`}>{app.t('navBuilder')}</Link></li>
              <li><Link href={`/${app.locale}/compare`}>{app.t('compareTitle')}</Link></li>
              <li><Link href={`/${app.locale}/saved`} rel="nofollow">{app.t('wardrobeTitle')}</Link></li>
              <li><Link href={`/${app.locale}/alerts`} rel="nofollow">{app.t('footerAlertsLink')}</Link></li>
              <li><Link href={`/${app.locale}/mailing-list`} rel="nofollow">{app.t('mailingListNavLabel')}</Link></li>
              <li>
                <Link href={`/${app.locale}/signin`} rel="nofollow">
                  {app.user ? app.t('authAccountTitle') : app.t('authSignInTitle')}
                </Link>
              </li>
              <li><Link href={`/${app.locale}/todays-drops`}>{app.t('navTodaysDrops')}</Link></li>
            </ul>
          </div>

          <div>
            <p className="vd-footer__label">{app.t('footerLegal')}</p>
            <ul>
              <li><Link href={`/${app.locale}/about`}>{app.t('footerAboutLink')}</Link></li>
              <li><Link href={`/${app.locale}/faq`}>{app.t('footerFaqLink')}</Link></li>
              <li><Link href={`/${app.locale}/shops#suggest`}>{app.t('footerSuggestShop')}</Link></li>
              <li><Link href="/en-ca">Canada (EN · CAD)</Link></li>
              <li><Link href="/fr-ca">Canada (FR · CAD)</Link></li>
              <li><Link href="/en-us">United States (USD)</Link></li>
              <li><Link href="/en-gb">United Kingdom (GBP)</Link></li>
              <li><Link href="/pt-pt">Portugal (EUR)</Link></li>
              <li><Link href="/it-it">Italy (EUR)</Link></li>
            </ul>
          </div>
        </nav>
      </div>

      <div className="vd-footer__bottom">
        <span>© 2026 BEST CLOTHING DEALS</span>
        <span>{app.t('footerDisclaimer')}</span>
      </div>
    </footer>
  );
}
