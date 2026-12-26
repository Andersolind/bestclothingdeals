'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { trackEvent } from '../utils/analytics.js';

export default function NewsletterBand() {
  const app = useApp();
  const [email, setEmail] = useState(app.user?.email || '');
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (app.user?.email && !email) setEmail(app.user.email);
  }, [app.user?.email, email]);

  const quickCategories = (app.categories || []).slice(0, 6);

  function toggleCat(slug) {
    setSelectedCategories((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.subscribeNewsletter({
        email,
        locale: app.locale,
        frequency: 'daily',
        followedCategories: selectedCategories,
        followedBrands: app.followedBrands || [],
      });
      trackEvent('newsletter_signup', {
        locale: app.locale,
        frequency: 'daily',
        followed_categories: selectedCategories.length,
      });
      setDone(true);
      app.showToast(app.t('newsletterDoneTitle'));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="vd-news" aria-labelledby="news-title" data-newsletter-band="">
      <div className="vd-news__inner">
        <span className="vd-news__icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </span>
        <span className="vd-eyebrow" style={{ marginBottom: '4px' }}>
          DAILY DROPS NEWSLETTER · OPTIONAL SIGN-UP
        </span>
        <h2 id="news-title" className="vd-news__title">
          {app.t('newsletterTitle')}
        </h2>
        <p className="vd-news__text">{app.t('newsletterText')}</p>

        <ul className="bb-news-highlights" aria-label="Included in every daily email">
          <li>Verified prices &amp; dollar savings</li>
          <li>180-day low/high &amp; Deal Score</li>
          <li>In-stock sizes &amp; boutique shipping</li>
        </ul>

        {done ? (
          <div className="vd-news__done" data-newsletter-done="">
            <strong>{app.t('newsletterDoneTitle')}</strong>
            <p style={{ margin: '4px 0 10px' }}>{app.t('newsletterDoneText')}</p>
            <Link
              href={`/${app.locale}/mailing-list`}
              rel="nofollow"
              className="vd-btn vd-btn--secondary vd-btn--sm"
            >
              {app.t('mailingCustomizeBtn')} →
            </Link>
          </div>
        ) : (
          <form className="vd-news__form" onSubmit={submit}>
            <div className="vd-news__row">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
                className="vd-news__input"
                placeholder={app.t('newsletterPlaceholder')}
                aria-label={app.t('emailLabel')}
              />
              <button
                type="submit"
                className="vd-btn vd-btn--primary"
                disabled={submitting}
                data-newsletter-submit=""
              >
                {app.t('newsletterBtn')}
              </button>
            </div>

            {quickCategories.length > 0 && (
              <div
                className="bb-news-chips"
                role="group"
                aria-label={app.t('mailingQuickPickLabel')}
              >
                <span className="bb-news-chips__label">{app.t('mailingQuickPickLabel')}:</span>
                {quickCategories.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    className="bb-follow-chip"
                    aria-pressed={selectedCategories.includes(cat.slug)}
                    data-news-cat={cat.slug}
                    onClick={() => toggleCat(cat.slug)}
                  >
                    {app.locText(cat.name)}
                  </button>
                ))}
              </div>
            )}

            <div style={{ marginTop: '12px' }}>
              <Link
                href={`/${app.locale}/mailing-list`}
                rel="nofollow"
                className="vd-link"
                style={{ fontSize: '13px', whiteSpace: 'normal', textAlign: 'center' }}
              >
                {app.t('mailingCustomizeLink')} →
              </Link>
            </div>

            {error && (
              <p style={{ color: 'var(--deal-ink)', fontWeight: 700, marginTop: '8px' }}>
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
