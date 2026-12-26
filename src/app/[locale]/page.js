import { getMarket } from '../../config/markets.js';
import { getFeaturedTopicHubs } from '../../config/seoTopicCopy.js';
import {
  SITE_NAME,
  SITE_ORIGIN,
  DEFAULT_OG_IMAGE,
  tServer,
  locTextServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  buildWebPageJsonLd,
  buildSiteNavigationJsonLd,
} from '../../utils/seo.js';
import { getServerHomeData } from '../../utils/serverData.js';
import JsonLdScript from '../../components/JsonLdScript.jsx';
import HomeView from '../../views/HomeView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: tServer(locale, 'seoHomeTitle'),
    description: tServer(locale, 'seoHomeDesc'),
    path: `/${locale}`,
    locale,
  });
}

export default async function HomePage({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const lang = market.lang;
  const homeData = getServerHomeData(locale);

  const canonicalUrl = `${SITE_ORIGIN}/${locale}`;
  const crumbs = buildBreadcrumbJsonLd(
    [{ name: SITE_NAME, url: `/${locale}` }],
    canonicalUrl
  );

  const topDeals = (homeData?.allCatalogPreview || []).slice(0, 12).map((p) => {
    const rawName = locTextServer(p.name, lang);
    const fullName =
      p.brandName && !rawName.toLowerCase().startsWith(p.brandName.toLowerCase())
        ? `${p.brandName} ${rawName}`
        : rawName;
    return { name: fullName, url: `/${locale}/product/${p.slug}` };
  });

  const dealsList = buildItemListJsonLd({
    id: `${canonicalUrl}#featured-deals`,
    name: tServer(locale, 'liveExplorerTitle'),
    items: topDeals,
  });

  const coreNav = [
    { name: tServer(locale, 'allDeals'), url: `/${locale}/deals` },
    { name: tServer(locale, 'navTodaysDrops'), url: `/${locale}/todays-drops` },
    { name: tServer(locale, 'footerOuterwear'), url: `/${locale}/category/outerwear` },
    { name: tServer(locale, 'footerFootwear'), url: `/${locale}/category/footwear` },
    { name: tServer(locale, 'navBrands'), url: `/${locale}/brands` },
    { name: tServer(locale, 'navShops'), url: `/${locale}/shops` },
    { name: tServer(locale, 'navBuilder'), url: `/${locale}/builder` },
    { name: tServer(locale, 'compareTitle'), url: `/${locale}/compare` },
    ...getFeaturedTopicHubs(locale).map((h) => ({ name: h.label, url: h.to })),
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      buildWebPageJsonLd({
        type: 'CollectionPage',
        name: tServer(locale, 'seoHomeTitle'),
        description: tServer(locale, 'seoHomeDesc'),
        path: `/${locale}`,
        locale,
        image: DEFAULT_OG_IMAGE,
        breadcrumbId: crumbs['@id'],
        mainEntityId: dealsList['@id'],
      }),
      buildSiteNavigationJsonLd(locale, coreNav),
      dealsList,
      crumbs,
    ],
  };

  return (
    <>
      <JsonLdScript data={jsonLd} />
      <HomeView initialData={homeData} />
    </>
  );
}
