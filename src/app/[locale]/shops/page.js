import { getMarket } from '../../../config/markets.js';
import {
  SITE_ORIGIN,
  tServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../../../utils/seo.js';
import { getServerShopsData } from '../../../utils/serverData.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import ShopsView from '../../../views/ShopsView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const data = getServerShopsData({ country: market.country });
  const count = data?.total || data?.shops?.length || 0;

  return buildNextMetadata({
    title: tServer(locale, 'seoShopsTitle'),
    description: tServer(locale, 'seoShopsCountDesc', { count }),
    path: `/${locale}/shops`,
    locale,
  });
}

export default async function ShopsPage({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const data = getServerShopsData({ country: market.country });

  const path = `/${locale}/shops`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const pageTitle = tServer(locale, 'shopsTitle');
  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navShops'), url: path },
    ],
    canonicalUrl
  );
  const itemList = buildItemListJsonLd({
    id: `${canonicalUrl}#itemlist`,
    name: pageTitle,
    items: (data?.shops || []).slice(0, 24).map((s) => ({
      name: s.name,
      url: `/${locale}/shops/${s.slug}`,
    })),
  });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      buildCollectionJsonLd({
        name: pageTitle,
        description: tServer(locale, 'seoShopsCountDesc', {
          count: data?.total || data?.shops?.length || 0,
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
      <ShopsView initialData={data} />
    </>
  );
}
