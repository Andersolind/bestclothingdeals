/**
 * Dynamic SEO metadata, canonical/hreflang links, Open Graph, Twitter Cards,
 * and Schema.org JSON-LD @graph management for Best Clothing Deals.
 */

import { getMarket, SUPPORTED_LOCALES, isSupportedLocale, convertFromCad } from '../config/markets.js';

export const SITE_ORIGIN = 'https://bestclothingdeals.com';
export const SITE_NAME = 'Best Clothing Deals';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/logo-512.png`;
export const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex, follow';

const PRODUCT_OG_META_KEYS = [
  'product:price:amount',
  'product:price:currency',
  'product:availability',
  'product:brand',
  'product:retailer_item_id',
];

const TWITTER_LABEL_META_KEYS = [
  'twitter:label1',
  'twitter:data1',
  'twitter:label2',
  'twitter:data2',
];

function ensureMeta(attrName, attrValue, content) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attrName, attrValue) {
  if (typeof document === 'undefined') return;
  document.head
    .querySelectorAll(`meta[${attrName}="${attrValue}"]`)
    .forEach((node) => node.remove());
}

function ensureLink(rel, href, extraAttrs = {}) {
  if (typeof document === 'undefined') return;
  const selectorParts = [`link[rel="${rel}"]`];
  Object.entries(extraAttrs).forEach(([k, v]) => {
    selectorParts.push(`[${k}="${v}"]`);
  });
  let el = document.head.querySelector(selectorParts.join(''));
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    Object.entries(extraAttrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function normalizeCanonicalPath(rawPath, locale = 'en-ca') {
  const cleanLoc = isSupportedLocale(locale) ? String(locale).toLowerCase() : 'en-ca';
  let pathname = String(rawPath || `/${cleanLoc}`).split('?')[0].split('#')[0];
  if (!pathname.startsWith('/')) pathname = `/${pathname}`;
  pathname = pathname.replace(/\/+$/, '') || `/${cleanLoc}`;
  if (!/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/.test(pathname)) {
    pathname = `/${cleanLoc}${pathname === '/' ? '' : pathname}`;
  }
  return pathname;
}

export function toAbsoluteUrl(maybeRelative) {
  if (!maybeRelative) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  const normalized = maybeRelative.startsWith('/') ? maybeRelative : `/${maybeRelative}`;
  return `${SITE_ORIGIN}${normalized}`;
}

export function computePriceValidUntil(daysAhead = 30) {
  const dt = new Date(Date.now() + daysAhead * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

export function applySeo({
  title,
  description,
  path,
  canonicalPath: canonicalPathOverride = null,
  alternateLocales = null,
  locale = 'en-ca',
  robots = INDEX_ROBOTS,
  ogType = 'website',
  image = DEFAULT_OG_IMAGE,
  imageAlt = 'Best Clothing Deals — Multi-shop clothing & footwear price tracker',
  ogProduct = null,
  twitterLabels = null,
  jsonLd = null,
} = {}) {
  if (typeof document === 'undefined') return;

  const market = getMarket(locale);
  const currentPath = normalizeCanonicalPath(path, market.locale);
  const canonicalPath = canonicalPathOverride
    ? normalizeCanonicalPath(canonicalPathOverride, market.locale)
    : currentPath;
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const suffix = canonicalPath.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)/, '');
  const validAlternates =
    Array.isArray(alternateLocales) && alternateLocales.length
      ? alternateLocales.filter((l) => SUPPORTED_LOCALES.includes(l))
      : SUPPORTED_LOCALES;
  const xDefaultLocale = validAlternates.includes('en-ca')
    ? 'en-ca'
    : validAlternates[0] || 'en-ca';
  const xDefaultUrl = `${SITE_ORIGIN}/${xDefaultLocale}${suffix}`;
  const absImage = toAbsoluteUrl(image);

  document.documentElement.lang = market.hreflang;

  if (title) {
    document.title = title;
    ensureMeta('property', 'og:title', title);
    ensureMeta('name', 'twitter:title', title);
  }

  if (description) {
    ensureMeta('name', 'description', description);
    ensureMeta('property', 'og:description', description);
    ensureMeta('name', 'twitter:description', description);
  }

  ensureMeta('name', 'robots', robots);
  ensureLink('canonical', canonicalUrl);

  // Replace hreflang alternates cleanly so non-reciprocal locales never linger across SPA transitions
  document.head
    .querySelectorAll('link[rel="alternate"][hreflang]')
    .forEach((node) => node.remove());
  for (const locCode of validAlternates) {
    const m = getMarket(locCode);
    ensureLink('alternate', `${SITE_ORIGIN}/${locCode}${suffix}`, { hreflang: m.hreflang });
  }
  ensureLink('alternate', xDefaultUrl, { hreflang: 'x-default' });

  ensureMeta('property', 'og:site_name', SITE_NAME);
  ensureMeta('property', 'og:type', ogType);
  ensureMeta('property', 'og:url', canonicalUrl);
  ensureMeta('property', 'og:locale', market.ogLocale);
  // Refresh og:locale:alternate tags cleanly for all active alternate markets
  document.head
    .querySelectorAll('meta[property="og:locale:alternate"]')
    .forEach((node) => node.remove());
  for (const locCode of validAlternates) {
    if (locCode === market.locale) continue;
    const altMeta = document.createElement('meta');
    altMeta.setAttribute('property', 'og:locale:alternate');
    altMeta.setAttribute('content', getMarket(locCode).ogLocale);
    document.head.appendChild(altMeta);
  }
  ensureMeta('property', 'og:image', absImage);
  ensureMeta('property', 'og:image:alt', imageAlt);

  // Open Graph product-specific metadata (cleanly removed on non-product routes)
  if (ogProduct && ogType === 'product') {
    if (ogProduct.amount != null) ensureMeta('property', 'product:price:amount', String(ogProduct.amount));
    else removeMeta('property', 'product:price:amount');
    if (ogProduct.currency) ensureMeta('property', 'product:price:currency', String(ogProduct.currency));
    else removeMeta('property', 'product:price:currency');
    if (ogProduct.availability) ensureMeta('property', 'product:availability', String(ogProduct.availability));
    else removeMeta('property', 'product:availability');
    if (ogProduct.brand) ensureMeta('property', 'product:brand', String(ogProduct.brand));
    else removeMeta('property', 'product:brand');
    if (ogProduct.sku) ensureMeta('property', 'product:retailer_item_id', String(ogProduct.sku));
    else removeMeta('property', 'product:retailer_item_id');
  } else {
    for (const key of PRODUCT_OG_META_KEYS) {
      removeMeta('property', key);
    }
  }

  // Twitter / X Card tags
  ensureMeta('name', 'twitter:card', 'summary_large_image');
  ensureMeta('name', 'twitter:url', canonicalUrl);
  ensureMeta('name', 'twitter:image', absImage);
  ensureMeta('name', 'twitter:image:alt', imageAlt);

  for (const key of TWITTER_LABEL_META_KEYS) {
    removeMeta('name', key);
  }
  if (Array.isArray(twitterLabels)) {
    twitterLabels.slice(0, 2).forEach((pair, idx) => {
      if (pair?.label && pair?.data) {
        ensureMeta('name', `twitter:label${idx + 1}`, String(pair.label));
        ensureMeta('name', `twitter:data${idx + 1}`, String(pair.data));
      }
    });
  }

  // Page-specific JSON-LD script block (linked by @id to static #bcd-org-ld graph)
  const ldId = 'bcd-page-ld';
  let ldEl = document.getElementById(ldId);
  if (jsonLd) {
    if (!ldEl) {
      ldEl = document.createElement('script');
      ldEl.type = 'application/ld+json';
      ldEl.id = ldId;
      document.head.appendChild(ldEl);
    }
    ldEl.textContent = JSON.stringify(jsonLd);
  } else if (ldEl) {
    ldEl.remove();
  }
}

export function buildBreadcrumbJsonLd(items, canonicalUrl = '') {
  const lastItem = items[items.length - 1];
  const resolvedUrl = canonicalUrl || (lastItem?.url ? toAbsoluteUrl(lastItem.url) : '');
  return {
    '@type': 'BreadcrumbList',
    '@id': resolvedUrl ? `${resolvedUrl}#breadcrumb` : undefined,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : `${SITE_ORIGIN}${item.url}`,
    })),
  };
}

