'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { formatCAD, formatInt } from '../i18n/messages.js';
import BrandMarquee from '../components/BrandMarquee.jsx';
import LocalVendorsSection from '../components/LocalVendorsSection.jsx';
import ProductCard from '../components/ProductCard.jsx';
import SparklineSvg from '../components/SparklineSvg.jsx';
import NewsletterBand from '../components/NewsletterBand.jsx';
import AsyncPhoto from '../components/AsyncPhoto.jsx';

const QUICK_TAGS = ['Outerwear', 'Hoodies', 'Sneakers', 'Selvedge Denim', 'Merino Wool', 'Boots'];

export default function HomeView({ initialData }) {
  const app = useApp();
  const router = useRouter();
  const [heroQuery, setHeroQuery] = useState('');
  const [activeDiscipline, setActiveDiscipline] = useState('all');
  const [radarSort, setRadarSort] = useState('score');

  useEffect(() => {
    setActiveDiscipline('all');
    if (initialData?.allCatalogPreview?.length) {
      app.hydrateCatalogPreview(initialData.allCatalogPreview);
    }
  }, [initialData, app.hydrateCatalogPreview]);

  const homeData = initialData;
  const visibleRadarCategories = useMemo(
    () => (homeData?.categories || []).filter((c) => c.dealCount > 0),
    [homeData]
  );

  const radarItems = useMemo(() => {
    if (!homeData?.allCatalogPreview) return [];
    let list = homeData.allCatalogPreview;
    if (activeDiscipline !== 'all') {
      list = list.filter((p) => p.categorySlug === activeDiscipline);
    }
    return [...list]
      .sort((a, b) => {
        if (radarSort === 'discount') return b.discountPct - a.discountPct;
        if (radarSort === 'drop') return b.weeklyDropDollars - a.weeklyDropDollars;
        if (radarSort === 'price') return a.bestPrice - b.bestPrice;
        return (b.dealScore || 0) - (a.dealScore || 0);
      })
      .slice(0, 8);
  }, [homeData, activeDiscipline, radarSort]);

  if (!homeData) return null;

  function submitHeroSearch(e) {
    e.preventDefault();
    const q = heroQuery.trim();
    if (!q) {
      router.push(`/${app.locale}/deals`);
    } else {
      router.push(`/${app.locale}/search?q=${encodeURIComponent(q)}`);
    }
  }

  function searchTag(tag) {
    router.push(`/${app.locale}/search?q=${encodeURIComponent(tag)}`);
  }

  const spotlight = homeData.dealOfTheMoment;

  return (
    <div>
      {/* Asymmetric Bento Telemetry Hero */}
      <section className="bb-bento">
        <div className="bb-hero-card">
          <div className="bb-hero-card__top">
            <span className="bb-live-pill">
              <span className="bb-pulse" aria-hidden="true" />
              {app.t('heroBadgeLive')}
            </span>
            <span className="vd-mono vd-muted">{app.market.heroLocation}</span>
          </div>

          <h1 className="vd-display-xl">
            {app.t('heroTitleLine1')}
            <br />
            <span className="vd-accent-grad">{app.t('heroTitleLine2')}</span>
          </h1>

          <p className="vd-lead">{app.t('heroSubNew')}</p>

          <div className="vd-stack" style={{ gap: '12px' }}>
            <form
              role="search"
              aria-label={app.t('searchBtn')}
              className="bb-hero-search"
              onSubmit={submitHeroSearch}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                type="search"
                placeholder={app.t('heroSearchPlaceholder')}
                aria-label={app.t('heroSearchPlaceholder')}
                autoComplete="off"
              />
              <button type="submit" className="vd-btn vd-btn--primary">
                {app.t('searchBtn')}
              </button>
            </form>

            <div className="vd-row" style={{ gap: '8px' }}>
              {QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="vd-chip"
                  onClick={() => searchTag(tag)}
                >
                  # {tag}
                </button>
              ))}
              <Link
                href={`/${app.locale}/builder`}
                className="vd-chip"
                style={{ borderColor: 'var(--brand-border)', color: 'var(--brand)' }}
              >
                ⚡ {app.t('navBuilder')} →
              </Link>
            </div>
          </div>

          <div className="bb-telemetry-grid">
            <div className="bb-metric bb-metric--volt">
              <strong>{formatInt(homeData.stats.dealsCount, app.locale)}</strong>
              <span>{app.t('statDeals')}</span>
            </div>
            <div className="bb-metric">
              <strong>{formatInt(homeData.stats.shopsCount, app.locale)}</strong>
              <span>{app.t('statShops')}</span>
            </div>
            <div className="bb-metric bb-metric--cyan">
              <strong>−{homeData.stats.avgDiscount}%</strong>
              <span>{app.t('statDiscount')}</span>
            </div>
            <div className="bb-metric">
              <strong>
                {app.market.currencySymbol}
                {formatInt(homeData.stats.totalSavingsPool || 21400, app.locale)}
              </strong>
              <span>{app.t('statSavingsPool')}</span>
            </div>
          </div>
        </div>

        {/* Right Spotlight Radar Hit (LCP hero image with priority) */}
        {spotlight && (
          <article className="bb-spotlight">
            <div className="bb-spotlight__head">
              <span className="vd-badge vd-badge--top">{app.t('spotlightLabel')}</span>
              <span className="bb-score" title={app.t('dealScoreTooltip')}>
                {app.t('dealScoreLabel')} {spotlight.dealScore}
              </span>
            </div>

            <Link
              href={`/${app.locale}/product/${spotlight.slug}`}
              className="bb-spotlight__stage"
            >
              <span className="vd-sr">{app.locText(spotlight.name)}</span>
              <AsyncPhoto
                src={spotlight.image}
                alt={app.locText(spotlight.name)}
                priority
                width={520}
                height={380}
              />
              <div className="vd-card__badges" style={{ top: '12px', left: '12px' }}>
                <span className="vd-badge vd-badge--deal vd-badge--lg">
                  −{spotlight.discountPct}%
                </span>
              </div>
            </Link>

            <div className="vd-stack" style={{ gap: '4px' }}>
              <span className="vd-card__brand">{spotlight.brandName}</span>
              <Link
                href={`/${app.locale}/product/${spotlight.slug}`}
                style={{
                  font: '800 26px/1.05 var(--font-display)',
                  textDecoration: 'none',
                  textTransform: 'uppercase',
                }}
              >
                {app.locText(spotlight.name)}
              </Link>
            </div>

            <div className="vd-card__spark">
              <div className="vd-price vd-price--xl">
                <span className="vd-price__now">{formatCAD(spotlight.bestPrice, app.locale)}</span>
                <span className="vd-price__was">{formatCAD(spotlight.regularPrice, app.locale)}</span>
              </div>
              <SparklineSvg points={spotlight.sparkline} width={96} height={30} />
            </div>

            <div className="vd-row" style={{ gap: '8px', marginTop: 'auto' }}>
              <Link
                href={`/${app.locale}/product/${spotlight.slug}`}
                className="vd-btn vd-btn--primary"
                style={{ flex: 1 }}
              >
                {app.t('seeTheDeal')} →
              </Link>
              <button
                type="button"
                className="vd-btn vd-btn--secondary"
                onClick={() => app.toggleCompare(spotlight.slug)}
              >
                {app.compareSlugs.includes(spotlight.slug) ? '✓' : '+'} {app.t('compareBtn')}
              </button>
              <button
                type="button"
                className="vd-btn vd-btn--secondary"
                onClick={() => app.addToBuild(spotlight.slug)}
              >
                + {app.t('navBuilder').split(' ')[0]}
              </button>
            </div>
          </article>
        )}
      </section>

      {/* Instant Live Deals Radar Explorer */}
      <section className="vd-section">
        <div className="vd-section-head">
          <div className="vd-stack" style={{ gap: '4px' }}>
            <span className="vd-eyebrow">{app.t('heroBadgeLive')}</span>
            <h2 className="vd-heading">{app.t('liveExplorerTitle')}</h2>
            <span className="vd-muted" style={{ fontSize: '14.5px' }}>
              {app.t('liveExplorerSub')}
            </span>
          </div>

          <div className="vd-toggle" role="group" aria-label={app.t('sortLabel')}>
            <button type="button" aria-pressed={radarSort === 'score'} onClick={() => setRadarSort('score')}>
              {app.t('dealScoreLabel')}
            </button>
            <button type="button" aria-pressed={radarSort === 'discount'} onClick={() => setRadarSort('discount')}>
              % OFF
            </button>
            <button type="button" aria-pressed={radarSort === 'drop'} onClick={() => setRadarSort('drop')}>
              $ DROP
            </button>
            <button type="button" aria-pressed={radarSort === 'price'} onClick={() => setRadarSort('price')}>
              LOW $
            </button>
          </div>
        </div>

        <div className="vd-row" style={{ gap: '8px' }}>
          <button
            type="button"
            className="vd-chip"
            aria-pressed={activeDiscipline === 'all'}
            onClick={() => setActiveDiscipline('all')}
          >
            {app.t('allDisciplines')} <b>{homeData.allCatalogPreview.length}</b>
          </button>
          {visibleRadarCategories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              className="vd-chip"
              aria-pressed={activeDiscipline === cat.slug}
              onClick={() => setActiveDiscipline(cat.slug)}
            >
              {app.locText(cat.name)} <b>{cat.dealCount}</b>
            </button>
          ))}
        </div>

        <div className="vd-grid-4">
          {radarItems.map((item) => (
            <ProductCard
              key={item.slug}
              product={item}
              metaMode={radarSort === 'drop' ? 'week' : 'shops'}
            />
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '4px' }}>
          <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--secondary">
            {app.t('megaAllDeals')}
          </Link>
        </div>
      </section>

      {/* Discipline Quick Cards */}
      <section className="vd-section" style={{ paddingTop: 0 }}>
        <div className="vd-section-head">
          <h2 className="vd-heading">{app.t('browseDeals')}</h2>
          <Link className="vd-link" href={`/${app.locale}/shops`}>
            {app.t('footerAllShops')} →
          </Link>
        </div>
        <div className="bb-disc-grid">
          {(homeData.browseCategories || []).map((cat) => (
            <Link
              key={cat.slug}
              className="bb-disc"
              href={`/${app.locale}/category/${cat.slug}`}
            >
              <span className="bb-disc__icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {cat.sprite === 'outerwear' ? (
                    <path d="M6 3 2 7l3 2 1-1v13h12V8l1 1 3-2-4-4h-3l-3 4-3-4H6zM12 7v14" />
                  ) : cat.sprite === 'footwear' ? (
                    <path d="M3 16c0 1.7 1.3 3 3 3h13a2 2 0 0 0 2-2v-1c0-1.1-.9-2-2-2h-3l-4-6-3 2-1-2H5l-2 8z" />
                  ) : cat.sprite === 'bottoms' ? (
                    <path d="M6 3h12l1 18h-5l-2-10-2 10H5L6 3z" />
                  ) : cat.sprite === 'bags' ? (
                    <path d="M6 8h12l1 13H5L6 8zm3 0V6a3 3 0 0 1 6 0v2" />
                  ) : cat.sprite === 'activewear' ? (
                    <path d="M13 4a2 2 0 1 0 0 .01M6 12l4-3 3 2 3-3 2 2-4 4 2 6h-3l-2-5-3 5H5l3-6-2-2z" />
                  ) : (
                    <path d="M6 3 2 7l3 2 1-1v13h12V8l1 1 3-2-4-4h-3a3 3 0 0 1-6 0H6z" />
                  )}
                </svg>
              </span>
              <strong>{app.locText(cat.name)}</strong>
              <span className="bb-disc__count">{app.t('dealsUnit', { n: cat.dealCount })}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Biggest Price Drops This Week Band */}
      <div className="vd-band">
        <section className="vd-section">
          <div className="vd-section-head">
            <div className="vd-stack" style={{ gap: '4px' }}>
              <span className="vd-eyebrow">{app.t('priceHistoryEyebrow')}</span>
              <h2 className="vd-heading">{app.t('weeklyDropsTitle')}</h2>
              <span className="vd-muted" style={{ fontSize: '14.5px' }}>
                {app.t('weeklyDropsSub')}
              </span>
            </div>
            <Link className="vd-link" href={`/${app.locale}/todays-drops`}>
              {app.t('seeAllTodaysDrops')}
            </Link>
          </div>

          <div className="vd-grid-4">
            {(homeData.weeklyBigDrops || []).map((item) => (
              <ProductCard key={item.slug} product={item} metaMode="week" />
            ))}
          </div>
        </section>
      </div>

      <BrandMarquee brands={homeData.marqueeBrands} />
      {homeData.localShops?.length > 0 && <LocalVendorsSection shops={homeData.localShops} />}
      <NewsletterBand />
    </div>
  );
}
