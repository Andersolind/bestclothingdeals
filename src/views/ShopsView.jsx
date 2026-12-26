'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { COUNTRY_LABELS } from '../config/markets.js';

const REGION_BY_COUNTRY = {
  CA: ['ON', 'QC', 'BC', 'AB', 'NS', 'NB', 'MB', 'SK'],
  US: ['CA', 'NY', 'CO', 'WA', 'UT', 'AZ', 'OR', 'TX'],
  GB: ['LDN', 'LAN', 'STS', 'BST', 'SCT', 'WLS'],
  PT: ['LIS', 'PRT', 'BRG', 'COI', 'FAR', 'MAD'],
  IT: ['LOM', 'VEN', 'TAA', 'PIE', 'EMR', 'TOS', 'LAZ'],
};

function isValidClientUrl(raw) {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('.') || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export default function ShopsView({ initialData }) {
  const app = useApp();
  const [shops, setShops] = useState(initialData?.shops || []);
  const [provinces, setProvinces] = useState(initialData?.provinces || []);
  const [countries, setCountries] = useState(initialData?.countries || []);
  const [countryCounts, setCountryCounts] = useState(initialData?.countryCounts || {});
  const [totalShops, setTotalShops] = useState(initialData?.total || initialData?.shops?.length || 0);
  const [totalAllCountries, setTotalAllCountries] = useState(
    initialData?.totalAllCountries || initialData?.total || 0
  );
  const [activeCountry, setActiveCountry] = useState(app.country || 'CA');
  const [activeProvince, setActiveProvince] = useState('ALL');

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [verifiedSiteUrl, setVerifiedSiteUrl] = useState('');
  const [detectedPlatform, setDetectedPlatform] = useState('');
  const [form, setForm] = useState({
    name: '',
    website: '',
    country: app.country || 'CA',
    city: '',
    province: (REGION_BY_COUNTRY[app.country] || REGION_BY_COUNTRY.CA)[0],
    notes: '',
  });

  const shopSeqRef = useRef(0);

  useEffect(() => {
    if (!initialData) return;
    setShops(initialData.shops || []);
    setProvinces(initialData.provinces || []);
    setCountries(initialData.countries || []);
    setCountryCounts(initialData.countryCounts || {});
    setTotalShops(initialData.total || initialData.shops?.length || 0);
    setTotalAllCountries(initialData.totalAllCountries || initialData.total || 0);
    const nextCountry = app.country || 'CA';
    setActiveCountry(nextCountry);
    setActiveProvince('ALL');
    setForm((prev) => ({
      ...prev,
      country: nextCountry,
      province: (REGION_BY_COUNTRY[nextCountry] || REGION_BY_COUNTRY.CA)[0],
    }));
  }, [initialData, app.country]);

  const formRegionList = REGION_BY_COUNTRY[form.country] || REGION_BY_COUNTRY.CA;

  function countryLabel(code) {
    const entry = COUNTRY_LABELS[code];
    return entry ? app.locText(entry) : code;
  }

  async function loadShops(prov = 'ALL', country = activeCountry) {
    const seq = ++shopSeqRef.current;
    try {
      const res = await api.getShops({
        country: country === 'ALL' ? 'ALL' : country,
        province: prov === 'ALL' ? '' : prov,
      });
      if (seq !== shopSeqRef.current) return;
      setShops(res.shops || []);
      setProvinces(res.provinces || []);
      setCountries(res.countries || []);
      setCountryCounts(res.countryCounts || {});
      setTotalShops(res.total || (res.shops || []).length);
      setTotalAllCountries(res.totalAllCountries || res.total || 0);
    } catch {}
  }

  function selectCountry(cc) {
    setActiveCountry(cc);
    setActiveProvince('ALL');
    loadShops('ALL', cc);
  }

  function selectProvince(prov) {
    setActiveProvince(prov);
    loadShops(prov, activeCountry);
  }

  async function submitSuggestion(e) {
    e.preventDefault();
    setSubmitError('');
    if (!isValidClientUrl(form.website)) {
      setSubmitError(app.t('shopUrlInvalidClient'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.suggestShop(form);
      setVerifiedSiteUrl(res?.suggestion?.website || form.website);
      setDetectedPlatform(res?.platform?.platform || res?.suggestion?.platform || '');
      setSubmitted(true);
      app.showToast(app.t('shopSubmittedMsg'));
    } catch (err) {
      setSubmitError(err?.message || app.t('shopUrlInvalidClient'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('navShops')}
        </span>
      </nav>

      <section className="vd-section" style={{ paddingTop: '8px' }}>
        <div className="vd-stack" style={{ gap: '8px' }}>
          <h1 className="vd-display-l">{app.t('shopsTitle')}</h1>
          <p className="vd-lead">{app.t('shopsSub')}</p>
        </div>

        {countries.length > 1 && (
          <div className="vd-row" style={{ gap: '8px' }} role="group" aria-label={app.t('filterCountry')}>
            {countries.map((cc) => (
              <button
                key={cc}
                type="button"
                className="vd-chip"
                aria-pressed={activeCountry === cc}
                onClick={() => selectCountry(cc)}
              >
                {countryLabel(cc)} ({countryCounts[cc] || 0})
              </button>
            ))}
            <button
              type="button"
              className="vd-chip"
              aria-pressed={activeCountry === 'ALL'}
              onClick={() => selectCountry('ALL')}
            >
              {app.t('allCountries')} ({totalAllCountries})
            </button>
          </div>
        )}

        <div className="vd-row" style={{ gap: '8px' }}>
          <button
            type="button"
            className="vd-chip"
            aria-pressed={activeProvince === 'ALL'}
            onClick={() => selectProvince('ALL')}
          >
            {app.t('allProvinces')} ({totalShops})
          </button>
          {provinces.map((prov) => (
            <button
              key={prov}
              type="button"
              className="vd-chip"
              aria-pressed={activeProvince === prov}
              onClick={() => selectProvince(prov)}
            >
              {prov}
            </button>
          ))}
        </div>

        <div
          className="vd-grid-4 bb-shops-grid"
          data-shops-directory=""
          data-locale={app.locale}
          data-country={activeCountry}
        >
          {shops.map((shop) => (
            <div
              key={shop.slug}
              className="vd-card"
              data-vendor-card=""
              data-vendor-slug={shop.slug}
              data-vendor-country={shop.country}
              data-vendor-currency={shop.currency}
              style={{
                padding: '20px',
                gap: '12px',
                ...(shop.partner ? { border: '2px solid var(--brand)', boxShadow: 'var(--pop)' } : {}),
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                <div className="vd-stack" style={{ gap: '4px' }}>
                  <Link
                    href={`/${app.locale}/shops/${shop.slug}`}
                    style={{
                      font: '800 22px/1.15 var(--font-display)',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      minHeight: '26px',
                    }}
                  >
                    {shop.name}
                  </Link>
                  <span className="vd-card__meta">
                    {shop.city}, {shop.province} · {shop.country} ({shop.currency})
                  </span>
                </div>
                {shop.partner ? (
                  <span className="vd-verified-pill vd-verified-pill--partner">★ {app.t('partnerBadge')}</span>
                ) : shop.verified ? (
                  <span className="vd-verified-pill">✓ {app.t('verifiedBadge')}</span>
                ) : null}
              </div>

              <p className="vd-muted" style={{ fontSize: '14px', lineHeight: '20px' }}>
                {app.locText(shop.description)}
              </p>

              <div className="vd-row" style={{ gap: '8px', fontSize: '13px' }}>
                <span className="vd-chip" style={{ minHeight: '28px', fontSize: '12px', cursor: 'default' }}>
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
                {shop.bestPriceWins > 0 && (
                  <span className="vd-badge vd-badge--top" style={{ height: '24px', fontSize: '12px' }}>
                    <span>{app.t('bestPriceWins', { n: shop.bestPriceWins })}</span>
                  </span>
                )}
              </div>

              <div className="vd-card__foot" style={{ paddingTop: '8px', borderTop: '1px solid var(--line)' }}>
                <span className="vd-card__meta">
                  <strong>{app.t('dealsUnit', { n: shop.dealCount })}</strong>
                </span>
                <div className="vd-row" style={{ gap: '8px' }}>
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
            </div>
          ))}
        </div>

        {/* Suggest a Shop Form */}
        <div id="suggest" className="vd-panel" style={{ padding: '28px', marginTop: '24px', maxWidth: '760px' }}>
          <div className="vd-stack" style={{ gap: '6px', marginBottom: '20px' }}>
            <h2 className="vd-heading">{app.t('suggestShopTitle')}</h2>
            <p className="vd-muted">{app.t('suggestShopSub')}</p>
          </div>

          {submitted ? (
            <div className="vd-bpitch" style={{ borderColor: 'var(--go)', background: 'var(--go-soft)' }}>
              <div className="vd-stack" style={{ gap: '4px' }}>
                <strong style={{ color: 'var(--go)' }}>{app.t('shopSubmittedMsg')}</strong>
                {verifiedSiteUrl && (
                  <span className="vd-card__meta" style={{ fontFamily: 'var(--font-mono)' }}>
                    ✓ {app.t('shopVerifiedNote', { url: verifiedSiteUrl })}
                  </span>
                )}
                {detectedPlatform && (
                  <span className="vd-card__meta" style={{ fontFamily: 'var(--font-mono)' }}>
                    ⚙ {app.t('platformDetectedNote', { platform: detectedPlatform })}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <form className="vd-form" onSubmit={submitSuggestion}>
              {submitError && (
                <div className="vd-form-error" role="alert">
                  {submitError}
                </div>
              )}
              <div className="vd-form__row">
                <div className="vd-form__field">
                  <label htmlFor="s-name">{app.t('shopNameLabel')}</label>
                  <input
                    id="s-name"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    type="text"
                    required
                    placeholder="Atelier Saint-Laurent"
                  />
                </div>
                <div className="vd-form__field">
                  <label htmlFor="s-url">{app.t('shopUrlLabel')}</label>
                  <input
                    id="s-url"
                    value={form.website}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, website: e.target.value }));
                      setSubmitError('');
                    }}
                    type="url"
                    required
                    placeholder="https://example.ca"
                  />
                </div>
              </div>
              <div className="vd-form__row">
                <div className="vd-form__field">
                  <label htmlFor="s-country">{app.t('countryLabel')}</label>
                  <select
                    id="s-country"
                    value={form.country}
                    onChange={(e) => {
                      const nextC = e.target.value;
                      const list = REGION_BY_COUNTRY[nextC] || REGION_BY_COUNTRY.CA;
                      setForm((f) => ({
                        ...f,
                        country: nextC,
                        province: list.includes(f.province) ? f.province : list[0],
                      }));
                    }}
                  >
                    <option value="CA">Canada (CAD)</option>
                    <option value="US">United States (USD)</option>
                    <option value="GB">United Kingdom (GBP)</option>
                    <option value="PT">Portugal (EUR)</option>
                    <option value="IT">Italy (EUR)</option>
                  </select>
                </div>
                <div className="vd-form__field">
                  <label htmlFor="s-city">{app.t('cityLabel')}</label>
                  <input
                    id="s-city"
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    type="text"
                    placeholder="Toronto"
                  />
                </div>
                <div className="vd-form__field">
                  <label htmlFor="s-prov">{app.t('provinceLabel')}</label>
                  <select
                    id="s-prov"
                    value={form.province}
                    onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))}
                  >
                    {formRegionList.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="vd-form__field">
                <label htmlFor="s-notes">{app.t('notesLabel')}</label>
                <textarea
                  id="s-notes"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={3}
                />
              </div>
              <button
                type="submit"
                className="vd-btn vd-btn--primary"
                disabled={submitting}
                style={{ alignSelf: 'flex-start' }}
              >
                {submitting ? app.t('validatingShopBtn') : app.t('submitShopBtn')}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
