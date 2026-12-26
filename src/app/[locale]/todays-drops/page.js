import { getMarket } from '../../../config/markets.js';
import {
  SITE_ORIGIN,
  tServer,
  locTextServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../../../utils/seo.js';
import { getServerProductsData } from '../../../utils/serverData.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import CatalogView from '../../../views/CatalogView.jsx';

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
  const { locale } = await params;
  return buildNextMetadata({
    title: tServer(locale, 'seoTodaysDropsTitle'),
    description: tServer(locale, 'seoTodaysDropsDesc'),
    path: `/${locale}/todays-drops`,
    locale,
  });
}

export default async function TodaysDropsPage({ params, searchParams }) {
  const { locale } = await params;
  const sp = normalizeQuery(await searchParams);
  const market = getMarket(locale);
  const catalog = getServerProductsData({
    ...sp,
    locale,
    onSale: 'true',
    sort: sp.sort || 'discount_desc',
    limit: sp.limit || '18',
  });

  const path = `/${locale}/todays-drops`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const pageTitle = tServer(locale, 'navTodaysDrops');
  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: pageTitle, url: path },
    ],
    canonicalUrl
  );
  const listed = (catalog?.items || []).slice(0, 16).map((p) => ({
    name: locTextServer(p.name, market.lang),
    url: `/${locale}/product/${p.slug}`,
  }));
  const itemList = buildItemListJsonLd({
    id: `${canonicalUrl}#itemlist`,
    name: pageTitle,
    items: listed,
  });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      buildCollectionJsonLd({
        name: pageTitle,
        description: tServer(locale, 'seoTodaysDropsDesc'),
        path,
        locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList['@id'],
      }),
      itemList,
      crumbs,
    ],
  };

  return (
    <>
      <JsonLdScript data={jsonLd} />
      <CatalogView mode="todays-drops" initialCatalog={catalog} />
    </>
  );
}
