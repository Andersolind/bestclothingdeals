'use client';

import { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { formatCAD } from '../i18n/messages.js';
import { convertFromCad } from '../config/markets.js';

const W = 820;
const H = 270;
const PAD = { top: 24, right: 20, bottom: 32, left: 72 };
const TIMEFRAMES = [
  { days: 30, label: '30d' },
  { days: 90, label: '90d' },
  { days: 180, label: '180d' },
];

export default function PriceHistoryChart({ series = [] }) {
  const app = useApp();
  const [selectedDays, setSelectedDays] = useState(180);
  const [hoverIndex, setHoverIndex] = useState(null);
  const [enabledShops, setEnabledShops] = useState(
    () => new Set(series.slice(0, 4).map((s) => s.shopSlug))
  );

  useEffect(() => {
    setEnabledShops(new Set(series.slice(0, 4).map((s) => s.shopSlug)));
  }, [series]);

  function toggleShop(slug) {
    setEnabledShops((prev) => {
      const next = new Set(prev);
      if (next.has(slug) && next.size > 1) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  const visibleSeries = useMemo(() => {
    const maxPoints = Math.max(4, Math.round(selectedDays / 5) + 1);
    return series
      .filter((s) => enabledShops.has(s.shopSlug))
      .map((s) => ({
        ...s,
        points: (s.points || []).slice(-maxPoints),
      }));
  }, [series, enabledShops, selectedDays]);

  const dates = useMemo(
    () => visibleSeries[0]?.points?.map((p) => p.date) || [],
    [visibleSeries]
  );

  const priceBounds = useMemo(() => {
    const prices = visibleSeries.flatMap((s) => s.points.map((p) => p.price));
    if (!prices.length) return { min: 0, max: 100 };
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const pad = Math.max(5, (rawMax - rawMin) * 0.14);
    return {
      min: Math.max(0, Math.floor(rawMin - pad)),
      max: Math.ceil(rawMax + pad),
    };
  }, [visibleSeries]);

  const xScale = (idx) => {
    const n = Math.max(1, dates.length - 1);
    return PAD.left + (idx / n) * (W - PAD.left - PAD.right);
  };

  const yScale = (val) => {
    const { min, max } = priceBounds;
    const span = Math.max(1, max - min);
    return PAD.top + ((max - val) / span) * (H - PAD.top - PAD.bottom);
  };

  const yTicks = useMemo(() => {
    const { min, max } = priceBounds;
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const val = min + ((max - min) * i) / steps;
      return { val, y: yScale(val) };
    });
  }, [priceBounds]);

  const xLabels = useMemo(() => {
    if (!dates.length) return [];
    const count = Math.min(5, dates.length);
    const labels = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.round((i / Math.max(1, count - 1)) * (dates.length - 1));
      labels.push({ x: xScale(idx), label: dates[idx].slice(5) });
    }
    return labels;
  }, [dates]);

  function buildStepPath(points) {
    if (!points.length) return '';
    let d = `M ${xScale(0).toFixed(1)} ${yScale(points[0].price).toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      const x = xScale(i).toFixed(1);
      const prevY = yScale(points[i - 1].price).toFixed(1);
      const y = yScale(points[i].price).toFixed(1);
      d += ` L ${x} ${prevY} L ${x} ${y}`;
    }
    return d;
  }

  const lowPoint = useMemo(() => {
    let best = null;
    visibleSeries.forEach((s) => {
      s.points.forEach((p, idx) => {
        if (!best || p.price < best.price) {
          best = { price: p.price, x: xScale(idx), y: yScale(p.price) };
        }
      });
    });
    return best;
  }, [visibleSeries, priceBounds, dates]);

  const colW = (W - PAD.left - PAD.right) / Math.max(1, dates.length);
  const colX = (i) => xScale(i) - colW / 2;
  const hoveredDateX = hoverIndex !== null ? xScale(hoverIndex) : null;
  const tooltipStyle =
    hoverIndex !== null
      ? hoverIndex / Math.max(1, dates.length - 1) > 0.55
        ? { left: '16px' }
        : { right: '16px' }
      : {};

  function formatShortCAD(val) {
    const converted = Math.round(convertFromCad(val, app.locale));
    const num = converted.toLocaleString(app.market.hreflang || 'en-CA');
    if (app.locale === 'fr-ca') return `${num} $`;
    if (app.market.currency === 'EUR') return `${num} €`;
    return `${app.market.currencySymbol || '$'}${num}`;
  }

  return (
    <section className="vd-panel vd-chart" aria-labelledby="price-history-title">
      <div className="vd-section-head">
        <div className="vd-stack" style={{ gap: '4px' }}>
          <h2 id="price-history-title" className="vd-heading">
            {app.t('historyTitle')}
          </h2>
          <span className="vd-muted" style={{ fontSize: '14px' }}>
            {app.t('historySub')}
          </span>
        </div>
        <div className="vd-toggle" role="group" aria-label="Timeframe">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.days}
              type="button"
              aria-pressed={selectedDays === tf.days}
              onClick={() => setSelectedDays(tf.days)}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      <div className="vd-chart__plot" onMouseLeave={() => setHoverIndex(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={app.t('historyTitle')}>
          {yTicks.map((tick) => (
            <g key={tick.val}>
              <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={tick.y} y2={tick.y} />
              <text x={PAD.left - 10} y={tick.y + 4} textAnchor="end">
                {formatShortCAD(tick.val)}
              </text>
            </g>
          ))}

          {xLabels.map((lbl) => (
            <text key={lbl.label} x={lbl.x} y={H - 8} textAnchor="middle">
              {lbl.label}
            </text>
          ))}

          {visibleSeries.map((serie, idx) => (
            <path
              key={serie.shopSlug}
              className={`s${(idx % 4) + 1}`}
              d={buildStepPath(serie.points)}
            />
          ))}

          {lowPoint && (
            <g>
              <circle
                cx={lowPoint.x}
                cy={lowPoint.y}
                r="6"
                fill="var(--go)"
                stroke="var(--surface)"
                strokeWidth="2.5"
              />
              <text
                x={lowPoint.x > W * 0.62 ? lowPoint.x - 10 : lowPoint.x + 10}
                y={Math.max(lowPoint.y - 10, 18)}
                textAnchor={lowPoint.x > W * 0.62 ? 'end' : 'start'}
                fill="var(--go)"
                fontWeight="700"
              >
                {app.t('allTimeLowMarker')}: {formatShortCAD(lowPoint.price)}
              </text>
            </g>
          )}

          {hoverIndex !== null && hoveredDateX !== null && (
            <g>
              <line
                className="crosshair"
                x1={hoveredDateX}
                x2={hoveredDateX}
                y1={PAD.top}
                y2={H - PAD.bottom}
              />
              {visibleSeries.map((serie, idx) => (
                <circle
                  key={`dot-${serie.shopSlug}`}
                  cx={hoveredDateX}
                  cy={yScale(serie.points[hoverIndex]?.price ?? priceBounds.min)}
                  r="5"
                  fill={`var(--chart-${(idx % 4) + 1})`}
                  stroke="var(--surface)"
                  strokeWidth="2"
                />
              ))}
            </g>
          )}

          {dates.map((_, i) => (
            <rect
              key={`hit-${i}`}
              x={colX(i)}
              y={PAD.top}
              width={colW}
              height={H - PAD.top - PAD.bottom}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
              onMouseEnter={() => setHoverIndex(i)}
              onTouchStart={() => setHoverIndex(i)}
            />
          ))}
        </svg>

        {hoverIndex !== null && dates[hoverIndex] && (
          <div className="vd-chart__tip" style={tooltipStyle}>
            <strong style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
              {dates[hoverIndex]}
            </strong>
            {visibleSeries.map((serie, idx) => (
              <div
                key={`tip-${serie.shopSlug}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <i
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: `var(--chart-${(idx % 4) + 1})`,
                      display: 'inline-block',
                    }}
                  />
                  {serie.shopName}
                </span>
                <b>{formatCAD(serie.points[hoverIndex]?.price, app.locale)}</b>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="vd-shop-toggles">
        {series.map((serie, idx) => (
          <button
            key={serie.shopSlug}
            type="button"
            className={`vd-shop-toggle${enabledShops.has(serie.shopSlug) ? ' is-on' : ''}${idx === 0 ? ' is-lead' : ''}`}
            aria-pressed={enabledShops.has(serie.shopSlug)}
            onClick={() => toggleShop(serie.shopSlug)}
          >
            <svg width="24" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="24"
                y2="5"
                stroke={`var(--chart-${(idx % 4) + 1})`}
                strokeWidth="3"
                strokeDasharray={idx === 0 ? '' : idx === 1 ? '6 4' : idx === 2 ? '2 4' : '8 3 2 3'}
              />
            </svg>
            <span className="vd-shop-toggle__name">{serie.shopName}</span>
            <span className="vd-shop-toggle__price">{formatCAD(serie.currentPrice, app.locale)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