export function buildWebPageJsonLd({
  type = 'WebPage',
  name,
  description,
  path,
  locale = 'en-ca',
  mainEntityId = null,
  breadcrumbId = null,
  image = null,
} = {}) {
  const market = getMarket(locale);
  const url = `${SITE_ORIGIN}${normalizeCanonicalPath(path, market.locale)}`;
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name,
    description,
    inLanguage: market.hreflang,
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    about: { '@id': `${SITE_ORIGIN}/#organization` },
    primaryImageOfPage: image
      ? { '@type': 'ImageObject', url: toAbsoluteUrl(image) }
      : undefined,
    breadcrumb: breadcrumbId ? { '@id': breadcrumbId } : undefined,
    mainEntity: mainEntityId ? { '@id': mainEntityId } : undefined,
  };
}

export function buildItemListJsonLd({ id, name, items = [] } = {}) {
  const cleaned = items
    .filter((it) => it && it.url && it.name)
    .slice(0, 24);
  return {
    '@type': 'ItemList',
    '@id': id || undefined,
    name,
    numberOfItems: cleaned.length,
    itemListElement: cleaned.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: item.url.startsWith('http') ? item.url : `${SITE_ORIGIN}${item.url}`,
    })),
  };
}

export function buildSiteNavigationJsonLd(locale = 'en-ca', navItems = []) {
  const market = getMarket(locale);
  const baseUrl = `${SITE_ORIGIN}/${market.locale}`;
  return {
    '@type': 'SiteNavigationElement',
    '@id': `${baseUrl}#navigation`,
    name: `${SITE_NAME} Navigation`,
    hasPart: navItems
      .filter((it) => it && it.name && it.url)
      .map((item) => ({
        '@type': 'WebPage',
        name: item.name,
        url: item.url.startsWith('http') ? item.url : `${SITE_ORIGIN}${item.url}`,
      })),
  };
}

