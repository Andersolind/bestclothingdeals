<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item">{{ app.t('navBrands') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-stack" style="gap:8px">
        <h1 class="vd-display-l">{{ app.t('brandsTitle') }}</h1>
        <p class="vd-lead">{{ app.t('brandsSub') }}</p>
      </div>

      <!-- A-Z Jump Bar -->
      <div class="vd-row" style="gap:8px">
        <button
          type="button"
          class="vd-chip"
          :aria-pressed="activeLetter === 'ALL'"
          @click="activeLetter = 'ALL'"
        >
          {{ app.t('allShort') }} ({{ brands.length }})
        </button>
        <button
          v-for="letter in letters"
          :key="letter"
          type="button"
          class="vd-chip"
          style="min-width:40px;justify-content:center;padding:0 10px"
          :aria-pressed="activeLetter === letter"
          @click="activeLetter = letter"
        >
          {{ letter }}
        </button>
      </div>

      <!-- Brand Cards Grid -->
      <div class="vd-grid-4">
        <div
          v-for="brand in visibleBrands"
          :key="brand.slug"
          class="vd-card"
          style="padding:20px;gap:12px"
        >
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <RouterLink
              :to="`/${app.locale}/brands/${brand.slug}`"
              class="bb-brand-card__title"
            >
              {{ brand.name }}
            </RouterLink>
            <span v-if="brand.maxDiscount > 0" class="vd-badge vd-badge--deal">
              <span>−{{ brand.maxDiscount }}%</span>
            </span>
          </div>

          <span class="vd-card__meta">
            {{ brand.country }} · <strong>{{ app.t('dealsUnit', { n: brand.dealCount }) }}</strong>
          </span>

          <div class="vd-row" style="margin-top:auto;justify-content:space-between">
            <RouterLink :to="`/${app.locale}/brands/${brand.slug}`" class="vd-link">
              {{ app.t('seeDealsArrow') }}
            </RouterLink>
            <button
              type="button"
              class="vd-btn vd-btn--sm"
              :class="brand.following ? 'vd-btn--primary' : 'vd-btn--secondary'"
              @click="toggleFollow(brand)"
            >
              {{ brand.following ? '✓' : '+' }} {{ brand.following ? app.t('followingShort') : app.t('followShort') }}
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../utils/seo.js';

const app = useAppStore();
const brands = ref([]);
const activeLetter = ref('ALL');

const letters = computed(() =>
  [...new Set(brands.value.map((b) => b.name[0].toUpperCase()))].sort()
);

const visibleBrands = computed(() => {
  if (activeLetter.value === 'ALL') return brands.value;
  return brands.value.filter((b) => b.name[0].toUpperCase() === activeLetter.value);
});

watch(
  () => [app.locale, brands.value],
  () => {
    const title = app.t('seoBrandsTitle');
    const description = app.t('seoBrandsCountDesc', {
      count: brands.value.length || 24,
      curr: app.currency,
    });
    const path = `/${app.locale}/brands`;
    const canonicalUrl = `${SITE_ORIGIN}${path}`;
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${app.locale}` },
        { name: app.t('navBrands'), url: path },
      ],
      canonicalUrl
    );
    const brandItems = (brands.value || []).slice(0, 24).map((b) => ({
      name: b.name,
      url: `/${app.locale}/brands/${b.slug}`,
    }));
    const itemList = brandItems.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: app.t('brandsTitle'),
          items: brandItems,
        })
      : null;

    const graph = [
      buildCollectionJsonLd({
        name: app.t('brandsTitle'),
        description,
        path,
        locale: app.locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList ? itemList['@id'] : null,
      }),
    ];
    if (itemList) graph.push(itemList);
    graph.push(crumbs);

    applySeo({
      title,
      description,
      path,
      locale: app.locale,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': graph,
      },
    });
  },
  { immediate: true, flush: 'post' }
);

onMounted(() => {
  app.runPageLoad(async () => {
    try {
      const res = await api.getBrands();
      brands.value = res.brands || [];
    } catch (_e) {}
  });
});

async function toggleFollow(brand) {
  const res = await api.toggleFollowBrand(brand.slug);
  brand.following = res.following;
  app.followedBrands = res.followedBrands;
  app.showToast(res.following ? app.t('followingBrand', { brand: brand.name }) : brand.name);
}
</script>
