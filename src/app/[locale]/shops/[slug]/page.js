import { getMarket, getNativeLocalesForCountries } from '../../../../config/markets.js';
import {
  SITE_NAME,
  SITE_ORIGIN,
  tServer,
  locTextServer,
  toAbsoluteUrl,
  buildNextMetadata,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../../../../utils/seo.js';
import { getServerShopDetail, getServerProductsData } from '../../../../utils/serverData.js';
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

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const market = getMarket(locale);
  const shop = getServerShopDetail(slug);
  const catalog = getServerProductsData({ locale, shop: slug, limit: '18' });
  const shopName = shop?.name || slug;
  const locStr = shop?.city && shop?.province ? ` (${shop.city}, ${shop.province})` : '';
  const nativeLocales = shop ? getNativeLocalesForCountries([shop.country || 'CA']) : null;
  const canonicalLocale =
    nativeLocales && !nativeLocales.includes(locale) ? nativeLocales[0] : locale;

  return buildNextMetadata({
    title: `${shopName} — ${tServer(locale, 'seoCatalogSuffix')} | ${SITE_NAME}`,
    description: tServer(locale, 'seoCatalogDesc', {
      title: shopName,
      loc: locStr,
      count: catalog?.total || 0,
      curr: market.currency,
    }),
    path: `/${locale}/shops/${slug}`,
    canonicalPath: `/${canonicalLocale}/shops/${slug}`,
    alternateLocales: nativeLocales,
    locale,
    image: catalog?.items?.[0]?.image ? toAbsoluteUrl(catalog.items[0].image) : undefined,
    imageAlt: shopName,
  });
}

export default async function ShopDetailPage({ params, searchParams }) {
  const { locale, slug } = await params;
  const sp = normalizeQuery(await searchParams);
  const market = getMarket(locale);
  const shop = getServerShopDetail(slug);
  const catalog = getServerProductsData({
    ...sp,
    locale,
    shop: slug,
    limit: sp.limit || '18',
  });

  const shopName = shop?.name || slug;
  const locStr = shop?.city && shop?.province ? ` (${shop.city}, ${shop.province})` : '';
  const path = `/${locale}/shops/${slug}`;
  const canonicalUrl = `${SITE_ORIGIN}${path}`;
  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Best Clothing Deals', url: `/${locale}` },
      { name: tServer(locale, 'navShops'), url: `/${locale}/shops` },
      { name: shopName, url: path },
    ],
    canonicalUrl
  );
  const listed = (catalog?.items || []).slice(0, 16).map((p) => ({
    name: locTextServer(p.name, market.lang),
    url: `/${locale}/product/${p.slug}`,
  }));
  const itemList = listed.length
    ? buildItemListJsonLd({ id: `${canonicalUrl}#itemlist`, name: shopName, items: listed })
    : null;

  const graph = [
    buildCollectionJsonLd({
      name: shopName,
      description: tServer(locale, 'seoCatalogDesc', {
        title: shopName,
        loc: locStr,
        count: catalog?.total || 0,
        curr: market.currency,
      }),
      path,
      locale,
      breadcrumbId: crumbs['@id'],
      mainEntityId: itemList ? itemList['@id'] : null,
      about: shop ? [shop.name, `${shop.city} clothing store`, `${shop.name} fashion deals`] : null,
    }),
  ];
  if (itemList) graph.push(itemList);
  graph.push(crumbs);

  return (
    <>
      <JsonLdScript data={{ '@context': 'https://schema.org', '@graph': graph }} />
      <CatalogView mode="shop" slug={slug} initialCatalog={catalog} initialShop={shop} />
    </>
  );
}
