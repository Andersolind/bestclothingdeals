/**
 * Server + Client SEO metadata, canonical/hreflang links, Open Graph, Twitter Cards,
 * and Schema.org JSON-LD @graph builders for Next.js App Router.
 */

import { getMarket, SUPPORTED_LOCALES, isSupportedLocale, convertFromCad } from '../config/markets.js';
import { MESSAGES } from '../i18n/messages.js';

export const SITE_ORIGIN = 'https://bestclothingdeals.com';
export const SITE_NAME = 'Best Clothing Deals';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/logo-512.png`;
export const INDEX_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex, follow';

export function tServer(locale, key, vars = {}) {
  const dict = MESSAGES[locale] || MESSAGES['en-ca'];
  let text = dict[key] ?? MESSAGES['en-ca'][key] ?? key;
  Object.entries(vars).forEach(([k, v]) => {
    text = text.replaceAll(`{${k}}`, String(v));
  });
  return text;
}

export function locTextServer(obj, lang = 'en') {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] || obj.en || '';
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

/**
 * Builds Next.js `generateMetadata` return object with canonical URL,
 * hreflang alternates (including x-default), OpenGraph, Twitter, geo tags, and robots.
 */
export function buildNextMetadata({
  title,
  description,
  path,
  canonicalPath: canonicalPathOverride = null,
  alternateLocales = null,
  locale = 'en-ca',
  noindex = false,
  ogType = 'website',
  image = DEFAULT_OG_IMAGE,
  imageAlt = 'Best Clothing Deals — Multi-shop clothing & footwear price tracker',
  twitterLabels = null,
} = {}) {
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

  const languages = {};
  for (const locCode of validAlternates) {
    const m = getMarket(locCode);
    languages[m.hreflang] = `${SITE_ORIGIN}/${locCode}${suffix}`;
  }
  languages['x-default'] = `${SITE_ORIGIN}/${xDefaultLocale}${suffix}`;

  const absImage = toAbsoluteUrl(image);
  const alternateOgLocales = validAlternates
    .filter((l) => l !== market.locale)
    .map((l) => getMarket(l).ogLocale);

  const other = {
    'geo.region': 'CA-ON',
    'geo.placename': 'Toronto, Ontario',
    'geo.position': '43.6532;-79.3832',
    ICBM: '43.6532, -79.3832',
  };

  if (Array.isArray(twitterLabels)) {
    twitterLabels.slice(0, 2).forEach((pair, idx) => {
      if (pair?.label && pair?.data) {
        other[`twitter:label${idx + 1}`] = String(pair.label);
        other[`twitter:data${idx + 1}`] = String(pair.data);
      }
    });
  }

  const openGraph = {
    siteName: SITE_NAME,
    locale: market.ogLocale,
    alternateLocale: alternateOgLocales,
    title,
    description,
    url: canonicalUrl,
    images: [{ url: absImage, alt: imageAlt }],
  };
  if (ogType === 'website') {
    openGraph.type = 'website';
  }

  return {
    title,
    description,
    robots: noindex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          'max-image-preview': 'large',
          'max-snippet': -1,
          'max-video-preview': -1,
        },
    alternates: {
      canonical: canonicalUrl,
      languages,
    },
    openGraph,
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [{ url: absImage, alt: imageAlt }],
    },
    other,
  };
}

export const ORG_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'ClothingStore',
      '@id': 'https://bestclothingdeals.com/#organization',
      name: 'Best Clothing Deals',
      alternateName: 'Best Clothing Deals Radar',
      url: 'https://bestclothingdeals.com/en-ca',
      logo: {
        '@type': 'ImageObject',
        '@id': 'https://bestclothingdeals.com/#logo',
        url: 'https://bestclothingdeals.com/logo-512.png',
        contentUrl: 'https://bestclothingdeals.com/logo-512.png',
        width: 512,
        height: 512,
        caption: 'Best Clothing Deals',
      },
      image: 'https://bestclothingdeals.com/logo-512.png',
      description:
        'Independent clothing, streetwear, outerwear, and footwear price tracker monitoring 70+ boutiques across Canada, the US, the UK, Portugal, and Italy.',
      priceRange: '$-$$$$',
      currenciesAccepted: 'CAD, USD, GBP, EUR',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Toronto',
        addressRegion: 'ON',
        addressCountry: 'CA',
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: 43.6532,
        longitude: -79.3832,
      },
      areaServed: [
        { '@type': 'City', name: 'Toronto' },
        { '@type': 'City', name: 'Montreal' },
        { '@type': 'City', name: 'Vancouver' },
        { '@type': 'Country', name: 'Canada' },
        { '@type': 'Country', name: 'United States' },
        { '@type': 'Country', name: 'United Kingdom' },
        { '@type': 'Country', name: 'Portugal' },
        { '@type': 'Country', name: 'Italy' },
      ],
      knowsAbout: [
        'Outerwear, Parkas, Puffers & Tailored Coats',
        'Heavyweight Streetwear Hoodies & Graphic Tees',
        'Selvedge Denim, Chinos & Everyday Trousers',
        'Merino & Cashmere Knitwear',
        'Sneakers, Leather Boots & Handcrafted Loafers',
        'Dresses, Tailoring & Contemporary Menswear and Womenswear',
        'Activewear, Fleece Midlayers & Joggers',
        'Leather Bags, Totes, Backpacks & Accessories',
        'Multi-Shop Clothing Price Comparison',
        '180-Day Apparel Price History & Drop Alerts',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': 'https://bestclothingdeals.com/#website',
      name: 'Best Clothing Deals',
      url: 'https://bestclothingdeals.com/en-ca',
      inLanguage: ['en-CA', 'fr-CA', 'en-US', 'en-GB', 'pt-PT', 'it-IT'],
      publisher: { '@id': 'https://bestclothingdeals.com/#organization' },
      potentialAction: {
        '@type': 'SearchAction',
        target: 'https://bestclothingdeals.com/en-ca/search?q={search_term_string}',
        'query-input': 'required name=search_term_string',
      },
    },
  ],
};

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
  const cleaned = items.filter((it) => it && it.url && it.name).slice(0, 24);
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

  return {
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
