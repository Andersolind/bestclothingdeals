<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.t('navCompare') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-section-head">
        <div class="vd-stack" style="gap:6px">
          <span class="vd-eyebrow">{{ app.t('compareEyebrow') }}</span>
          <h1 class="vd-display-l">{{ app.t('compareTitle') }}</h1>
          <p class="vd-lead">{{ app.t('compareSub') }}</p>
        </div>
        <div class="vd-row bb-compare-controls">
          <select
            v-if="availableToAdd.length && items.length < 4"
            class="vd-select"
            :aria-label="app.t('addGearCompareAria')"
            @change="onQuickAdd"
          >
            <option value="">+ {{ app.t('addGearComparePlaceholder') }}</option>
            <option v-for="p in availableToAdd" :key="p.slug" :value="p.slug">
              {{ p.brandName }} — {{ app.locText(p.name) }} ({{ formatCAD(p.bestPrice, app.locale) }})
            </option>
          </select>
          <button v-if="items.length" type="button" class="vd-btn vd-btn--secondary" @click="app.clearCompare(); items = []">
            {{ app.t('dockClear') }}
          </button>
        </div>
      </div>

      <div v-if="items.length" class="bb-matrix-wrap">
        <table class="bb-matrix">
          <thead>
            <tr>
              <th scope="col" class="bb-matrix__label">{{ app.t('gearColHeader') }}</th>
              <th v-for="item in items" :key="item.slug" scope="col" style="min-width:220px">
                <div class="vd-stack" style="gap:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <span class="vd-card__brand">{{ item.brandName }}</span>
                    <button
                      type="button"
                      class="vd-btn vd-btn--ghost vd-btn--sm"
                      :aria-label="`${app.t('removeLabel')} ${app.locText(item.name)}`"
                      @click="removeItem(item.slug)"
                    >
                      ✕
                    </button>
                  </div>
                  <RouterLink
                    :to="`/${app.locale}/product/${item.slug}`"
                    class="vd-card__media"
                    :aria-label="app.locText(item.name)"
                    style="aspect-ratio:16/11"
                  >
                    <AsyncPhoto :src="item.image" :alt="app.locText(item.name)" />
                  </RouterLink>
                  <RouterLink :to="`/${app.locale}/product/${item.slug}`" class="bb-matrix__prod-link">
                    {{ app.locText(item.name) }}
                  </RouterLink>
                </div>
              </th>
            </tr>
          </thead>

          <tbody>
            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowPrice') }}</th>
              <td v-for="item in items" :key="`p-${item.slug}`">
                <div class="vd-price">
                  <span class="vd-price__now" :class="{ 'bb-matrix__win': item.bestPrice === lowestPrice }">
                    {{ formatCAD(item.bestPrice, app.locale) }}
                  </span>
                  <span class="vd-price__was">{{ formatCAD(item.regularPrice, app.locale) }}</span>
                </div>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowSavings') }}</th>
              <td v-for="item in items" :key="`d-${item.slug}`">
                <span class="vd-badge vd-badge--deal">−{{ item.discountPct }}%</span>
                <span class="vd-mono" :class="{ 'bb-matrix__win': item.discountPct === highestDiscount }" style="margin-left:8px">
                  −{{ formatCAD(item.regularPrice - item.bestPrice, app.locale) }}
                </span>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowScore') }}</th>
              <td v-for="item in items" :key="`s-${item.slug}`">
                <span class="bb-score" :style="item.dealScore === highestScore ? 'border-color:var(--brand);box-shadow:var(--shadow-glow)' : ''">
                  {{ app.t('dealScoreLabel') }} {{ item.dealScore }} / 100
                </span>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowVerdict') }}</th>
              <td v-for="item in items" :key="`v-${item.slug}`">
                <span class="vd-badge" :class="item.barometer?.verdict === 'record' ? 'vd-badge--top' : 'vd-badge--cyan'">
                  {{ item.barometer?.verdict === 'record' ? app.t('verdictRecord') : app.t('verdictGood') }}
                </span>
                <div class="vd-card__meta" style="margin-top:6px">
                  {{ app.t('barometerLowLabel') }}: {{ formatCAD(item.allTimeLow, app.locale) }}
                </div>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowShops') }}</th>
              <td v-for="item in items" :key="`sh-${item.slug}`">
                <strong>{{ item.bestShopName }}</strong>
                <div class="vd-card__meta" style="margin-top:4px">
                  {{ app.t('shopsCount', { n: item.shopCount }) }} ·
                  <span :class="['vd-stock', item.inStock ? 'vd-stock--in' : 'vd-stock--out']">
                    {{ item.inStock ? app.t('inStock') : app.t('outOfStock') }}
                  </span>
                </div>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">{{ app.t('compareRowSpecs') }}</th>
              <td v-for="item in items" :key="`sp-${item.slug}`">
                <div v-for="(val, k) in (item.specs?.[app.lang] || item.specs?.en || {})" :key="k" style="font-size:13px;margin-bottom:5px">
                  <span class="vd-muted">{{ k }}:</span> <strong>{{ val }}</strong>
                </div>
              </td>
            </tr>

            <tr>
              <th scope="row" class="bb-matrix__label">ACTION</th>
              <td v-for="item in items" :key="`a-${item.slug}`">
                <div class="vd-stack" style="gap:8px">
                  <RouterLink :to="`/${app.locale}/product/${item.slug}`" class="vd-btn vd-btn--primary vd-btn--sm">
                    {{ app.t('seeTheDeal') }} →
                  </RouterLink>
                  <a
                    v-if="getBestVendorUrl(item)"
                    :href="getBestVendorUrl(item)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="vd-btn vd-btn--secondary vd-btn--sm"
                    :class="{ 'is-validating': getBestOfferState(item)?.status === 'checking' }"
                    :aria-busy="getBestOfferState(item)?.status === 'checking'"
                    @click="onBestVendorClick($event, item)"
                  >
                    <template v-if="getBestOfferState(item)?.status === 'checking'">
                      {{ app.t('validatingLink') }}
                    </template>
                    <template v-else>
                      {{ app.t('goToShop') }} ({{ item.bestShopName }}) ↗
                    </template>
                  </a>
                  <button type="button" class="vd-btn vd-btn--secondary vd-btn--sm" @click="app.addToBuild(item.slug)">
                    ⚡ {{ app.t('addToBuild') }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else-if="hasLoaded" class="vd-empty">
        <p>{{ app.t('compareEmpty') }}</p>
        <div class="vd-row">
          <button type="button" class="vd-btn vd-btn--primary" @click="loadDemoPair">
            {{ app.t('loadSampleCompareBtn') }}
          </button>
          <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--secondary">
            {{ app.t('allDeals') }}
          </RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import { isExternalUrl, useVendorLinkValidator } from '../utils/vendorLink.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildWebApplicationJsonLd,
  buildItemListJsonLd,
} from '../utils/seo.js';
import AsyncPhoto from '../components/AsyncPhoto.vue';

