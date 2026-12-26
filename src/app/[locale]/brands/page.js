import { getMarket } from '../../../config/markets.js';
import {
  SITE_ORIGIN,
  tServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../../../utils/seo.js';
import { getServerBrandsData } from '../../../utils/serverData.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import BrandsView from '../../../views/BrandsView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const data = getServerBrandsData();
  const count = (data?.brands || []).length;

  return buildNextMetadata({
    title: tServer(locale, 'seoBrandsTitle'),
    description: tServer(locale, 'seoBrandsCountDesc', { count, curr: market.currency }),
    path: `/${locale}/brands`,
    locale,
  });
}

export default async function BrandsPage({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const data = getServerBrandsData();
  const brands = data?.brands || [];

  const path = `/${locale}/brands`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const pageTitle = tServer(locale, 'brandsTitle');
  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navBrands'), url: path },
    ],
    canonicalUrl
  );
  const itemList = buildItemListJsonLd({
    id: `${canonicalUrl}#itemlist`,
    name: pageTitle,
    items: brands.slice(0, 24).map((b) => ({
      name: b.name,
      url: `/${locale}/brands/${b.slug}`,
    })),
  });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      buildCollectionJsonLd({
        name: pageTitle,
        description: tServer(locale, 'seoBrandsCountDesc', {
          count: brands.length,
          curr: market.currency,
        }),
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
      <BrandsView initialBrands={brands} />
    </>
  );
}