export function buildProductJsonLd(product, locale = 'en-ca', lang = 'en') {
  if (!product) return null;
  const rawName = typeof product.name === 'string' ? product.name : product.name?.[lang] || product.name?.en || '';
  const name =
    product.brandName && !rawName.toLowerCase().startsWith(product.brandName.toLowerCase())
      ? `${product.brandName} ${rawName}`
      : rawName;
  const summary =
    typeof product.summary === 'string' ? product.summary : product.summary?.[lang] || product.summary?.en || '';
  const market = getMarket(locale);
  const productUrl = `${SITE_ORIGIN}/${market.locale}/product/${product.slug}`;
  const offers = Array.isArray(product.offers) ? product.offers : [];
  const prices = offers.map((o) => Number(o.price)).filter((n) => Number.isFinite(n) && n > 0);
  const lowPriceCad = prices.length ? Math.min(...prices) : Number(product.bestPrice || 0);
  const highPriceCad = Math.max(
    Number(product.regularPrice || 0),
    prices.length ? Math.max(...prices) : lowPriceCad
  );
  const lowPrice = convertFromCad(lowPriceCad, market.locale);
  const highPrice = convertFromCad(highPriceCad, market.locale);
  const priceValidUntil = computePriceValidUntil(30);

  const offerEntries = offers.map((offer) => {
    const rawOfferUrl = offer.productUrl || offer.url;
    const offerUrl =
      rawOfferUrl && /^https?:\/\//i.test(rawOfferUrl)
        ? rawOfferUrl
        : `${SITE_ORIGIN}/${market.locale}/shops/${offer.shopSlug}`;
    const offerCurr = offer.currency || 'CAD';
    const offerVal =
      offerCurr === market.currency && Number.isFinite(Number(offer.nativePrice))
        ? Number(offer.nativePrice)
        : convertFromCad(Number(offer.price), market.locale);
    return {
      '@type': 'Offer',
      url: offerUrl,
      priceCurrency: market.currency,
      price: offerVal.toFixed(2),
      priceValidUntil,
      availability: offer.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'ClothingStore',
        name: offer.shopName,
        address: {
          '@type': 'PostalAddress',
          addressLocality: offer.city || 'Toronto',
          addressRegion: offer.province || 'ON',
          addressCountry: offer.country || 'CA',
        },
      },
    };
  });

  const schema = {
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    url: productUrl,
    mainEntityOfPage: { '@id': `${productUrl}#webpage` },
    name,
    description: summary,
    image: [toAbsoluteUrl(product.image)],
    sku: product.sku || undefined,
    gtin13: product.upc && /^\d{12,14}$/.test(String(product.upc)) ? String(product.upc) : undefined,
    brand: {
      '@type': 'Brand',
      name: product.brandName || 'Best Clothing Deals',
    },
    category: product.category?.name?.[lang] || product.category?.name?.en || 'Clothing',
    offers: {
      '@type': 'AggregateOffer',
      url: productUrl,
      priceCurrency: market.currency,
      lowPrice: lowPrice.toFixed(2),
      highPrice: highPrice.toFixed(2),
      offerCount: offers.length,
      availability: product.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      offers: offerEntries,
    },
  };

  return schema;
}

