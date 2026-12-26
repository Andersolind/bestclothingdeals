import { tServer, buildNextMetadata } from '../../../utils/seo.js';
import { getServerProductsData } from '../../../utils/serverData.js';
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

export async function generateMetadata({ params, searchParams }) {
  const { locale } = await params;
  const sp = normalizeQuery(await searchParams);
  const q = sp.q ? `“${sp.q}” — ` : '';
  return buildNextMetadata({
    title: `${q}${tServer(locale, 'searchTitle')} | Best Clothing Deals`,
    description: tServer(locale, 'seoDealsDesc'),
    path: `/${locale}/search`,
    locale,
    noindex: true,
  });
}

export default async function SearchPage({ params, searchParams }) {
  const { locale } = await params;
  const sp = normalizeQuery(await searchParams);
  const catalog = getServerProductsData({
    ...sp,
    locale,
    limit: sp.limit || '18',
  });

  return <CatalogView mode="search" initialCatalog={catalog} />;
}
