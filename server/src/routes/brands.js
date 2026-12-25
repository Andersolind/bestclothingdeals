import { store } from '../db/store.js';

export function listBrands() {
  const followed = new Set(store.state.followedBrands || []);
  const brands = store.brands
    .map((b) => {
      const items = store.products.filter((p) => p.brandSlug === b.slug);
      const maxDiscount = items.reduce((m, p) => Math.max(m, p.discountPct), 0);
      return {
        ...b,
        dealCount: items.length,
        maxDiscount,
        following: followed.has(b.slug),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return { status: 200, data: { brands, followedBrands: [...followed] } };
}

export function getBrandDetail(slug) {
  const brand = store.brandMap.get(slug);
  if (!brand) {
    return { status: 404, data: { error: 'Brand not found' } };
  }
  const items = store.products.filter((p) => p.brandSlug === brand.slug);
  const maxDiscount = items.reduce((m, p) => Math.max(m, p.discountPct), 0);
  const avgDiscount = items.length
    ? Math.round(items.reduce((sum, p) => sum + p.discountPct, 0) / items.length)
    : 0;
  const following = (store.state.followedBrands || []).includes(brand.slug);

  return {
    status: 200,
    data: {
      ...brand,
      dealCount: items.length,
      maxDiscount,
      avgDiscount,
      following,
      followersCount: 140 + brand.slug.length * 19,
    },
  };
}

export function toggleFollowBrand(slug) {
  const brand = store.brandMap.get(slug);
  if (!brand) {
    return { status: 404, data: { error: 'Brand not found' } };
  }
  const result = store.toggleFollowBrand(brand.slug);
  return { status: 200, data: result };
}
