import { getMarket } from '../../../../config/markets.js';
import { getBrandSeoTopic } from '../../../../config/seoTopicCopy.js';
import {
  SITE_NAME,
  SITE_ORIGIN,
  tServer,
  locTextServer,
  toAbsoluteUrl,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../../../../utils/seo.js';
import { getServerBrandDetail, getServerProductsData } from '../../../../utils/serverData.js';
import JsonLdScript from '../../../../components/JsonLdScript.jsx';
import CatalogView from '../../../../views/CatalogView.jsx';

function normalizeQuery(sp = {}) {
  const out = {};
  for (const [k, v] of Object.entries(sp || {})) {
    if (v !== undefined && v !== null) {
      out[k] = Array.isArray(v) ? v[0] : String(v);
    }
  }
  return out;
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const market = getMarket(locale);
  const brand = getServerBrandDetail(slug);
  const catalog = getServerProductsData({ locale, brand: slug, limit: '18' });
  const brandName = brand?.name || slug;
  const topic = getBrandSeoTopic(brandName, {
    lang: market.lang,
    count: catalog?.total || 0,
    curr: market.currency,
  });

  return buildNextMetadata({
    title: `${brandName} — ${tServer(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`,
    description:
      topic?.summary ||
      tServer(locale, 'seoCatalogDesc', {
        title: brandName,
        loc: '',
        count: catalog?.total || 0,
        curr: market.currency,
      }),
    path: `/${locale}/brands/${slug}`,
    locale,
    image: catalog?.items?.[0]?.image ? toAbsoluteUrl(catalog.items[0].image) : undefined,
    imageAlt: brandName,
  });
}

export default async function BrandDetailPage({ params, searchParams }) {
  const { locale, slug } = await params;
  const sp = normalizeQuery(await searchParams);
  const market = getMarket(locale);
  const brand = getServerBrandDetail(slug);
  const catalog = getServerProductsData({
    ...sp,
    locale,
    brand: slug,
    limit: sp.limit || '18',
  });

  const brandName = brand?.name || slug;
  const topic = getBrandSeoTopic(brandName, {
    lang: market.lang,
    count: catalog?.total || 0,
    curr: market.currency,
  });
  const path = `/${locale}/brands/${slug}`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navBrands'), url: `/${locale}/brands` },
      { name: brandName, url: path },
    ],
    canonicalUrl
  );
  const listed = (catalog?.items || []).slice(0, 16).map((p) => ({
    name: locTextServer(p.name, market.lang),
    url: `/${locale}/product/${p.slug}`,
  }));
  const itemList = listed.length
    ? buildItemListJsonLd({ id: `${canonicalUrl}#itemlist`, name: brandName, items: listed })
    : null;

  const graph = [
    buildCollectionJsonLd({
      name: brandName,
      description:
        topic?.summary ||
        tServer(locale, 'seoCatalogDesc', {
          title: brandName,
          loc: '',
          count: catalog?.total || 0,
          curr: market.currency,
        }),
      path,
      locale,
      breadcrumbId: crumbs['@id'],
      mainEntityId: itemList ? itemList['@id'] : null,
      about: topic?.about || null,
    }),
  ];
  if (itemList) graph.push(itemList);
  graph.push(crumbs);

  return (
    <>
      <JsonLdScript data={{ '@context': 'https://schema.org', '@graph': graph }} />
      <CatalogView mode="brand" slug={slug} initialCatalog={catalog} initialBrand={brand} />
    </>
  );
}
