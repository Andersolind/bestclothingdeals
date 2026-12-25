import { store } from '../db/store.js';
import { getMarket, MARKETS, FX_TO_CAD } from '../config/markets.js';

export function getHome(query = {}) {
  const market = getMarket(query.locale || 'en-ca');
  const activeCountry = String(query.country || market.country || 'CA').toUpperCase();

  // Scope products available in the active market (domestic shops or shipsTo activeCountry)
  const marketProducts = store.products.filter((p) =>
    p.offers.some((o) => {
      const shop = store.shopMap.get(o.shopSlug);
      const cc = shop?.country || o.country || 'CA';
      const shipsTo = shop?.shipsTo || [cc];
      return cc === activeCountry || shipsTo.includes(activeCountry);
    })
  );
  const domesticProducts = store.products.filter((p) =>
    p.offers.some((o) => {
      const shop = store.shopMap.get(o.shopSlug);
      return (shop?.country || o.country || 'CA') === activeCountry;
    })
  );

  const primaryPool = domesticProducts.length >= 6 ? domesticProducts : marketProducts.length ? marketProducts : store.products;
  const categories = store.getCategoryCounts(primaryPool);
  const baseStats = store.getSummaryStats();

  const onSalePool = primaryPool.filter((p) => p.discountPct > 0);
  const marketAvgDiscount = onSalePool.length
    ? Math.round(onSalePool.reduce((sum, p) => sum + p.discountPct, 0) / onSalePool.length)
    : baseStats.avgDiscount;
  const domesticShopsCount = store.shops.filter((s) => (s.country || 'CA') === activeCountry).length;

  const totalSavingsPool = Math.round(
    primaryPool.reduce((sum, p) => sum + Math.max(0, p.regularPrice - p.bestPrice), 0)
  );

  const dealOfTheMoment =
    (activeCountry === 'CA' && store.products.find((p) => p.dealOfTheMoment)) ||
    [...primaryPool]
      .filter((p) => p.inStock && p.discountPct > 0)
      .sort((a, b) => store.computeDealScore(b) - store.computeDealScore(a))[0] ||
    [...primaryPool]
      .filter((p) => p.inStock)
      .sort((a, b) => store.computeDealScore(b) - store.computeDealScore(a))[0] ||
    primaryPool[0] ||
    store.products[0];

  const todaysTopDeals = [...primaryPool]
    .filter((p) => p.inStock && p.slug !== dealOfTheMoment.slug)
    .sort((a, b) => b.discountPct - a.discountPct || store.computeDealScore(b) - store.computeDealScore(a))
    .slice(0, 4)
    .map((p) => store.serializeCard(p, activeCountry));

  const weeklyBigDrops = [...primaryPool]
    .filter((p) => p.inStock)
    .sort((a, b) => b.weeklyDropDollars - a.weeklyDropDollars || b.discountPct - a.discountPct)
    .slice(0, 4)
    .map((p) => store.serializeCard(p, activeCountry));

  // Scope Home catalog preview strictly to the active market's relevant local products
  // Guarantee coverage across every non-empty category so instant discipline filters always return deals
  const byScoreDesc = (a, b) => store.computeDealScore(b) - store.computeDealScore(a);
  const seedPreview = primaryPool.filter((p) => !p.isLiveIngested).sort(byScoreDesc);
  const liveOnSale = primaryPool
    .filter((p) => p.isLiveIngested && p.inStock && p.discountPct > 0)
    .sort(byScoreDesc);
  const liveInStockFallback = primaryPool
    .filter((p) => p.isLiveIngested && p.inStock && p.discountPct === 0)
    .sort(byScoreDesc);
  const livePreview = [...liveOnSale, ...liveInStockFallback].slice(0, 48);

  const previewMap = new Map();
  for (const p of [...seedPreview, ...livePreview].sort(byScoreDesc).slice(0, 64)) {
    previewMap.set(p.slug, p);
  }

  for (const cat of categories) {
    if (!cat.dealCount) continue;
    const catPool = primaryPool
      .filter((p) => p.categorySlug === cat.slug)
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || byScoreDesc(a, b));
    let countInPreview = 0;
    for (const p of previewMap.values()) {
      if (p.categorySlug === cat.slug) countInPreview += 1;
    }
    for (const p of catPool) {
      if (countInPreview >= 8) break;
      if (!previewMap.has(p.slug)) {
        previewMap.set(p.slug, p);
        countInPreview += 1;
      }
    }
  }

  const allCatalogPreview = [...previewMap.values()]
    .sort(byScoreDesc)
    .map((p) => store.serializeCard(p, activeCountry));

  const tickerPool = [...primaryPool].filter((p) => p.inStock && p.discountPct > 0);
  const tickerDrops = (tickerPool.length ? tickerPool : [...primaryPool].filter((p) => p.inStock))
    .sort((a, b) => b.discountPct - a.discountPct || store.computeDealScore(b) - store.computeDealScore(a))
    .slice(0, 10)
    .map((p) => ({
      slug: p.slug,
      brandName: p.brandName,
      name: p.name,
      bestPrice: p.bestPrice,
      discountPct: p.discountPct,
      dailyDropDollars: p.dailyDropDollars,
      weeklyDropDollars: p.weeklyDropDollars,
    }));

  const browseCategories = [
    categories.find((c) => c.slug === 'outerwear'),
    categories.find((c) => c.slug === 'tops-and-knitwear'),
    categories.find((c) => c.slug === 'bottoms-and-denim'),
    categories.find((c) => c.slug === 'footwear'),
    categories.find((c) => c.slug === 'activewear-and-athleisure'),
    categories.find((c) => c.slug === 'bags-and-leather'),
  ].filter(Boolean);

  const marqueeBrands = store.brands
    .filter((b) => b.marquee)
    .map((b) => ({
      ...b,
      dealCount: primaryPool.filter((p) => p.brandSlug === b.slug).length,
    }));

  const localShops = store.shops
    .filter((s) => (s.country || 'CA') === activeCountry)
    .map((s) => {
      const dealCount = store.products.filter((p) =>
        p.offers.some((o) => o.shopSlug === s.slug)
      ).length;
      const bestPriceWins = store.products.filter(
        (p) => p.offers[0]?.shopSlug === s.slug
      ).length;
      return {
        ...s,
        country: s.country || 'CA',
        currency: s.currency || market.currency || 'CAD',
        shipsTo: s.shipsTo || [s.country || 'CA'],
        platform: s.platform || 'custom',
        dealCount,
        bestPriceWins,
      };
    })
    .sort(
      (a, b) =>
        Number(b.partner) - Number(a.partner) ||
        b.dealCount - a.dealCount ||
        a.name.localeCompare(b.name)
    );

  const alerts = store.getAlertsDetailed();

  return {
    status: 200,
    data: {
      market,
      markets: MARKETS,
      fxToCad: FX_TO_CAD,
      stats: {
        ...baseStats,
        dealsCount: onSalePool.length,
        totalProducts: primaryPool.length,
        shopsCount: domesticShopsCount || baseStats.shopsCount,
        totalShopsAllCountries: store.shops.length,
        countriesCount: new Set(store.shops.map((s) => s.country || 'CA')).size,
        avgDiscount: marketAvgDiscount,
        totalSavingsPool,
      },
      dealOfTheMoment: store.serializeCard(dealOfTheMoment, activeCountry),
      categories,
      browseCategories,
      marqueeBrands,
      localShops,
      todaysTopDeals,
      weeklyBigDrops,
      allCatalogPreview,
      tickerDrops,
      alertsCount: alerts.filter((a) => !a.paused).length,
      triggeredAlertsCount: alerts.filter((a) => a.status === 'triggered').length,
      followedBrands: store.state.followedBrands || [],
      savedSlugs: store.state.savedSlugs || [],
    },
  };
}
