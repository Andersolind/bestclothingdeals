/**
 * Real day-over-day price history ledger & deal-drop detector.
 * Persists daily observed prices per product slug in server/data/price-history.json
 * so nightly GitHub Actions scrapes accumulate true 180-day price telemetry,
 * real all-time lows, and genuine Today's Drops.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_HISTORY_DAYS = 180;

export function loadPriceHistoryLedger(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function applyAndRecordPriceHistory(products, ledger = {}, dateStr = new Date().toISOString().slice(0, 10)) {
  const nextLedger = { ...ledger };
  const freshDrops = [];
  const newRecordLows = [];

  const enriched = products.map((p) => {
    const prev = nextLedger[p.slug];
    const currentPrice = Number(p.bestPrice || 0);
    const regularPrice = Math.max(currentPrice, Number(p.regularPrice || currentPrice));

    let allTimeLow = prev?.allTimeLow ? Math.min(prev.allTimeLow, currentPrice) : currentPrice;
    let allTimeHigh = prev?.allTimeHigh ? Math.max(prev.allTimeHigh, regularPrice) : regularPrice;
    let dailyDropDollars = 0;
    let dailyDropPct = 0;
    let isTodaysDrop = false;
    let isNewRecordLow = false;

    const prevPoints = Array.isArray(prev?.points) ? [...prev.points] : [];
    const lastRecorded = prevPoints.length ? prevPoints[prevPoints.length - 1] : null;
    const prevComparePrice =
      lastRecorded && lastRecorded.d !== dateStr
        ? lastRecorded.p
        : prevPoints.length >= 2
          ? prevPoints[prevPoints.length - 2].p
          : null;

    if (prevComparePrice && currentPrice < prevComparePrice) {
      dailyDropDollars = Math.round((prevComparePrice - currentPrice) * 100) / 100;
      dailyDropPct = Math.round(((prevComparePrice - currentPrice) / prevComparePrice) * 100);
      if (dailyDropDollars >= 1 && dailyDropPct >= 2) {
        isTodaysDrop = true;
        freshDrops.push({
          slug: p.slug,
          brandName: p.brandName,
          name: p.name?.en || p.slug,
          previousPrice: prevComparePrice,
          bestPrice: currentPrice,
          dailyDropDollars,
          dailyDropPct,
          discountPct: p.discountPct,
          countries: p.countries || ['CA'],
          bestShopSlug: p.offers?.[0]?.shopSlug || '',
        });
      }
    }

    if (prev?.allTimeLow && currentPrice < prev.allTimeLow) {
      isNewRecordLow = true;
      newRecordLows.push({
        slug: p.slug,
        brandName: p.brandName,
        name: p.name?.en || p.slug,
        previousLow: prev.allTimeLow,
        bestPrice: currentPrice,
        discountPct: p.discountPct,
        countries: p.countries || ['CA'],
      });
    }

    // Update daily points array (dedupe same day, keep last 180 days)
    if (lastRecorded && lastRecorded.d === dateStr) {
      prevPoints[prevPoints.length - 1] = { d: dateStr, p: Math.min(lastRecorded.p, currentPrice) };
    } else {
      prevPoints.push({ d: dateStr, p: currentPrice });
    }
    const trimmedPoints = prevPoints.slice(-MAX_HISTORY_DAYS);

    nextLedger[p.slug] = {
      allTimeLow: Math.round(allTimeLow * 100) / 100,
      allTimeHigh: Math.round(allTimeHigh * 100) / 100,
      lastDate: dateStr,
      lastPrice: currentPrice,
      points: trimmedPoints,
    };

    return {
      ...p,
      allTimeLow: nextLedger[p.slug].allTimeLow,
      allTimeHigh: nextLedger[p.slug].allTimeHigh,
      dailyDropDollars: isTodaysDrop ? dailyDropDollars : undefined,
      dailyDropPct: isTodaysDrop ? dailyDropPct : undefined,
      isTodaysDrop: isTodaysDrop || undefined,
      realPoints: trimmedPoints.length >= 2 ? trimmedPoints : undefined,
    };
  });

  // Prune stale slugs not seen in > 90 days so ledger stays compact
  const cutoffMs = Date.parse(`${dateStr}T00:00:00Z`) - 90 * 24 * 60 * 60 * 1000;
  for (const [slug, entry] of Object.entries(nextLedger)) {
    const t = Date.parse(`${entry?.lastDate || ''}T00:00:00Z`);
    if (Number.isFinite(t) && t < cutoffMs) {
      delete nextLedger[slug];
    }
  }

  freshDrops.sort((a, b) => b.dailyDropPct - a.dailyDropPct || b.dailyDropDollars - a.dailyDropDollars);
  newRecordLows.sort((a, b) => b.discountPct - a.discountPct);

  return {
    products: enriched,
    ledger: nextLedger,
    report: {
      date: dateStr,
      totalTracked: enriched.length,
      freshDropsCount: freshDrops.length,
      newRecordLowsCount: newRecordLows.length,
      topFreshDrops: freshDrops.slice(0, 25),
      topRecordLows: newRecordLows.slice(0, 25),
    },
  };
}

export function savePriceHistoryLedger(filePath, ledger) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(ledger), 'utf8');
}