export function buildFaqJsonLd(
  faqItems,
  lang = 'en',
  { path = '', locale = 'en-ca', name = '', description = '', breadcrumbId = null } = {}
) {
  const market = getMarket(locale);
  const url = path ? `${SITE_ORIGIN}${normalizeCanonicalPath(path, market.locale)}` : undefined;
  return {
    '@type': 'FAQPage',
    '@id': url ? `${url}#faq` : undefined,
    url,
    name: name || undefined,
    description: description || undefined,
    inLanguage: url ? market.hreflang : undefined,
    isPartOf: url ? { '@id': `${SITE_ORIGIN}/#website` } : undefined,
    breadcrumb: breadcrumbId ? { '@id': breadcrumbId } : undefined,
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.q?.[lang] || item.q?.en || '',
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a?.[lang] || item.a?.en || '',
      },
    })),
  };
}

export function buildCollectionJsonLd({
  name,
  description,
  path,
  locale = 'en-ca',
  breadcrumbId = null,
  mainEntityId = null,
  about = null,
} = {}) {
  const market = getMarket(locale);
  const url = `${SITE_ORIGIN}${normalizeCanonicalPath(path, market.locale)}`;
  const aboutList = Array.isArray(about)
    ? about
        .map((term) => String(term || '').trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((term) => ({ '@type': 'Thing', name: term }))
    : undefined;
  return {
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    name,
    description,
    url,
    inLanguage: market.hreflang,
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    about: aboutList && aboutList.length ? aboutList : undefined,
    breadcrumb: breadcrumbId ? { '@id': breadcrumbId } : undefined,
    mainEntity: mainEntityId ? { '@id': mainEntityId } : undefined,
  };
}

export function buildAboutJsonLd({
  name,
  description,
  path,
  locale = 'en-ca',
  breadcrumbId = null,
} = {}) {
  const market = getMarket(locale);
  const url = `${SITE_ORIGIN}${normalizeCanonicalPath(path, market.locale)}`;
  return {
    '@type': 'AboutPage',
    '@id': `${url}#about`,
    name,
    description,
    url,
    inLanguage: market.hreflang,
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    breadcrumb: breadcrumbId ? { '@id': breadcrumbId } : undefined,
    mainEntity: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}

export function buildWebApplicationJsonLd({
  name,
  description,
  path,
  locale = 'en-ca',
  applicationCategory = 'ShoppingApplication',
} = {}) {
  const market = getMarket(locale);
  const url = `${SITE_ORIGIN}${normalizeCanonicalPath(path, market.locale)}`;
  return {
    '@type': 'WebApplication',
    '@id': `${url}#app`,
    name,
    description,
    url,
    inLanguage: market.hreflang,
    applicationCategory,
    operatingSystem: 'Any',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: market.currency,
    },
    publisher: { '@id': `${SITE_ORIGIN}/#organization` },
  };
}
