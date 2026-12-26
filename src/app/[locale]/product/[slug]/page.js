import {
  getMarket,
  getNativeLocalesForCountries,
  convertFromCad,
} from '../../../../config/markets.js';
import { formatCAD } from '../../../../i18n/messages.js';
import {
  SITE_NAME,
  SITE_ORIGIN,
  tServer,
  locTextServer,
  toAbsoluteUrl,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildProductJsonLd,
} from '../../../../utils/seo.js';
import { getServerProductDetail } from '../../../../utils/serverData.js';
import JsonLdScript from '../../../../components/JsonLdScript.jsx';
import ProductView from '../../../../views/ProductView.jsx';

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const market = getMarket(locale);
  const product = getServerProductDetail(slug, locale);

  if (!product) {
    return buildNextMetadata({
      title: `${tServer(locale, 'productNotFound')} | ${SITE_NAME}`,
      description: tServer(locale, 'seoDealsDesc'),
      path: `/${locale}/product/${slug}`,
      locale,
      noindex: true,
    });
  }

  const rawName = locTextServer(product.name, market.lang);
  const fullName =
    product.brandName && !rawName.toLowerCase().startsWith(product.brandName.toLowerCase())
      ? `${product.brandName} ${rawName}`
      : rawName;
  const priceStr = formatCAD(product.bestPrice, locale);
  const nativeLocales = getNativeLocalesForCountries(product.countries);
  const canonicalLocale = nativeLocales.includes(locale)
    ? locale
    : nativeLocales[0] || 'en-ca';

  const title =
    product.discountPct > 0
      ? `${fullName} — ${priceStr} (−${product.discountPct}%) | ${SITE_NAME}`
      : `${fullName} — ${priceStr} | ${SITE_NAME}`;
  const description = `${locTextServer(product.summary, market.lang)} ${tServer(
    locale,
    'compareAcrossShops',
    {
      count: product.offers?.length || 1,
      curr: market.currency,
    }
  )}`.trim();

  return buildNextMetadata({
    title,
    description,
    path: `/${locale}/product/${slug}`,
    canonicalPath: `/${canonicalLocale}/product/${slug}`,
    alternateLocales: nativeLocales,
    locale,
    ogType: 'product',
    image: toAbsoluteUrl(product.image),
    imageAlt: fullName,
    twitterLabels: [
      { label: tServer(locale, 'bestPrice'), data: priceStr },
      {
        label: tServer(locale, 'retailers'),
        data: `${product.offers?.length || 1} · ${product.discountPct > 0 ? `−${product.discountPct}%` : market.currency}`,
      },
    ],
  });
}

export default async function ProductPage({ params }) {
  const { locale, slug } = await params;
  const market = getMarket(locale);
  const product = getServerProductDetail(slug, locale);

  let jsonLd = null;
  let productMeta = null;

  if (product) {
    const rawName = locTextServer(product.name, market.lang);
    const fullName =
      product.brandName && !rawName.toLowerCase().startsWith(product.brandName.toLowerCase())
        ? `${product.brandName} ${rawName}`
        : rawName;
    const path = `/${locale}/product/${product.slug}`;
    const nativeLocales = getNativeLocalesForCountries(product.countries);
    const canonicalLocale = nativeLocales.includes(locale)
      ? locale
      : nativeLocales[0] || 'en-ca';
    const canonicalUrl = `${SITE_ORIGIN}/${canonicalLocale}/product/${product.slug}`;

    const crumbTrail = [{ name: 'Best Clothing Deals', url: `/${locale}` }];
    if (product.category?.slug) {
      crumbTrail.push({
        name: locTextServer(product.category.name, market.lang),
        url: `/${locale}/category/${product.category.slug}`,
      });
    }
    crumbTrail.push({ name: fullName, url: path });

    const crumbs = buildBreadcrumbJsonLd(crumbTrail, canonicalUrl);
    const productNode = buildProductJsonLd(product, locale, market.lang);
    const webPage = buildWebPageJsonLd({
      type: 'ItemPage',
      name: fullName,
      description: locTextServer(product.summary, market.lang),
      path,
      locale,
      image: product.image,
      breadcrumbId: crumbs['@id'],
      mainEntityId: productNode?.['@id'],
    });

    jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [webPage, productNode, crumbs].filter(Boolean),
    };

    productMeta = {
      amount: convertFromCad(Number(product.bestPrice || 0), locale).toFixed(2),
      currency: market.currency,
      availability: product.inStock ? 'instock' : 'oos',
      brand: product.brandName || SITE_NAME,
      retailerItemId: product.sku || product.slug,
    };
  }

  return (
    <>
      {productMeta && (
        <>
          <meta property="og:type" content="product" />
          <meta property="product:price:amount" content={productMeta.amount} />
          <meta property="product:price:currency" content={productMeta.currency} />
          <meta property="product:availability" content={productMeta.availability} />
          <meta property="product:brand" content={productMeta.brand} />
          <meta property="product:retailer_item_id" content={productMeta.retailerItemId} />
        </>
      )}
      {jsonLd && <JsonLdScript data={jsonLd} />}
      <ProductView initialProduct={product} />
    </>
  );
}
