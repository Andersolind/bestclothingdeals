'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { trackEvent } from '../utils/analytics.js';

export default function MailingListView({ initialData = null }) {
  const app = useApp();
  const searchParams = useSearchParams();
  const manageToken = String(searchParams?.get('token') || '').trim();
  const unsubscribeToken = String(searchParams?.get('unsubscribe') || '').trim();

  const initSub = initialData?.subscriber || {};
  const [email, setEmail] = useState(initSub.email || app.user?.email || '');
  const [prefLocale, setPrefLocale] = useState(initSub.locale || app.locale || 'en-ca');
  const [frequency, setFrequency] = useState(initSub.frequency || 'daily');
  const [minDiscountPct, setMinDiscountPct] = useState(initSub.minDiscountPct ?? 20);
  const [includeRecordLows, setIncludeRecordLows] = useState(initSub.includeRecordLows !== false);
  const [followedCategories, setFollowedCategories] = useState(initSub.followedCategories || []);
  const [followedBrands, setFollowedBrands] = useState(initSub.followedBrands || []);
  const [followedShops, setFollowedShops] = useState(initSub.followedShops || []);
  const [subscribed, setSubscribed] = useState(Boolean(initialData?.subscribed));
  const [unsubscribedDone, setUnsubscribedDone] = useState(false);

  const [options, setOptions] = useState(
    initialData?.options || { categories: [], brands: [], shops: [] }
  );
  const [userFollowedBrands, setUserFollowedBrands] = useState(
    initialData?.userFollowedBrands || []
  );
  const [preview, setPreview] = useState(initialData?.matchedDealsPreview || null);
  const [emailPreview, setEmailPreview] = useState(initialData?.emailPreview || null);
  const [previewView, setPreviewView] = useState('details');
  const [brandQuery, setBrandQuery] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const filteredBrands = useMemo(() => {
    const q = brandQuery.trim().toLowerCase();
    const list = options.brands || [];
    if (!q) return list.slice(0, 30);
    return list.filter((b) => b.name.toLowerCase().includes(q) || b.slug.includes(q)).slice(0, 30);
  }, [brandQuery, options.brands]);

  const refreshPreviewWith = useCallback(
    async (overrides = {}) => {
      try {
        const res = await api.previewNewsletterMatches({
          email,
          locale: prefLocale,
          frequency,
          minDiscountPct,
          includeRecordLows,
          followedCategories,
          followedBrands,
          followedShops,
          ...overrides,
        });
        setPreview(res.matchedDealsPreview);
        if (res.emailPreview) setEmailPreview(res.emailPreview);
      } catch {}
    },
    [email, prefLocale, frequency, minDiscountPct, includeRecordLows, followedCategories, followedBrands, followedShops]
  );

  const loadPreferences = useCallback(async () => {
    setErrorMsg('');
    try {
      if (unsubscribeToken) {
        const res = await api.unsubscribeNewsletter({ token: unsubscribeToken });
        setEmail(res.email || '');
        setSubscribed(false);
        setUnsubscribedDone(true);
        return;
      }

      const res = await api.getNewsletterPreferences({
        locale: app.locale,
        ...(manageToken ? { token: manageToken } : {}),
      });
      const sub = res.subscriber || {};
      setEmail(sub.email || app.user?.email || '');
      setPrefLocale(sub.locale || app.locale || 'en-ca');
      setFrequency(sub.frequency || 'daily');
      setMinDiscountPct(sub.minDiscountPct ?? 20);
      setIncludeRecordLows(sub.includeRecordLows !== false);
      setFollowedCategories([...(sub.followedCategories || [])]);
      setFollowedBrands([...(sub.followedBrands || [])]);
      setFollowedShops([...(sub.followedShops || [])]);
      setSubscribed(Boolean(res.subscribed));
      if (res.options) setOptions(res.options);
      setUserFollowedBrands(res.userFollowedBrands || []);
      setPreview(res.matchedDealsPreview || null);
      setEmailPreview(res.emailPreview || null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }, [app.locale, app.user?.email, manageToken, unsubscribeToken]);

  useEffect(() => {
    if (manageToken || unsubscribeToken || app.user?.email) {
      loadPreferences();
    }
  }, [manageToken, unsubscribeToken, app.user?.email, loadPreferences]);

  function toggleChip(key, list, setter, slug) {
    const next = list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug];
    setter(next);
    refreshPreviewWith({ [key]: next });
  }

  function syncFollowedBrands() {
    const merged = [...new Set([...followedBrands, ...userFollowedBrands])];
    setFollowedBrands(merged);
    refreshPreviewWith({ followedBrands: merged });
  }

  async function handleSave(e) {
    if (e) e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const payload = {
        email,
        locale: prefLocale,
        frequency,
        minDiscountPct,
        includeRecordLows,
        followedCategories,
        followedBrands,
        followedShops,
        ...(manageToken ? { token: manageToken } : {}),
      };
      const res = subscribed
        ? await api.updateNewsletterPreferences(payload)
        : await api.subscribeNewsletter(payload);

      setSubscribed(true);
      setUnsubscribedDone(false);
      if (res.matchedDealsPreview) setPreview(res.matchedDealsPreview);
      if (res.emailPreview) setEmailPreview(res.emailPreview);
      setStatusMsg(
        res.alreadySubscribed
          ? 'Your Daily Drops Newsletter preferences have been saved!'
          : 'Subscribed! Check your inbox for today’s detailed Daily Drops welcome email.'
      );
      trackEvent('newsletter_signup', {
        locale: prefLocale,
        frequency,
        followed_categories: followedCategories.length,
        followed_brands: followedBrands.length,
        followed_shops: followedShops.length,
      });
      app.showToast('Daily Drops Newsletter saved!');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUnsubscribe() {
    setSaving(true);
    setErrorMsg('');
    try {
      await api.unsubscribeNewsletter(manageToken ? { token: manageToken } : {});
      setSubscribed(false);
      setUnsubscribedDone(true);
      app.showToast('Unsubscribed from Daily Drops Newsletter.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResubscribe() {
    setUnsubscribedDone(false);
    await loadPreferences();
    await handleSave();
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('mailingListNavLabel')}
        </span>
      </nav>

      <section className="vd-section bb-mailing-section" data-mailing-list-page="">
        {unsubscribedDone ? (
          <div className="vd-panel bb-mailing-unsub" data-mailing-unsubscribed="">
            <span className="vd-eyebrow">NEWSLETTER UPDATED</span>
            <h1 className="vd-display-l" style={{ margin: 0 }}>
              You have been unsubscribed
            </h1>
            <p className="vd-muted" style={{ fontSize: '15px', maxWidth: '600px' }}>
              <strong className="vd-mono">{email}</strong> will no longer receive Daily Drops Newsletter emails.
              You can still browse every page on Best Clothing Deals freely — or re-activate your daily drops email anytime below.
            </p>
            <div className="vd-row" style={{ gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="vd-btn vd-btn--primary"
                disabled={saving}
                data-mailing-resubscribe=""
                onClick={handleResubscribe}
              >
                Re-subscribe to Daily Drops
              </button>
              <Link href={`/${app.locale}/todays-drops`} className="vd-btn vd-btn--secondary">
                Browse Today’s Drops
              </Link>
              <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--secondary">
                Browse All Deals
              </Link>
            </div>
          </div>
        ) : (
          <div className="bb-mailing-grid">
            <form className="vd-panel bb-mailing-card" onSubmit={handleSave}>
              <div className="vd-stack" style={{ gap: '6px' }}>
                <div className="vd-row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="vd-eyebrow">DAILY DROPS NEWSLETTER · OPTIONAL SIGN-UP</span>
                  <span
                    className={`vd-badge ${subscribed ? 'vd-badge--top' : 'vd-badge--cyan'}`}
                    data-mailing-status-badge=""
                  >
                    {subscribed ? '✓ Subscribed' : 'Free daily email'}
                  </span>
                </div>
                <h1 className="vd-display-l" style={{ margin: 0 }}>
                  Daily Drops &amp; Deal Details in Your Inbox
                </h1>
                <p className="vd-muted" style={{ fontSize: '14.5px', margin: 0 }}>
                  Every page on Best Clothing Deals is completely open to browse without signing up. Join here only if you want our daily email showing verified price drops, exact dollar savings, 180-day record lows, sizes in stock, and boutique shipping details.
                </p>
              </div>

              {statusMsg && (
                <div className="bb-auth-notice bb-auth-notice--ok" role="status" data-mailing-status-msg="">
                  {statusMsg}
                </div>
              )}
              {errorMsg && (
                <div className="vd-form-error" role="alert">
                  {errorMsg}
                </div>
              )}

              <div className="vd-form__row">
                <div className="vd-form__field">
                  <label htmlFor="ml-email">Delivery email</label>
                  <input
                    id="ml-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    required
                    readOnly={Boolean(app.user?.email || manageToken)}
                    placeholder="info@bestclothingdeals.ca"
                  />
                </div>
                <div className="vd-form__field">
                  <label htmlFor="ml-locale">Market &amp; currency</label>
                  <select
                    id="ml-locale"
                    value={prefLocale}
                    onChange={(e) => {
                      setPrefLocale(e.target.value);
                      refreshPreviewWith({ locale: e.target.value });
                    }}
                  >
                    <option value="en-ca">Canada (English · CAD)</option>
                    <option value="fr-ca">Canada (Français · CAD)</option>
                    <option value="en-us">United States (USD)</option>
                    <option value="en-gb">United Kingdom (GBP)</option>
                    <option value="pt-pt">Portugal (EUR)</option>
                    <option value="it-it">Italy (EUR)</option>
                  </select>
                </div>
              </div>

              <div className="vd-form__row">
                <div className="vd-form__field">
                  <label htmlFor="ml-frequency">Newsletter cadence</label>
                  <select
                    id="ml-frequency"
                    value={frequency}
                    data-ml-frequency=""
                    onChange={(e) => {
                      setFrequency(e.target.value);
                      refreshPreviewWith({ frequency: e.target.value });
                    }}
                  >
                    <option value="daily">Daily Drops Newsletter (Every morning)</option>
                    <option value="drops_only">Daily Fresh Drops &amp; 180d Record Lows Only</option>
                    <option value="weekly">Weekly Roundup (Mondays)</option>
                  </select>
                </div>
                <div className="vd-form__field">
                  <label htmlFor="ml-min-discount">Minimum discount</label>
                  <select
                    id="ml-min-discount"
                    value={minDiscountPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setMinDiscountPct(val);
                      refreshPreviewWith({ minDiscountPct: val });
                    }}
                  >
                    <option value={0}>Any price / all drops</option>
                    <option value={10}>At least 10% off</option>
                    <option value={20}>At least 20% off (Recommended)</option>
                    <option value={30}>At least 30% off</option>
                    <option value={40}>At least 40% off (Deep discounts)</option>
                  </select>
                </div>
              </div>

              <label className="bb-auth-check" htmlFor="ml-record-lows">
                <input
                  id="ml-record-lows"
                  checked={includeRecordLows}
                  type="checkbox"
                  onChange={(e) => {
                    setIncludeRecordLows(e.target.checked);
                    refreshPreviewWith({ includeRecordLows: e.target.checked });
                  }}
                />
                <span>Always include 180-day record lows matching my follows</span>
              </label>

              <div className="bb-follow-group">
                <div className="vd-row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="vd-eyebrow">
                    1. CATEGORIES TO FOLLOW ({followedCategories.length || 'ALL'})
                  </span>
                  {followedCategories.length > 0 && (
                    <button
                      type="button"
                      className="vd-btn vd-btn--ghost vd-btn--sm"
                      onClick={() => {
                        setFollowedCategories([]);
                        refreshPreviewWith({ followedCategories: [] });
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="bb-follow-chips" role="group" aria-label="Categories to follow">
                  {(options.categories || []).map((cat) => (
                    <button
                      key={cat.slug}
                      type="button"
                      className="bb-follow-chip"
                      aria-pressed={followedCategories.includes(cat.slug)}
                      data-ml-cat={cat.slug}
                      onClick={() =>
                        toggleChip('followedCategories', followedCategories, setFollowedCategories, cat.slug)
                      }
                    >
                      {app.locText(cat.name)}
                      <span className="bb-follow-chip__count">{cat.dealCount}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bb-follow-group">
                <div className="vd-row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="vd-eyebrow">2. BRANDS TO FOLLOW ({followedBrands.length})</span>
                  <div className="vd-row" style={{ gap: '6px' }}>
                    {userFollowedBrands.length > 0 && (
                      <button
                        type="button"
                        className="vd-btn vd-btn--secondary vd-btn--sm"
                        data-ml-sync-brands=""
                        onClick={syncFollowedBrands}
                      >
                        Sync my {userFollowedBrands.length} followed brands
                      </button>
                    )}
                    {followedBrands.length > 0 && (
                      <button
                        type="button"
                        className="vd-btn vd-btn--ghost vd-btn--sm"
                        onClick={() => {
                          setFollowedBrands([]);
                          refreshPreviewWith({ followedBrands: [] });
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <label className="vd-sr" htmlFor="ml-brand-search">
                  Filter brands
                </label>
                <input
                  id="ml-brand-search"
                  value={brandQuery}
                  onChange={(e) => setBrandQuery(e.target.value)}
                  type="search"
                  className="vd-facet-search"
                  placeholder="Search brands (e.g. Nike, Reigning Champ, ASICS, Kotn…)"
                />
                <div className="bb-follow-chips bb-follow-chips--scroll" role="group" aria-label="Brands to follow">
                  {filteredBrands.map((b) => (
                    <button
                      key={b.slug}
                      type="button"
                      className="bb-follow-chip"
                      aria-pressed={followedBrands.includes(b.slug)}
                      data-ml-brand={b.slug}
                      onClick={() =>
                        toggleChip('followedBrands', followedBrands, setFollowedBrands, b.slug)
                      }
                    >
                      {b.name}
                      <span className="bb-follow-chip__count">{b.dealCount}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bb-follow-group">
                <div className="vd-row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="vd-eyebrow">3. BOUTIQUES TO FOLLOW ({followedShops.length})</span>
                  {followedShops.length > 0 && (
                    <button
                      type="button"
                      className="vd-btn vd-btn--ghost vd-btn--sm"
                      onClick={() => {
                        setFollowedShops([]);
                        refreshPreviewWith({ followedShops: [] });
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="bb-follow-chips bb-follow-chips--scroll" role="group" aria-label="Boutiques to follow">
                  {(options.shops || []).map((s) => (
                    <button
                      key={s.slug}
                      type="button"
                      className="bb-follow-chip"
                      aria-pressed={followedShops.includes(s.slug)}
                      data-ml-shop={s.slug}
                      onClick={() =>
                        toggleChip('followedShops', followedShops, setFollowedShops, s.slug)
                      }
                    >
                      {s.name}
                      <span className="bb-follow-chip__count">{s.country}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="vd-row"
                style={{ justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', paddingTop: '12px', borderTop: '1px solid var(--line)' }}
              >
                <button
                  type="submit"
                  className="vd-btn vd-btn--primary"
                  disabled={saving}
                  data-mailing-save=""
                >
                  {saving
                    ? 'Saving…'
                    : subscribed
                      ? 'Save Daily Newsletter Preferences'
                      : 'Join Daily Drops Newsletter'}
                </button>
                {subscribed && (
                  <button
                    type="button"
                    className="vd-btn vd-btn--ghost vd-btn--sm"
                    style={{ color: 'var(--stop)' }}
                    disabled={saving}
                    data-mailing-unsubscribe-btn=""
                    onClick={handleUnsubscribe}
                  >
                    Unsubscribe
                  </button>
                )}
              </div>
            </form>

            {/* Right Column: Live Detailed Daily Email Preview */}
            <aside className="vd-panel bb-mailing-preview" data-mailing-preview="">
              <div className="vd-stack" style={{ gap: '8px' }}>
                <div className="vd-row" style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="vd-eyebrow">LIVE DAILY EMAIL PREVIEW</span>
                  <div className="vd-toggle" role="group" aria-label="Email preview mode">
                    <button
                      type="button"
                      aria-pressed={previewView === 'details'}
                      data-preview-mode="details"
                      onClick={() => setPreviewView('details')}
                    >
                      Drop Details
                    </button>
                    <button
                      type="button"
                      aria-pressed={previewView === 'email'}
                      data-preview-mode="email"
                      onClick={() => setPreviewView('email')}
                    >
                      Exact Email
                    </button>
                  </div>
                </div>

                <h2 className="vd-heading" style={{ margin: 0 }}>
                  What Shows Up in Your Email
                </h2>

                {emailPreview?.subject && (
                  <div className="bb-email-meta" data-email-preview-meta="">
                    <div className="bb-email-meta__row">
                      <span className="bb-email-meta__label">Subject:</span>
                      <strong data-email-preview-subject="">{emailPreview.subject}</strong>
                    </div>
                    {emailPreview.editionDateFormatted && (
                      <div className="bb-email-meta__row">
                        <span className="bb-email-meta__label">Edition:</span>
                        <span className="vd-mono">
                          {emailPreview.editionDateFormatted} · {preview?.currency || 'CAD'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {preview?.marketBriefing && (
                  <div className="bb-briefing-grid" data-email-briefing="">
                    <div className="bb-briefing-stat">
                      <strong>{preview.marketBriefing.freshDropsCount}</strong>
                      <span>Today’s drops</span>
                    </div>
                    <div className="bb-briefing-stat">
                      <strong>{preview.marketBriefing.recordLowsCount}</strong>
                      <span>180d lows</span>
                    </div>
                    <div className="bb-briefing-stat">
                      <strong>−{preview.marketBriefing.avgDiscountPct}%</strong>
                      <span>Avg off</span>
                    </div>
                    <div className="bb-briefing-stat">
                      <strong>{preview.marketBriefing.trackedShopsCount}</strong>
                      <span>Boutiques</span>
                    </div>
                  </div>
                )}

                <p className="vd-muted" style={{ fontSize: '13.5px', margin: 0 }}>
                  {preview?.hasExplicitFollows && !preview?.usedMarketFallback ? (
                    <>
                      Showing <strong>{preview.deals.length}</strong> detailed drops matched directly to your follows ({preview.strictMatchCount} total in stock).
                    </>
                  ) : preview?.usedMarketFallback ? (
                    <>
                      No deals match every filter right now — your daily email will feature top market drops until your follows drop below -{minDiscountPct}%.
                    </>
                  ) : (
                    <>
                      Following all categories — showing top-scored daily drops &amp; 180-day record lows in {preview?.currency || 'CAD'}.
                    </>
                  )}
                </p>
              </div>

              {previewView === 'email' && emailPreview?.html ? (
                <div className="bb-email-frame-wrap" data-email-html-preview="">
                  <iframe
                    srcDoc={emailPreview.html}
                    title="Exact Daily Drops Newsletter HTML email preview"
                    className="bb-email-iframe"
                    sandbox=""
                  />
                </div>
              ) : preview?.deals?.length > 0 ? (
                <div className="bb-mailing-preview__list">
                  {preview.deals.map((deal) => (
                    <Link
                      key={deal.slug}
                      href={`/${app.locale}/product/${deal.slug}`}
                      className="bb-mailing-deal bb-mailing-deal--detailed"
                      data-mailing-preview-item=""
                    >
                      <div className="vd-stack" style={{ gap: '6px', minWidth: 0, flex: 1 }}>
                        <div className="vd-row" style={{ gap: '5px', flexWrap: 'wrap' }}>
                          {deal.discountPct > 0 && (
                            <span className="bb-status-pill bb-status-pill--warn">-{deal.discountPct}%</span>
                          )}
                          {deal.dailyDropDollars > 0 && (
                            <span className="bb-status-pill bb-status-pill--ok">
                              Dropped -{deal.formattedDailyDrop} today
                            </span>
                          )}
                          {deal.isRecordLow && (
                            <span className="bb-status-pill bb-status-pill--ok">180d Record Low</span>
                          )}
                          <span className="bb-status-pill bb-status-pill--muted">
                            Score {deal.dealScore}/100
                          </span>
                          {(deal.matchReasons || []).slice(0, 1).map((r) => (
                            <span key={r} className="bb-status-pill bb-status-pill--muted">
                              {r}
                            </span>
                          ))}
                        </div>

                        <div className="vd-stack" style={{ gap: '2px' }}>
                          <span className="vd-mono vd-muted" style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                            {deal.brandName}
                            {deal.categoryName ? ` · ${deal.categoryName}` : ''}
                          </span>
                          <strong style={{ fontSize: '14.5px', color: 'var(--ink)' }}>
                            {app.locText(deal.name)}
                          </strong>
                          {deal.summary && (
                            <span className="vd-muted" style={{ fontSize: '12.5px', lineHeight: 1.4 }}>
                              {deal.summary.slice(0, 110)}
                            </span>
                          )}
                        </div>

                        <div className="bb-mailing-deal__price vd-mono">
                          <strong style={{ color: 'var(--brand)', fontSize: '15px' }}>{deal.formattedPrice}</strong>
                          {deal.regularPrice > deal.bestPrice && (
                            <>
                              <span className="vd-muted">
                                {' · '}
                                <s>{deal.formattedRegularPrice}</s>
                              </span>
                              <span className="bb-mailing-deal__save"> · Save {deal.formattedSavings}</span>
                            </>
                          )}
                        </div>

                        <div className="bb-mailing-deal__specs">
                          <span>
                            <strong>180d range:</strong> {deal.formattedAllTimeLow}–{deal.formattedAllTimeHigh}
                          </span>
                          <span>
                            <strong>Boutique:</strong> {deal.bestShopName}
                            {deal.bestShopCity ? ` (${deal.bestShopCity})` : ''} · {deal.inStockShopCount} in stock
                          </span>
                          <span>
                            <strong>Shipping:</strong>{' '}
                            {deal.bestShopShippingNote || `Free over ${deal.formattedFreeShipMin}`}
                          </span>
                          {deal.availableSizes?.length > 0 && (
                            <span>
                              <strong>Sizes:</strong> {deal.availableSizes.join(', ')}
                            </span>
                          )}
                          {deal.colors?.length > 0 && (
                            <span>
                              <strong>Colors:</strong> {deal.colors.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="vd-muted" style={{ fontSize: '13.5px' }}>
                  Lower the minimum discount or select more categories/brands to see matching drops.
                </p>
              )}
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
