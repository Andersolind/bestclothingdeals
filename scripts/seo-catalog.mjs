/**
 * Shared SEO catalog manifest & per-route metadata / JSON-LD @graph builder
 * used by both scripts/generate-sitemap.mjs and scripts/prerender-seo.mjs so
 * 100% of sitemap URLs match build-time prerendered HTML deep links.
 */

import {
  CATEGORIES,
  SHOPS,
  BRANDS,
  buildSeedProducts,
} from '../server/src/db/seedData.js';
import { LIVE_CATALOG_SNAPSHOT } from '../server/src/db/liveCatalogData.js';
import {
  SUPPORTED_LOCALES,
  DISTINCT_LANGUAGE_LOCALES,
  getMarket,
  getNativeLocalesForCountries,
  convertFromCad,
} from '../client/src/config/markets.js';
import { MESSAGES, formatCAD } from '../client/src/i18n/messages.js';
import { FAQ_ITEMS } from '../client/src/config/faq.js';
import {
  getCategorySeoTopic,
  getBrandSeoTopic,
  getFeaturedTopicHubs,
} from '../client/src/config/seoTopicCopy.js';
import {
  SITE_ORIGIN,
  SITE_NAME,
  DEFAULT_OG_IMAGE,
  INDEX_ROBOTS,
  toAbsoluteUrl,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildItemListJsonLd,
  buildSiteNavigationJsonLd,
  buildProductJsonLd,
  buildCollectionJsonLd,
  buildAboutJsonLd,
  buildFaqJsonLd,
  buildWebApplicationJsonLd,
} from '../client/src/utils/seo.js';

export const ASCII_SLUG_RE = /^[a-z0-9-]+$/;

export const SITEMAP_LOCALES = SUPPORTED_LOCALES.map((code) => ({
  code,
  hreflang: getMarket(code).hreflang,
}));

export function translate(locale, key, vars = {}) {
  const dict = MESSAGES[locale] || MESSAGES['en-ca'];
  let str = dict?.[key] ?? MESSAGES['en-ca']?.[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = String(str).replaceAll(`{${k}}`, String(v));
  }
  return str;
}

export function locText(obj, lang = 'en') {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] || obj.en || obj.fr || Object.values(obj)[0] || '';
}

function getFullProductName(product, lang = 'en') {
  const rawName = locText(product.name, lang);
  if (
    product.brandName &&
    !rawName.toLowerCase().startsWith(product.brandName.toLowerCase())
  ) {
    return `${product.brandName} ${rawName}`;
  }
  return rawName;
}