const app = useAppStore();
const items = ref([]);
const hasLoaded = ref(false);
const { getLinkState, getResolvedOfferUrl, handleVendorClick } = useVendorLinkValidator(app);

watch(
  () => [app.locale, items.value],
  () => {
    const path = `/${app.locale}/compare`;
    const canonicalUrl = `${SITE_ORIGIN}${path}`;
    const title = app.t('seoCompareTitle');
    const description = app.t('seoCompareDesc');
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${app.locale}` },
        { name: app.t('navCompare'), url: path },
      ],
      canonicalUrl
    );
    const webApp = buildWebApplicationJsonLd({
      name: app.t('compareTitle'),
      description,
      path,
      locale: app.locale,
    });
    const comparedList = items.value.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#compared`,
          name: app.t('compareTitle'),
          items: items.value.map((p) => ({
            name: `${p.brandName ? `${p.brandName} ` : ''}${app.locText(p.name)}`,
            url: `/${app.locale}/product/${p.slug}`,
          })),
        })
      : null;
    const webPage = buildWebPageJsonLd({
      name: title,
      description,
      path,
      locale: app.locale,
      breadcrumbId: crumbs['@id'],
      mainEntityId: comparedList ? comparedList['@id'] : webApp['@id'],
    });
    const graph = [webPage, webApp];
    if (comparedList) graph.push(comparedList);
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

const availableToAdd = computed(() =>
  app.catalogIndex.filter((p) => !app.compareSlugs.includes(p.slug))
);

const lowestPrice = computed(() =>
  items.value.length ? Math.min(...items.value.map((i) => i.bestPrice)) : 0
);
const highestDiscount = computed(() =>
  items.value.length ? Math.max(...items.value.map((i) => i.discountPct)) : 0
);
const highestScore = computed(() =>
  items.value.length ? Math.max(...items.value.map((i) => i.dealScore || 0)) : 0
);

async function loadComparison() {
  if (!app.compareSlugs.length) {
    items.value = [];
    return;
  }
  try {
    const res = await api.compareProducts(app.compareSlugs);
    items.value = res.items || [];
  } catch (_e) {}
}

function getBestVendorUrl(item) {
  const offer = item?.offers?.[0];
  if (!offer) return '';
  const url = getResolvedOfferUrl(item.slug, offer);
  return isExternalUrl(url) ? url : '';
}

function getBestOfferState(item) {
  const offer = item?.offers?.[0];
  if (!offer || !item?.slug) return null;
  return getLinkState(item.slug, offer.shopSlug);
}

function onBestVendorClick(event, item) {
  const offer = item?.offers?.[0];
  if (!offer || !item?.slug) return;
  return handleVendorClick(event, item.slug, offer);
}

function removeItem(slug) {
  app.toggleCompare(slug);
  loadComparison();
}

function onQuickAdd(e) {
  const slug = e.target.value;
  if (!slug) return;
  app.toggleCompare(slug);
  e.target.value = '';
  loadComparison();
}

function loadDemoPair() {
  app.clearCompare();
  (app.catalogIndex || [])
    .slice(0, 3)
    .map((p) => p.slug)
    .forEach((s) => app.toggleCompare(s));
  loadComparison();
}

watch(() => app.compareSlugs.join(','), loadComparison);
onMounted(() => {
  app.runPageLoad(async () => {
    try {
      await Promise.all([app.ensureBootstrap(), loadComparison()]);
    } finally {
      hasLoaded.value = true;
    }
  });
});
</script>
