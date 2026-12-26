'use client';

import { useApp } from '../context/AppContext.jsx';
import { formatCAD, formatInt } from '../i18n/messages.js';

export default function PriceBarometer({ barometer, discountPct = 0 }) {
  const app = useApp();
  if (!barometer) return null;

  const clampedPct = Math.max(8, Math.min(92, barometer.positionPct ?? 10));
  const verdictLabel =
    barometer.verdict === 'record'
      ? app.t('verdictRecord')
      : barometer.verdict === 'good'
        ? app.t('verdictGood')
        : barometer.verdict === 'high'
          ? app.t('verdictHigh')
          : app.t('verdictAverage');

  const headlineText =
    barometer.verdict === 'record'
      ? app.t('barometerRecordHeadline')
      : barometer.verdict === 'good'
        ? app.t('barometerGoodHeadline')
        : barometer.verdict === 'high'
          ? app.t('barometerHighHeadline')
          : app.t('barometerAverageHeadline');

  return (
    <section className={`vd-baro is-${barometer.verdict}`} aria-label="Price barometer">
      <div className="vd-baro__verdict">
        <span className="vd-eyebrow">{app.t('barometerQuestion')}</span>
        <div className="vd-baro__line">
          <span className="vd-baro__pill">
            {barometer.verdict === 'record' && (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#ff5a1f" stroke="#140a05" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2c.5 3.5-2 5.5-2 8a4 4 0 0 0 8 0c0-3-2-5.5-2-8 2.5 2 5 5.5 5 10a9 9 0 0 1-18 0c0-4.5 3-8 6-10 .5 2 1.5 3 3 0z" />
              </svg>
            )}
            {verdictLabel}
          </span>
          <strong className="vd-baro__headline">{headlineText}</strong>
        </div>
        <p className="vd-baro__detail">
          {app.t('goodDealInsight', { amt: formatInt(barometer.savingsDollars, app.locale), pct: discountPct })}
        </p>
      </div>

      <div className="vd-baro__gauge">
        <div className="vd-baro__track-box">
          <div className="vd-baro__tip" style={{ left: `${clampedPct}%` }}>
            <span>{formatCAD(barometer.currentPrice, app.locale)}</span>
          </div>
          <div className="vd-baro__track">
            <span />
            <span />
            <span />
          </div>
          <span className="vd-baro__dot" style={{ left: `${clampedPct}%` }} />
        </div>
        <div className="vd-baro__ends">
          <span>
            {app.t('barometerLowLabel')}: <strong>{formatCAD(barometer.allTimeLow, app.locale)}</strong>
          </span>
          <span>
            {app.t('barometerHighLabel')}: <strong>{formatCAD(barometer.allTimeHigh, app.locale)}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
