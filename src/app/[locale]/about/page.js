import { DISTINCT_LANGUAGE_LOCALES } from '../../../config/markets.js';
import {
  SITE_ORIGIN,
  tServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildAboutJsonLd,
} from '../../../utils/seo.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import InfoView from '../../../views/InfoView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const canonicalLocale = DISTINCT_LANGUAGE_LOCALES.includes(locale) ? locale : 'en-ca';
  return buildNextMetadata({
    title: tServer(locale, 'seoAboutTitle'),
    description: tServer(locale, 'seoAboutDesc'),
    path: `/${locale}/about`,
    canonicalPath: `/${canonicalLocale}/about`,
    alternateLocales: DISTINCT_LANGUAGE_LOCALES,
    locale,
  });
}

export default async function AboutPage({ params }) {
  const { locale } = await params;
  const canonicalLocale = DISTINCT_LANGUAGE_LOCALES.includes(locale) ? locale : 'en-ca';
  const path = `/${locale}/about`;
  const canonicalUrl = `${SITE_ORIGIN}/${canonicalLocale}/about`;
  const title = tServer(locale, 'aboutTitle');
  const description = tServer(locale, 'seoAboutDesc');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: title, url: path },
    ],
    canonicalUrl
  );
  const aboutLd = buildAboutJsonLd({
    name: title,
    description,
    path,
    locale,
    breadcrumbId: crumbs['@id'],
  });

  return (
    <>
      <JsonLdScript data={{ '@context': 'https://schema.org', '@graph': [aboutLd, crumbs] }} />
      <InfoView locale={locale} page="about" />
    </>
  );
}