function parseLimit(raw, fallback) {
  const n = Number.parseInt(String(raw ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function loadSeoCatalog({
  liveProductLimit = parseLimit(process.env.SEO_LIVE_PRODUCT_LIMIT, 500),
} = {}) {
  const shopBySlug = new Map(SHOPS.map((s) => [s.slug, s]));
  const categoryBySlug = new Map();
  const subCategoryMap = new Map();

  for (const cat of CATEGORIES) {
    categoryBySlug.set(cat.slug, cat);
    for (const sub of cat.subcategories || []) {
      subCategoryMap.set(sub.slug, { sub, parent: cat });
    }
  }

  function enrichProduct(raw) {
    const category = categoryBySlug.get(raw.categorySlug) || null;
    const subEntry = raw.subCategorySlug ? subCategoryMap.get(raw.subCategorySlug) : null;
    const offers = Array.isArray(raw.offers)
      ? raw.offers
          .map((o) => {
            const shop = shopBySlug.get(o.shopSlug);
            return {
              ...o,
              shopName: o.shopName || shop?.name || o.shopSlug,
              city: o.city || shop?.city || 'Toronto',
              province: o.province || shop?.province || 'ON',
              country: o.country || shop?.country || 'CA',
              url: o.url || o.productUrl || '',
            };
          })
          .sort((a, b) => Number(a.price || Infinity) - Number(b.price || Infinity))
      : [];

    const bestOffer = offers[0] || null;
    const bestPrice =
      Number.isFinite(Number(raw.bestPrice)) && Number(raw.bestPrice) > 0
        ? Number(raw.bestPrice)
        : Number(bestOffer?.price || 0);
    const regularPrice = Math.max(
      Number(raw.regularPrice || 0),
      Number(bestOffer?.regularPrice || 0),
      bestPrice
    );
    const discountPct =
      Number.isFinite(Number(raw.discountPct)) && Number(raw.discountPct) > 0
        ? Number(raw.discountPct)
        : regularPrice > bestPrice && regularPrice > 0
          ? Math.round(((regularPrice - bestPrice) / regularPrice) * 100)
          : 0;

    return {
      ...raw,
      category,
      subcategory: subEntry?.sub || null,
      offers,
      bestPrice,
      regularPrice,
      discountPct,
      countries:
        Array.isArray(raw.countries) && raw.countries.length
          ? raw.countries
          : [...new Set(offers.map((o) => o.country).filter(Boolean))],
    };
  }

  const seedProducts = buildSeedProducts()
    .filter((p) => ASCII_SLUG_RE.test(p.slug))
    .map(enrichProduct);
  const seedSlugSet = new Set(seedProducts.map((p) => p.slug));

  const liveProductsRaw = Array.isArray(LIVE_CATALOG_SNAPSHOT?.products)
    ? LIVE_CATALOG_SNAPSHOT.products
    : [];
  const liveProducts = liveProductsRaw
    .filter((p) => p && ASCII_SLUG_RE.test(p.slug) && !seedSlugSet.has(p.slug))
    .map(enrichProduct);

  const allProducts = [...seedProducts, ...liveProducts];

  // Track active categories and subcategories across the entire catalog
  const activeCategorySlugs = new Set();
  for (const p of allProducts) {
    if (p.categorySlug) activeCategorySlugs.add(p.categorySlug);
    if (p.subCategorySlug) activeCategorySlugs.add(p.subCategorySlug);
  }

  // Score live in-stock products to pick the best deep-link candidates with balanced country coverage
  const rankedLive = liveProducts
    .filter((p) => p.inStock && p.bestPrice > 0)
    .sort((a, b) => {
      const aScore =
        (a.offers.length > 1 ? 500 : 0) +
        (a.discountPct > 0 ? 200 + a.discountPct * 3 : 0) +
        Number(a.dealScore || 0);
      const bScore =
        (b.offers.length > 1 ? 500 : 0) +
        (b.discountPct > 0 ? 200 + b.discountPct * 3 : 0) +
        Number(b.dealScore || 0);
      return bScore - aScore;
    });

  const selectedLive = [];
  const pickedSlugs = new Set();
  const countriesOrder = ['CA', 'US', 'GB', 'PT', 'IT'];
  const perCountryQuota = Math.max(20, Math.floor(liveProductLimit / 8));

  // First ensure balanced representation across every supported country market
  for (const cc of countriesOrder) {
    let taken = 0;
    for (const prod of rankedLive) {
      if (selectedLive.length >= liveProductLimit || taken >= perCountryQuota) break;
      if (pickedSlugs.has(prod.slug)) continue;
      if (prod.countries.includes(cc)) {
        selectedLive.push(prod);
        pickedSlugs.add(prod.slug);
        taken += 1;
      }
    }
  }
  // Fill remaining slots with highest-ranked deals overall
  for (const prod of rankedLive) {
    if (selectedLive.length >= liveProductLimit) break;
    if (pickedSlugs.has(prod.slug)) continue;
    selectedLive.push(prod);
    pickedSlugs.add(prod.slug);
  }

  const featuredProducts = [...seedProducts, ...selectedLive];

  // Pre-group products by category, subcategory, brand, and shop for fast ItemList & counts
  const productsByCategory = new Map();
  const productsByBrand = new Map();
  const productsByShop = new Map();

  for (const p of allProducts) {
    if (p.categorySlug) {
      if (!productsByCategory.has(p.categorySlug)) productsByCategory.set(p.categorySlug, []);
      productsByCategory.get(p.categorySlug).push(p);
    }
    if (p.subCategorySlug) {
      if (!productsByCategory.has(p.subCategorySlug)) productsByCategory.set(p.subCategorySlug, []);
      productsByCategory.get(p.subCategorySlug).push(p);
    }
    if (p.brandSlug) {
      if (!productsByBrand.has(p.brandSlug)) productsByBrand.set(p.brandSlug, []);
      productsByBrand.get(p.brandSlug).push(p);
    }
    for (const o of p.offers) {
      if (!productsByShop.has(o.shopSlug)) productsByShop.set(o.shopSlug, []);
      productsByShop.get(o.shopSlug).push(p);
    }
  }

  const sortDealsDesc = (list) =>
    [...list].sort((a, b) => (b.discountPct || 0) - (a.discountPct || 0));

  for (const [k, v] of productsByCategory) productsByCategory.set(k, sortDealsDesc(v));
  for (const [k, v] of productsByBrand) productsByBrand.set(k, sortDealsDesc(v));
  for (const [k, v] of productsByShop) productsByShop.set(k, sortDealsDesc(v));

  // Include all seed brands plus verified live catalog brands with >= 4 in-stock products
  const brandMap = new Map(
    BRANDS.filter((b) => ASCII_SLUG_RE.test(b.slug)).map((b) => [b.slug, b])
  );
  for (const [brandSlug, list] of productsByBrand.entries()) {
    if (brandMap.has(brandSlug)) continue;
    if (!/^[a-z][a-z0-9-]{1,}$/.test(brandSlug)) continue;
    const sampleName = String(list[0]?.brandName || '').trim();
    if (!sampleName || /^\d+$/.test(sampleName)) continue;
    const inStockCount = list.filter((p) => p.inStock).length;
    if (inStockCount >= 4) {
      brandMap.set(brandSlug, {
        slug: brandSlug,
        name: sampleName,
        country: list[0]?.brandCountry || 'Canada',
      });
    }
  }
  const validBrands = [...brandMap.values()];
  const validShops = SHOPS.filter((s) => ASCII_SLUG_RE.test(s.slug));

  return {
    categories: CATEGORIES,
    brands: validBrands,
    shops: validShops,
    activeCategorySlugs,
    seedProducts,
    featuredProducts,
    allProducts,
    productsByCategory,
    productsByBrand,
    productsByShop,
  };
}

export function buildRouteManifest(catalog, today = new Date().toISOString().slice(0, 10)) {
  const routes = [];

  const coreRoutes = [
    { kind: 'home', suffix: '', changefreq: 'daily', priority: '1.0', locales: SUPPORTED_LOCALES },
    { kind: 'deals', suffix: '/deals', changefreq: 'daily', priority: '0.9', locales: SUPPORTED_LOCALES },
    { kind: 'todays-drops', suffix: '/todays-drops', changefreq: 'daily', priority: '0.9', locales: SUPPORTED_LOCALES },
    { kind: 'brands', suffix: '/brands', changefreq: 'weekly', priority: '0.8', locales: SUPPORTED_LOCALES },
    { kind: 'shops', suffix: '/shops', changefreq: 'weekly', priority: '0.8', locales: SUPPORTED_LOCALES },
    { kind: 'builder', suffix: '/builder', changefreq: 'weekly', priority: '0.7', locales: SUPPORTED_LOCALES },
    { kind: 'compare', suffix: '/compare', changefreq: 'weekly', priority: '0.7', locales: SUPPORTED_LOCALES },
    { kind: 'about', suffix: '/about', changefreq: 'monthly', priority: '0.6', locales: DISTINCT_LANGUAGE_LOCALES },
    { kind: 'faq', suffix: '/faq', changefreq: 'monthly', priority: '0.6', locales: DISTINCT_LANGUAGE_LOCALES },
  ];

  for (const r of coreRoutes) {
    routes.push({ ...r, lastmod: today });
  }

  for (const cat of catalog.categories) {
    if (ASCII_SLUG_RE.test(cat.slug)) {
      routes.push({
        kind: 'category',
        suffix: `/category/${cat.slug}`,
        category: cat,
        parentCategory: null,
        changefreq: 'daily',
        priority: '0.8',
        lastmod: today,
      });
    }
    for (const sub of cat.subcategories || []) {
      if (ASCII_SLUG_RE.test(sub.slug) && catalog.activeCategorySlugs.has(sub.slug)) {
        routes.push({
          kind: 'category',
          suffix: `/category/${sub.slug}`,
          category: sub,
          parentCategory: cat,
          changefreq: 'daily',
          priority: '0.7',
          lastmod: today,
        });
      }
    }
  }

  for (const brand of catalog.brands) {
    routes.push({
      kind: 'brand-detail',
      suffix: `/brands/${brand.slug}`,
      brand,
      changefreq: 'weekly',
      priority: '0.7',
      lastmod: today,
    });
  }

  for (const shop of catalog.shops) {
    routes.push({
      kind: 'shop-detail',
      suffix: `/shops/${shop.slug}`,
      shop,
      locales: getNativeLocalesForCountries([shop.country || 'CA']),
      changefreq: 'weekly',
      priority: '0.7',
      lastmod: today,
    });
  }

  for (const product of catalog.featuredProducts) {
    const lastmod =
      typeof product.lastCheckedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(product.lastCheckedAt)
        ? product.lastCheckedAt.slice(0, 10)
        : today;
    routes.push({
      kind: 'product',
      suffix: `/product/${product.slug}`,
      product,
      locales: getNativeLocalesForCountries(product.countries),
      changefreq: 'daily',
      priority: '0.9',
      lastmod,
    });
  }

  return routes;
}

export function buildSeoPayloadForRoute(route, locale, catalog) {
  const market = getMarket(locale);
  const lang = market.lang;
  const suffix = route.suffix || '';
  const path = `/${locale}${suffix}`;
  const alternateLocales =
    Array.isArray(route.locales) && route.locales.length ? route.locales : SUPPORTED_LOCALES;
  const canonicalLocale = alternateLocales.includes(locale)
    ? locale
    : alternateLocales[0] || 'en-ca';
  const canonicalPath = `/${canonicalLocale}${suffix}`;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const xDefaultLocale = alternateLocales.includes('en-ca')
    ? 'en-ca'
    : alternateLocales[0] || 'en-ca';
  const xDefaultUrl = `${SITE_ORIGIN}/${xDefaultLocale}${suffix}`;
  const defaultImageAlt = `${SITE_NAME} — International clothing & streetwear price tracker`;

  const coreHubLinks = [
    { name: translate(locale, 'allDeals'), url: `/${locale}/deals` },
    { name: translate(locale, 'navTodaysDrops'), url: `/${locale}/todays-drops` },
    { name: translate(locale, 'footerOuterwear'), url: `/${locale}/category/outerwear` },
    { name: translate(locale, 'footerFootwear'), url: `/${locale}/category/footwear` },
    { name: translate(locale, 'navBrands'), url: `/${locale}/brands` },
    { name: translate(locale, 'navShops'), url: `/${locale}/shops` },
    { name: translate(locale, 'navBuilder'), url: `/${locale}/builder` },
    { name: translate(locale, 'compareTitle'), url: `/${locale}/compare` },
  ];

  const baseResult = {
    locale,
    hreflang: market.hreflang,
    ogLocale: market.ogLocale,
    path,
    suffix,
    canonicalUrl,
    alternateLocales,
    xDefaultUrl,
    robots: INDEX_ROBOTS,
    ogType: 'website',
    image: DEFAULT_OG_IMAGE,
    imageAlt: defaultImageAlt,
    ogProduct: null,
    twitterLabels: null,
    heading: SITE_NAME,
    noscriptLinks: coreHubLinks,
  };

  if (route.kind === 'home') {
    const title = translate(locale, 'seoHomeTitle');
    const description = translate(locale, 'seoHomeDesc');
    const topDeals = catalog.featuredProducts.slice(0, 12).map((p) => ({
      name: getFullProductName(p, lang),
      url: `/${locale}/product/${p.slug}`,
    }));
    const crumbs = buildBreadcrumbJsonLd(
      [{ name: SITE_NAME, url: `/${locale}` }],
      canonicalUrl
    );
    const dealsList = buildItemListJsonLd({
      id: `${canonicalUrl}#featured-deals`,
      name: translate(locale, 'liveExplorerTitle'),
      items: topDeals,
    });
    const webPage = buildWebPageJsonLd({
      type: 'CollectionPage',
      name: title,
      description,
      path,
      locale,
      image: DEFAULT_OG_IMAGE,
      breadcrumbId: crumbs['@id'],
      mainEntityId: dealsList['@id'],
    });
    const topicHubs = getFeaturedTopicHubs(locale).map((h) => ({ name: h.label, url: h.to }));
    return {
      ...baseResult,
      title,
      description,
      heading: `${translate(locale, 'heroTitleLine1')} ${translate(locale, 'heroTitleLine2')}`.trim(),
      noscriptLinks: [...coreHubLinks, ...topicHubs, ...topDeals.slice(0, 8)],
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          webPage,
          buildSiteNavigationJsonLd(locale, [...coreHubLinks, ...topicHubs]),
          dealsList,
          crumbs,
        ],
      },
    };
  }

  if (route.kind === 'deals' || route.kind === 'todays-drops') {
    const isDrops = route.kind === 'todays-drops';
    const pageTitle = translate(locale, isDrops ? 'navTodaysDrops' : 'allDeals');
    const title = translate(locale, isDrops ? 'seoTodaysDropsTitle' : 'seoDealsTitle');
    const description = translate(locale, isDrops ? 'seoTodaysDropsDesc' : 'seoDealsDesc');
    const itemsPool = isDrops
      ? catalog.featuredProducts.filter((p) => p.discountPct > 0).slice(0, 16)
      : catalog.featuredProducts.slice(0, 16);
    const listed = itemsPool.map((p) => ({
      name: getFullProductName(p, lang),
      url: `/${locale}/product/${p.slug}`,
    }));
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: pageTitle, url: path },
      ],
      canonicalUrl
    );
    const itemList = buildItemListJsonLd({
      id: `${canonicalUrl}#itemlist`,
      name: pageTitle,
      items: listed,
    });
    return {
      ...baseResult,
      title,
      description,
      heading: pageTitle,
      image: itemsPool[0]?.image ? toAbsoluteUrl(itemsPool[0].image) : DEFAULT_OG_IMAGE,
      imageAlt: pageTitle,
      noscriptLinks: [...listed.slice(0, 12), ...coreHubLinks.slice(0, 4)],
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          buildCollectionJsonLd({
            name: pageTitle,
            description,
            path,
            locale,
            breadcrumbId: crumbs['@id'],
            mainEntityId: itemList['@id'],
          }),
          itemList,
          crumbs,
        ],
      },
    };
  }

  if (route.kind === 'category') {
    const catName = locText(route.category.name, lang);
    const catProducts = catalog.productsByCategory.get(route.category.slug) || [];
    const topic = getCategorySeoTopic(route.category.slug, lang);
    const title = `${catName} — ${translate(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`;
    const description =
      topic?.summary ||
      translate(locale, 'seoCatalogDesc', {
        title: catName,
        loc: '',
        count: catProducts.length,
        curr: market.currency,
      });
    const crumbTrail = [{ name: 'Best Clothing Deals', url: `/${locale}` }];
    if (route.parentCategory) {
      crumbTrail.push({
        name: locText(route.parentCategory.name, lang),
        url: `/${locale}/category/${route.parentCategory.slug}`,
      });
    }
    crumbTrail.push({ name: catName, url: path });
    const crumbs = buildBreadcrumbJsonLd(crumbTrail, canonicalUrl);
    const listed = catProducts.slice(0, 16).map((p) => ({
      name: getFullProductName(p, lang),
      url: `/${locale}/product/${p.slug}`,
    }));
    const itemList = listed.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: catName,
          items: listed,
        })
      : null;
    const graph = [
      buildCollectionJsonLd({
        name: catName,
        description,
        path,
        locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList ? itemList['@id'] : null,
        about: topic?.about || null,
      }),
    ];
    if (itemList) graph.push(itemList);
    graph.push(crumbs);
    return {
      ...baseResult,
      title,
      description,
      heading: catName,
      image: catProducts[0]?.image ? toAbsoluteUrl(catProducts[0].image) : DEFAULT_OG_IMAGE,
      imageAlt: catName,
      noscriptLinks: [...listed.slice(0, 12), ...crumbTrail.slice(0, -1)],
      jsonLd: { '@context': 'https://schema.org', '@graph': graph },
    };
  }

  if (route.kind === 'brands') {
    const pageTitle = translate(locale, 'brandsTitle');
    const title = translate(locale, 'seoBrandsTitle');
    const description = translate(locale, 'seoBrandsCountDesc', {
      count: catalog.brands.length,
      curr: market.currency,
    });
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: translate(locale, 'navBrands'), url: path },
      ],
      canonicalUrl
    );
    const listed = catalog.brands.slice(0, 24).map((b) => ({
      name: b.name,
      url: `/${locale}/brands/${b.slug}`,
    }));
    const itemList = buildItemListJsonLd({
      id: `${canonicalUrl}#itemlist`,
      name: pageTitle,
      items: listed,
    });
    return {
      ...baseResult,
      title,
      description,
      heading: pageTitle,
      noscriptLinks: listed.slice(0, 16),
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          buildCollectionJsonLd({
            name: pageTitle,
            description,
            path,
            locale,
            breadcrumbId: crumbs['@id'],
            mainEntityId: itemList['@id'],
          }),
          itemList,
          crumbs,
        ],
      },
    };
  }

  if (route.kind === 'brand-detail') {
    const brandName = route.brand.name;
    const brandProducts = catalog.productsByBrand.get(route.brand.slug) || [];
    const brandTopic = getBrandSeoTopic(brandName, {
      lang,
      count: brandProducts.length,
      curr: market.currency,
    });
    const title = `${brandName} — ${translate(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`;
    const description =
      brandTopic?.summary ||
      translate(locale, 'seoCatalogDesc', {
        title: brandName,
        loc: '',
        count: brandProducts.length,
        curr: market.currency,
      });
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: translate(locale, 'navBrands'), url: `/${locale}/brands` },
        { name: brandName, url: path },
      ],
      canonicalUrl
    );
    const listed = brandProducts.slice(0, 16).map((p) => ({
      name: getFullProductName(p, lang),
      url: `/${locale}/product/${p.slug}`,
    }));
    const itemList = listed.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: brandName,
          items: listed,
        })
      : null;
    const graph = [
      buildCollectionJsonLd({
        name: brandName,
        description,
        path,
        locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList ? itemList['@id'] : null,
        about: brandTopic?.about || null,
      }),
    ];
    if (itemList) graph.push(itemList);
    graph.push(crumbs);
    return {
      ...baseResult,
      title,
      description,
      heading: brandName,
      image: brandProducts[0]?.image ? toAbsoluteUrl(brandProducts[0].image) : DEFAULT_OG_IMAGE,
      imageAlt: brandName,
      noscriptLinks: [
        ...listed.slice(0, 12),
        { name: translate(locale, 'navBrands'), url: `/${locale}/brands` },
      ],
      jsonLd: { '@context': 'https://schema.org', '@graph': graph },
    };
  }

  if (route.kind === 'shops') {
    const pageTitle = translate(locale, 'shopsTitle');
    const title = translate(locale, 'seoShopsTitle');
    const countryShops = catalog.shops.filter((s) => s.country === market.country);
    const description = translate(locale, 'seoShopsCountDesc', {
      count: countryShops.length || catalog.shops.length,
    });
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: translate(locale, 'navShops'), url: path },
      ],
      canonicalUrl
    );
    const listed = (countryShops.length ? countryShops : catalog.shops).slice(0, 24).map((s) => ({
      name: s.name,
      url: `/${locale}/shops/${s.slug}`,
    }));
    const itemList = buildItemListJsonLd({
      id: `${canonicalUrl}#itemlist`,
      name: pageTitle,
      items: listed,
    });
    return {
      ...baseResult,
      title,
      description,
      heading: pageTitle,
      noscriptLinks: listed.slice(0, 16),
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          buildCollectionJsonLd({
            name: pageTitle,
            description,
            path,
            locale,
            breadcrumbId: crumbs['@id'],
            mainEntityId: itemList['@id'],
          }),
          itemList,
          crumbs,
        ],
      },
    };
  }

  if (route.kind === 'shop-detail') {
    const shop = route.shop;
    const shopProducts = catalog.productsByShop.get(shop.slug) || [];
    const title = `${shop.name} — ${translate(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`;
    const locStr = shop.city && shop.province ? ` (${shop.city}, ${shop.province})` : '';
    const description = translate(locale, 'seoCatalogDesc', {
      title: shop.name,
      loc: locStr,
      count: shopProducts.length,
      curr: market.currency,
    });
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: translate(locale, 'navShops'), url: `/${locale}/shops` },
        { name: shop.name, url: path },
      ],
      canonicalUrl
    );
    const listed = shopProducts.slice(0, 16).map((p) => ({
      name: getFullProductName(p, lang),
      url: `/${locale}/product/${p.slug}`,
    }));
    const itemList = listed.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: shop.name,
          items: listed,
        })
      : null;
    const graph = [
      buildCollectionJsonLd({
        name: shop.name,
        description,
        path,
        locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList ? itemList['@id'] : null,
        about: [shop.name, `${shop.city} clothing store`, `${shop.name} fashion deals`],
      }),
    ];
    if (itemList) graph.push(itemList);
    graph.push(crumbs);
    return {
      ...baseResult,
      title,
      description,
      heading: shop.name,
      image: shopProducts[0]?.image ? toAbsoluteUrl(shopProducts[0].image) : DEFAULT_OG_IMAGE,
      imageAlt: shop.name,
      noscriptLinks: [
        ...listed.slice(0, 12),
        { name: translate(locale, 'navShops'), url: `/${locale}/shops` },
      ],
      jsonLd: { '@context': 'https://schema.org', '@graph': graph },
    };
  }

  if (route.kind === 'builder' || route.kind === 'compare') {
    const isBuilder = route.kind === 'builder';
    const title = translate(locale, isBuilder ? 'seoBuilderTitle' : 'seoCompareTitle');
    const description = translate(locale, isBuilder ? 'seoBuilderDesc' : 'seoCompareDesc');
    const heading = translate(locale, isBuilder ? 'builderTitle' : 'compareTitle');
    const navLabel = translate(locale, isBuilder ? 'navBuilder' : 'navCompare');
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: navLabel, url: path },
      ],
      canonicalUrl
    );
    const webApp = buildWebApplicationJsonLd({
      name: heading,
      description,
      path,
      locale,
    });
    const webPage = buildWebPageJsonLd({
      name: title,
      description,
      path,
      locale,
      breadcrumbId: crumbs['@id'],
      mainEntityId: webApp['@id'],
    });
    return {
      ...baseResult,
      title,
      description,
      heading,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [webPage, webApp, crumbs],
      },
    };
  }

  if (route.kind === 'about' || route.kind === 'faq') {
    const isFaq = route.kind === 'faq';
    const pageName = translate(locale, isFaq ? 'faqTitle' : 'aboutTitle');
    const title = translate(locale, isFaq ? 'seoFaqTitle' : 'seoAboutTitle');
    const description = translate(locale, isFaq ? 'seoFaqDesc' : 'seoAboutDesc');
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${locale}` },
        { name: pageName, url: path },
      ],
      canonicalUrl
    );
    const mainSchema = isFaq
      ? buildFaqJsonLd(FAQ_ITEMS, lang, {
          path,
          locale,
          name: pageName,
          description,
          breadcrumbId: crumbs['@id'],
        })
      : buildAboutJsonLd({
          name: pageName,
          description,
          path,
          locale,
          breadcrumbId: crumbs['@id'],
        });
    return {
      ...baseResult,
      title,
      description,
      heading: pageName,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [mainSchema, crumbs],
      },
    };
  }

  // Product deep link
  const p = route.product;
  const fullName = getFullProductName(p, lang);
  const summary = locText(p.summary, lang);
  const priceStr = formatCAD(p.bestPrice, locale);
  const shopName = p.offers?.[0]?.shopName || 'Best Clothing Deals';
  const curr = market.currency;
  const disc = p.discountPct > 0 ? ` (−${p.discountPct}%)` : '';
  const title = `${fullName} — ${priceStr} ${curr}${disc} | ${SITE_NAME}`;
  const description = translate(locale, 'seoProductDescTpl', {
    name: fullName,
    price: priceStr,
    curr,
    shop: shopName,
    disc,
    summary,
    shops: p.offers?.length || 1,
  });

  const crumbTrail = [{ name: 'Best Clothing Deals', url: `/${locale}` }];
  if (p.category) {
    crumbTrail.push({
      name: locText(p.category.name, lang),
      url: `/${locale}/category/${p.category.slug}`,
    });
  }
  if (p.subcategory) {
    crumbTrail.push({
      name: locText(p.subcategory.name, lang),
      url: `/${locale}/category/${p.subcategory.slug}`,
    });
  }
  crumbTrail.push({ name: fullName, url: path });

  const crumbsList = buildBreadcrumbJsonLd(crumbTrail, canonicalUrl);
  const productSchema = buildProductJsonLd(p, locale, lang);
  const webPageSchema = buildWebPageJsonLd({
    type: 'ItemPage',
    name: title,
    description,
    path,
    locale,
    image: p.image,
    breadcrumbId: crumbsList['@id'],
    mainEntityId: productSchema ? productSchema['@id'] : null,
  });

  const displayAmount = convertFromCad(p.bestPrice, locale).toFixed(2);
  const offerCount = p.offers?.length || 1;
  const stockLabel = translate(locale, p.inStock ? 'inStock' : 'outOfStock');
  const shopsLabel =
    offerCount === 1
      ? translate(locale, 'shopCountOne')
      : translate(locale, 'shopsCount', { n: offerCount });

  const noscriptLinks = [
    ...crumbTrail.slice(0, -1),
    ...(p.brandSlug
      ? [{ name: p.brandName || p.brandSlug, url: `/${locale}/brands/${p.brandSlug}` }]
      : []),
    ...(p.offers || []).slice(0, 4).map((o) => ({
      name: o.shopName,
      url: `/${locale}/shops/${o.shopSlug}`,
    })),
  ];

  return {
    ...baseResult,
    title,
    description,
    heading: fullName,
    ogType: 'product',
    image: toAbsoluteUrl(p.image),
    imageAlt: fullName,
    ogProduct: {
      amount: displayAmount,
      currency: curr,
      availability: p.inStock ? 'instock' : 'oos',
      brand: p.brandName || 'Best Clothing Deals',
      sku: p.sku || p.slug,
    },
    twitterLabels: [
      {
        label: translate(locale, 'currentBestPrice'),
        data: `${priceStr} ${curr}${disc}`,
      },
      {
        label: stockLabel,
        data: `${shopName} · ${shopsLabel}`,
      },
    ],
    noscriptLinks,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [webPageSchema, productSchema, crumbsList].filter(Boolean),
    },
  };
}
