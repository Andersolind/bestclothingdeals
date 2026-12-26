import { getMarket } from '../../../../config/markets.js';
import { getCategorySeoTopic } from '../../../../config/seoTopicCopy.js';
import {
  SITE_NAME,
  SITE_ORIGIN,
  tServer,
  locTextServer,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
  toAbsoluteUrl,
} from '../../../../utils/seo.js';
import { getServerProductsData, getServerShellBootstrap } from '../../../../utils/serverData.js';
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

function findCategory(categories, slug) {
  for (const cat of categories || []) {
    if (cat.slug === slug) return { category: cat, parent: null };
    for (const sub of cat.subcategories || []) {
      if (sub.slug === slug) return { category: sub, parent: cat };
    }
  }
  return { category: null, parent: null };
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const market = getMarket(locale);
  const { categories } = getServerShellBootstrap(locale);
  const { category } = findCategory(categories, slug);
  const catalog = getServerProductsData({ locale, category: slug, limit: '18' });
  const catName = category ? locTextServer(category.name, market.lang) : slug;
  const topic = getCategorySeoTopic(slug, market.lang);

  return buildNextMetadata({
    title: `${catName} — ${tServer(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`,
    description:
      topic?.summary ||
      tServer(locale, 'seoCatalogDesc', {
        title: catName,
        loc: '',
        count: catalog?.total || 0,
        curr: market.currency,
      }),
    path: `/${locale}/category/${slug}`,
    locale,
    image: catalog?.items?.[0]?.image ? toAbsoluteUrl(catalog.items[0].image) : undefined,
    imageAlt: catName,
  });
}

export default async function CategoryPage({ params, searchParams }) {
  const { locale, slug } = await params;
  const sp = normalizeQuery(await searchParams);
  const market = getMarket(locale);
  const { categories } = getServerShellBootstrap(locale);
  const { category, parent } = findCategory(categories, slug);
  const catalog = getServerProductsData({
    ...sp,
    locale,
    category: slug,
    limit: sp.limit || '18',
  });

  const catName = category ? locTextServer(category.name, market.lang) : slug;
  const topic = getCategorySeoTopic(slug, market.lang);
  const path = `/${locale}/category/${slug}`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;

  const crumbTrail = [{ name: 'Best Clothing Deals', url: `/${locale}` }];
  if (parent) {
    crumbTrail.push({
      name: locTextServer(parent.name, market.lang),
      url: `/${locale}/category/${parent.slug}`,
    });
  }
  crumbTrail.push({ name: catName, url: path });
  const crumbs = buildBreadcrumbJsonLd(crumbTrail, canonicalUrl);

  const listed = (catalog?.items || []).slice(0, 16).map((p) => ({
    name: locTextServer(p.name, market.lang),
    url: `/${locale}/product/${p.slug}`,
  }));
  const itemList = listed.length
    ? buildItemListJsonLd({ id: `${canonicalUrl}#itemlist`, name: catName, items: listed })
    : null;

  const graph = [
    buildCollectionJsonLd({
      name: catName,
      description:
        topic?.summary ||
        tServer(locale, 'seoCatalogDesc', {
          title: catName,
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
      <CatalogView mode="category" slug={slug} initialCatalog={catalog} />
    </>
  );
}
