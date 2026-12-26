import {
  SITE_ORIGIN,
  tServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildWebApplicationJsonLd,
} from '../../../utils/seo.js';
import { getServerHomeData } from '../../../utils/serverData.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import CompareView from '../../../views/CompareView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: tServer(locale, 'seoCompareTitle'),
    description: tServer(locale, 'seoCompareDesc'),
    path: `/${locale}/compare`,
    locale,
  });
}

export default async function ComparePage({ params }) {
  const { locale } = await params;
  const home = getServerHomeData(locale);
  const path = `/${locale}/compare`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const heading = tServer(locale, 'compareTitle');
  const description = tServer(locale, 'seoCompareDesc');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navCompare'), url: path },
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
    type: 'WebPage',
    name: heading,
    description,
    path,
    locale,
    breadcrumbId: crumbs['@id'],
    mainEntityId: webApp['@id'],
  });

  return (
    <>
      <JsonLdScript data={{ '@context': 'https://schema.org', '@graph': [webPage, webApp, crumbs] }} />
      <CompareView initialCatalog={home?.allCatalogPreview || []} />
    </>
  );
}
