import { DISTINCT_LANGUAGE_LOCALES, getMarket } from '../../../config/markets.js';
import { FAQ_ITEMS } from '../../../config/faq.js';
import {
  SITE_ORIGIN,
  tServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
} from '../../../utils/seo.js';
import JsonLdScript from '../../../components/JsonLdScript.jsx';
import InfoView from '../../../views/InfoView.jsx';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const canonicalLocale = DISTINCT_LANGUAGE_LOCALES.includes(locale) ? locale : 'en-ca';
  return buildNextMetadata({
    title: tServer(locale, 'seoFaqTitle'),
    description: tServer(locale, 'seoFaqDesc'),
    path: `/${locale}/faq`,
    canonicalPath: `/${canonicalLocale}/faq`,
    alternateLocales: DISTINCT_LANGUAGE_LOCALES,
    locale,
  });
}

export default async function FaqPage({ params }) {
  const { locale } = await params;
  const market = getMarket(locale);
  const canonicalLocale = DISTINCT_LANGUAGE_LOCALES.includes(locale) ? locale : 'en-ca';
  const path = `/${locale}/faq`;
  const canonicalUrl = `${SITE_ORIGIN}/${canonicalLocale}/faq`;
  const title = tServer(locale, 'faqTitle');
  const description = tServer(locale, 'seoFaqDesc');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: title, url: path },
    ],
    canonicalUrl
  );
  const faqLd = buildFaqJsonLd(FAQ_ITEMS, market.lang, {
    path,
    locale,
    name: title,
    description,
    breadcrumbId: crumbs['@id'],
  });

  return (
    <>
      <JsonLdScript data={{ '@context': 'https://schema.org', '@graph': [faqLd, crumbs] }} />
      <InfoView locale={locale} page="faq" />
    </>
  );
}
