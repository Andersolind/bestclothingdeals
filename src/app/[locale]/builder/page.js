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
import BuilderView from '../../../views/BuilderView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return buildNextMetadata({
    title: tServer(locale, 'seoBuilderTitle'),
    description: tServer(locale, 'seoBuilderDesc'),
    path: `/${locale}/builder`,
    locale,
  });
}

export default async function BuilderPage({ params }) {
  const { locale } = await params;
  const home = getServerHomeData(locale);
  const path = `/${locale}/builder`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const heading = tServer(locale, 'builderTitle');
  const description = tServer(locale, 'seoBuilderDesc');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navBuilder'), url: path },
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
      <BuilderView initialCatalog={home?.allCatalogPreview || []} />
    </>
  );
}
