<template>
  <div v-if="product">
    <!-- Breadcrumbs -->
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span v-if="product.category" class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}/category/${product.category.slug}`">
          {{ app.locText(product.category.name) }}
        </RouterLink>
      </span>
      <span v-if="product.subcategory" class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}/category/${product.subcategory.slug}`">
          {{ app.locText(product.subcategory.name) }}
        </RouterLink>
      </span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.locText(product.name) }}</span>
    </nav>

    <!-- 2-Column Product Hero -->
    <section class="vd-product">
      <!-- Left: Photo + Specs -->
      <div class="vd-product__left">
        <div class="vd-product__media">
          <div class="bb-color-stage">
            <AsyncPhoto
              :src="product.image"
              :alt="app.locText(product.name)"
              :img-style="colorway.imgStyle"
              loading="eager"
            />
            <span
              v-if="colorway.screenStyle"
              class="bb-color-stage__screen"
              :style="colorway.screenStyle"
              aria-hidden="true"
            />
            <span
              v-if="colorway.tintStyle"
              class="bb-color-stage__tint"
              :style="colorway.tintStyle"
              aria-hidden="true"
            />
          </div>
          <div class="vd-card__badges">
            <span v-if="product.discountPct > 0" class="vd-badge vd-badge--deal vd-badge--lg">
              −{{ product.discountPct }}%
            </span>
            <span v-if="product.barometer?.verdict === 'record'" class="vd-badge vd-badge--top">
              {{ app.t('verdictRecord') }}
            </span>
            <span v-if="product.dealScore" class="bb-score" :title="app.t('dealScoreTooltip')">
              {{ app.t('dealScoreLabel') }} {{ product.dealScore }}
            </span>
          </div>
          <span v-if="colorway.activeColor" class="bb-color-pill">
            <span
              class="bb-color-pill__swatch"
              :style="{ background: colorway.activeColor.swatch }"
              aria-hidden="true"
            />
            <span>{{ colorway.activeColor.name }}</span>
          </span>
        </div>

        <!-- Specifications Card -->
        <div class="vd-panel">
          <dl class="vd-specs">
            <div class="vd-spec">
              <dt>{{ app.t('specsTitle') }}</dt>
              <dd class="vd-eyebrow">{{ product.brandName }}</dd>
            </div>
            <div v-for="(val, key) in currentSpecs" :key="key" class="vd-spec">
              <dt>{{ key }}</dt>
              <dd>{{ val }}</dd>
            </div>
            <div class="vd-spec">
              <dt>{{ app.t('skuLabel') }}</dt>
              <dd class="vd-mono">{{ product.sku }}</dd>
            </div>
            <div v-if="product.upc" class="vd-spec">
              <dt>{{ app.t('upcLabel') }}</dt>
              <dd class="vd-mono">{{ product.upc }}</dd>
            </div>
          </dl>
        </div>
      </div>

      <!-- Right: Heading + Buy Box + Barometer + Shop Comparison -->
      <div class="vd-product__right">
        <div class="vd-stack" style="gap:8px">
          <RouterLink class="vd-product__brand" :to="`/${app.locale}/brands/${product.brandSlug}`">
            {{ product.brandName }}
          </RouterLink>
          <h1 class="vd-product__name">{{ app.locText(product.name) }}</h1>
          <p class="vd-muted" style="font-size:16px;line-height:24px">{{ app.locText(product.summary) }}</p>
        </div>

        <!-- Buy Box -->
        <div class="vd-buy">
          <div v-if="product.colors?.length || product.sizes?.length" class="vd-stack" style="gap:16px">
            <div v-if="product.colors?.length" class="vd-stack" style="gap:8px">
              <span class="vd-eyebrow">
                {{ app.t('colorLabel') }}:
                <strong style="color:var(--ink);text-transform:none;letter-spacing:0;font-family:var(--font-sans)">
                  {{ product.colors[selectedColor]?.name }}
                </strong>
              </span>
              <div class="vd-row" style="gap:8px">
                <button
                  v-for="(c, idx) in product.colors"
                  :key="c.name"
                  type="button"
                  class="vd-chip"
                  :class="{ 'vd-chip--oos': !c.inStock }"
                  :aria-pressed="selectedColor === idx"
                  @click="selectedColor = idx"
                >
                  <span
                    aria-hidden="true"
                    :style="{
                      width: '13px',
                      height: '13px',
                      borderRadius: '50%',
                      background: c.swatch,
                      border: '1px solid rgba(255,255,255,0.35)',
                      display: 'inline-block',
                    }"
                  />
                  <span>{{ c.name }}</span>
                  <span v-if="!c.inStock" class="vd-chip__oos">({{ app.t('outOfStock') }})</span>
                </button>
              </div>
            </div>

            <div v-if="product.sizes?.length" class="vd-stack" style="gap:8px">
              <span class="vd-eyebrow">{{ app.t('sizeLabel') }}</span>
              <div class="vd-row" style="gap:8px">
                <button
                  v-for="(s, idx) in product.sizes"
                  :key="s.label"
                  type="button"
                  class="vd-chip"
                  :aria-pressed="selectedSize === idx"
                  :disabled="!s.inStock"
                  @click="selectedSize = idx"
                >
                  <span>{{ s.label }}</span>
                  <span v-if="s.inStock" class="vd-chip__hint">{{ formatCAD(s.price, app.locale) }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="vd-buy__deal">
            <div class="vd-stack" style="gap:8px">
              <span
                v-if="product.barometer?.verdict === 'record' || product.discountPct > 0"
                class="vd-insight"
                :class="{ 'vd-insight--hot': product.barometer?.verdict === 'record' }"
              >
                {{
                  product.barometer?.verdict === 'record'
                    ? app.t('recordLowInsight')
                    : app.t('goodDealInsight', {
                        amt: formatInt(product.barometer?.savingsDollars || 0, app.locale),
                        pct: product.discountPct,
                      })
                }}
              </span>

              <div class="vd-buy__top">
                <span class="vd-buy__price">{{ formatCAD(activePrice, app.locale) }}</span>
                <div v-if="product.discountPct > 0 && product.regularPrice > activePrice" class="vd-stack" style="gap:2px">
                  <span class="vd-price__was">{{ formatCAD(product.regularPrice, app.locale) }}</span>
                  <span class="vd-price__off">−{{ product.discountPct }}%</span>
                </div>
              </div>

              <span class="vd-card__meta">
                {{ app.t('bestPriceAt', { shop: bestOffer?.shopName }) }} ·
                <span :class="['vd-stock', bestOffer?.inStock ? 'vd-stock--in' : 'vd-stock--out']">
                  {{ bestOffer?.inStock ? app.t('inStock') : app.t('outOfStock') }}
                </span>
              </span>

              <div class="vd-watchers">
                <span class="vd-eyes" aria-hidden="true"><i></i><i></i><i></i></span>
                <span>{{ app.t('watchersText', { n: product.watchersCount }) }}</span>
              </div>
            </div>

            <div class="vd-buy__actions">
              <a
                v-if="isExternalUrl(getOfferUrl(bestOffer))"
                :href="getOfferUrl(bestOffer)"
                target="_blank"
                rel="noopener noreferrer"
                class="vd-btn vd-btn--primary"
                :class="{ 'is-validating': getOfferState(bestOffer)?.status === 'checking' }"
                :aria-busy="getOfferState(bestOffer)?.status === 'checking'"
                style="min-height:50px"
                @click="onOfferClick($event, bestOffer)"
              >
                <template v-if="getOfferState(bestOffer)?.status === 'checking'">
                  {{ app.t('validatingLink') }}
                </template>
                <template v-else>
                  {{ app.t('viewAtShop', { shop: bestOffer?.shopName }) }} ↗
                </template>
              </a>
              <RouterLink
                v-else
                :to="`/${app.locale}/shops/${bestOffer?.shopSlug || 'best-clothing-deals'}`"
                class="vd-btn vd-btn--primary"
                style="min-height:50px"
              >
                {{ app.t('viewAtShop', { shop: bestOffer?.shopName }) }} →
              </RouterLink>
              <span
                v-if="getOfferState(bestOffer)?.status === 'failed'"
                class="vd-link-status vd-link-status--err"
              >
                ✕ {{ getOfferState(bestOffer).reason || app.t('linkFailedBadge') }}
              </span>
              <span
                v-else-if="getOfferState(bestOffer)?.status === 'verified'"
                class="vd-link-status vd-link-status--ok"
              >
                ✓ {{ app.t('linkVerifiedBadge') }}
              </span>
              <span
                v-else-if="getOfferState(bestOffer)?.status === 'fallback'"
                class="vd-link-status vd-link-status--warn"
              >
                ↺ {{ app.t('linkFallbackBadge') }}
              </span>

              <button
                type="button"
                class="vd-btn"
                :class="product.existingAlerts?.length ? 'vd-btn--watching' : 'vd-btn--watch'"
                @click="alertModalOpen = true"
              >
                🔔 {{ product.existingAlerts?.length ? app.t('alertActive') : app.t('setPriceAlert') }}
              </button>

              <!-- Enhanced Quick Actions Row: Save, Compare, Add to Build -->
              <div class="vd-row" style="gap:8px">
                <button
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  style="flex:1"
                  @click="app.toggleSaved(product.slug)"
                >
                  {{ isSaved ? '♥ ' + app.t('savedBtn') : '♡ ' + app.t('navWardrobe') }}
                </button>
                <button
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  style="flex:1"
                  @click="app.toggleCompare(product.slug)"
                >
                  {{ isComparing ? '✓ ' + app.t('comparingBtn') : '+ ' + app.t('compareBtn') }}
                </button>
                <button
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  style="flex:1"
                  @click="app.addToBuild(product.slug)"
                >
                  ⚡ {{ app.t('addToBuild') }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Price Barometer -->
        <PriceBarometer
          v-if="product.barometer"
          :barometer="product.barometer"
          :discount-pct="product.discountPct"
        />

        <!-- Multi-Shop Comparison Table + Provincial Landed-Cost Tax Estimator -->
        <section class="vd-stack" style="gap:12px">
          <div class="vd-section-head">
            <h2 class="vd-heading">{{ app.t('compareShopsTitle') }}</h2>
          </div>

          <!-- Canadian Provincial Tax & Shipping Landed-Cost Bar -->
          <div class="bb-taxbar">
            <div class="vd-row" style="gap:10px">
              <span class="vd-eyebrow">{{ app.t('taxEstimatorLabel') }}</span>
              <select
                :value="app.province"
                class="vd-select"
                style="height:36px;font-size:13px"
                :aria-label="app.t('provinceLabel')"
                @change="app.setProvince($event.target.value)"
              >
                <option v-for="(info, code) in app.regionOptions" :key="code" :value="code">
                  {{ info.label }}
                </option>
              </select>
            </div>

            <div class="vd-toggle" role="group" :aria-label="app.t('taxEstimatorLabel')">
              <button type="button" :aria-pressed="!showLanded" @click="showLanded = false">
                {{ app.t('taxShowBase') }}
              </button>
              <button type="button" :aria-pressed="showLanded" @click="showLanded = true">
                {{ app.t('taxShowLanded') }}
              </button>
            </div>
          </div>

          <div class="vd-offers" role="table" :aria-label="app.t('compareShopsTitle')">
            <div class="vd-offer vd-offer--head" role="row">
              <span role="columnheader">{{ app.t('colShop') }}</span>
              <span role="columnheader">{{ app.t('colShipping') }}</span>
              <span role="columnheader">{{ app.t('colStock') }}</span>
              <span role="columnheader">{{ showLanded ? app.t('taxShowLanded') : app.t('colPrice') }}</span>
              <span role="columnheader"><span class="vd-sr">{{ app.t('goToShop') }}</span></span>
            </div>

            <div
              v-for="(offer, idx) in product.offers"
              :key="offer.shopSlug"
              class="vd-offer"
              role="row"
              :class="{ 'vd-offer--best': idx === 0 && offer.inStock, 'vd-offer--muted': !offer.inStock }"
            >
              <div class="vd-offer__shop" role="cell">
                <div class="vd-offer__name">
                  <RouterLink :to="`/${app.locale}/shops/${offer.shopSlug}`" style="text-decoration:none;display:inline-flex;align-items:center;min-height:24px">
                    {{ offer.shopName }}
                  </RouterLink>
                  <span v-if="offer.partner" class="vd-verified-pill vd-verified-pill--partner">
                    ★ {{ app.t('partnerBadge') }}
                  </span>
                  <span v-else-if="offer.verified" class="vd-verified-pill">
                    ✓ {{ app.t('verifiedBadge') }}
                  </span>
                </div>
                <span class="vd-offer__checked">
                  {{ offer.city }}, {{ offer.province }}<template v-if="offer.country && offer.country !== app.country"> ({{ offer.country }})</template> · {{ app.t('checkedAgo', { time: offer.checkedAgo }) }}
                </span>
              </div>

              <span class="vd-card__meta vd-offer__ship" role="cell">
                {{ app.locText(offer.shippingNote) }}
                <template v-if="showLanded">
                  <br />
                  <strong style="color:var(--brand);font-family:var(--font-mono);font-size:11.5px">
                    {{ offer.price >= (offer.freeShippingMin ?? 125) ? app.t('taxFreeShip') : app.t('taxEstShip') }}
                  </strong>
                </template>
              </span>

              <span :class="['vd-stock', 'vd-offer__stock', offer.inStock ? 'vd-stock--in' : 'vd-stock--out']" role="cell">
                {{ offer.inStock ? app.t('inStock') : app.t('outOfStock') }}
              </span>

              <div class="vd-price vd-offer__price" role="cell">
                <span class="vd-price__now">
                  {{ formatCAD(showLanded ? landedCost(offer) : offer.price, app.locale) }}
                </span>
                <span
                  v-if="offer.currency && offer.currency !== app.currency && offer.nativePrice"
                  class="vd-card__meta"
                  style="font-family:var(--font-mono);font-size:11px"
                >
                  {{ formatNativeCurrency(offer.nativePrice, offer.currency, app.locale) }} {{ offer.currency }}
                </span>
                <span v-else-if="showLanded" class="vd-card__meta" style="font-family:var(--font-mono);font-size:11px">
                  ({{ app.province }} tax incl.)
                </span>
                <span v-else-if="offer.discountPct > 0" class="vd-price__off">−{{ offer.discountPct }}%</span>
              </div>

              <div class="vd-offer__cta" role="cell">
                <a
                  v-if="isExternalUrl(getOfferUrl(offer))"
                  :href="getOfferUrl(offer)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="vd-btn vd-btn--sm"
                  :class="[
                    idx === 0 && offer.inStock ? 'vd-btn--primary' : 'vd-btn--secondary',
                    { 'is-validating': getOfferState(offer)?.status === 'checking' },
                  ]"
                  :aria-busy="getOfferState(offer)?.status === 'checking'"
                  @click="onOfferClick($event, offer)"
                >
                  <template v-if="getOfferState(offer)?.status === 'checking'">
                    {{ app.t('validatingLink') }}
                  </template>
                  <template v-else>
                    {{ app.t('goToShop') }} ↗
                  </template>
                </a>
                <RouterLink
                  v-else
                  :to="`/${app.locale}/shops/${offer.shopSlug}`"
                  class="vd-btn vd-btn--sm"
                  :class="idx === 0 && offer.inStock ? 'vd-btn--primary' : 'vd-btn--secondary'"
                >
                  {{ app.t('goToShop') }} →
                </RouterLink>
                <span
                  v-if="getOfferState(offer)?.status === 'verified'"
                  class="vd-link-status vd-link-status--ok"
                >
                  ✓ {{ app.t('linkVerifiedBadge') }}
                </span>
                <span
                  v-else-if="getOfferState(offer)?.status === 'fallback'"
                  class="vd-link-status vd-link-status--warn"
                >
                  ↺ {{ app.t('linkFallbackBadge') }}
                </span>
                <span
                  v-else-if="getOfferState(offer)?.status === 'failed'"
                  class="vd-link-status vd-link-status--err"
                  :title="getOfferState(offer).reason"
                >
                  ✕ {{ app.t('linkFailedBadge') }}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </section>

    <!-- Full-Width Price History Chart -->
    <section class="vd-section" style="padding-top:0">
      <PriceHistoryChart :series="product.historySeries" />
    </section>

    <!-- Related Deals -->
    <section v-if="product.related?.length" class="vd-section" style="padding-top:0">
      <h2 class="vd-heading">{{ app.t('relatedDeals') }}</h2>
      <div class="vd-grid-4">
        <ProductCard v-for="item in product.related" :key="item.slug" :product="item" />
      </div>
    </section>

    <PriceAlertModal
      v-if="alertModalOpen"
      :product="product"
      :variant-label="activeVariantLabel"
      @close="alertModalOpen = false"
      @created="loadProduct({ silent: true })"
    />
  </div>
  <section v-else-if="notFound" class="vd-section" style="padding-top:32px;max-width:720px">
    <div class="vd-empty">
      <h1 class="vd-heading">{{ app.t('noResults') }}</h1>
      <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--primary">
        {{ app.t('allDeals') }}
      </RouterLink>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAppStore, PROVINCE_TAXES } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD, formatInt, formatNativeCurrency } from '../i18n/messages.js';
import { getColorwayVisual } from '../utils/colorway.js';
import { isExternalUrl, useVendorLinkValidator } from '../utils/vendorLink.js';
import {
  applySeo,
  SITE_ORIGIN,
  NOINDEX_ROBOTS,
  buildBreadcrumbJsonLd,
  buildProductJsonLd,
  buildWebPageJsonLd,
} from '../utils/seo.js';
import { convertFromCad, getNativeLocalesForCountries } from '../config/markets.js';
import PriceBarometer from '../components/PriceBarometer.vue';
import PriceHistoryChart from '../components/PriceHistoryChart.vue';
import PriceAlertModal from '../components/PriceAlertModal.vue';
import ProductCard from '../components/ProductCard.vue';
import AsyncPhoto from '../components/AsyncPhoto.vue';

const route = useRoute();
const app = useAppStore();

const product = ref(null);
const notFound = ref(false);
const selectedColor = ref(0);
const selectedSize = ref(0);
const alertModalOpen = ref(false);
const showLanded = ref(true);

const bestOffer = computed(() => product.value?.offers?.[0] || null);
const currentSpecs = computed(() => {
  if (!product.value?.specs) return {};
  return product.value.specs[app.lang] || product.value.specs.en || {};
});
const activePrice = computed(() => {
  const sizeObj = product.value?.sizes?.[selectedSize.value];
  return sizeObj?.price || product.value?.bestPrice || 0;
});
const activeVariantLabel = computed(() => {
  const parts = [];
  if (product.value?.colors?.[selectedColor.value]) parts.push(product.value.colors[selectedColor.value].name);
  if (product.value?.sizes?.[selectedSize.value]) parts.push(product.value.sizes[selectedSize.value].label);
  return parts.join(' · ');
});
const isSaved = computed(() => product.value && app.savedSlugs.includes(product.value.slug));
const isComparing = computed(() => product.value && app.compareSlugs.includes(product.value.slug));

const colorway = computed(() => getColorwayVisual(product.value, selectedColor.value));

const { getLinkState, getResolvedOfferUrl, handleVendorClick } = useVendorLinkValidator(app);

function getOfferUrl(offer) {
  return getResolvedOfferUrl(product.value?.slug || '', offer);
}

function getOfferState(offer) {
  if (!offer || !product.value?.slug) return null;
  return getLinkState(product.value.slug, offer.shopSlug);
}

function onOfferClick(event, offer) {
  if (!product.value?.slug || !offer) return;
  return handleVendorClick(event, product.value.slug, offer);
}

function landedCost(offer) {
  const ship = offer.price >= (offer.freeShippingMin ?? 125) ? 0 : 15;
  return Math.round((offer.price + ship) * (1 + app.taxRate) * 100) / 100;
}

let productSeq = 0;

async function loadProduct({ silent = false } = {}) {
  const slug = String(route.params.slug || '');
  if (!slug) return;
  const seq = ++productSeq;
  const task = async () => {
    notFound.value = false;
    try {
      const data = await api.getProduct(slug, app.locale);
      if (seq !== productSeq) return;
      product.value = data;
      const qColor = Number(route.query.color);
      const maxColor = (product.value?.colors?.length || 1) - 1;
      selectedColor.value =
        Number.isInteger(qColor) && qColor >= 0 && qColor <= maxColor ? qColor : 0;
      selectedSize.value = 0;
    } catch (_e) {
      if (seq !== productSeq) return;
      product.value = null;
      notFound.value = true;
      applySeo({
        title: `${app.t('allDeals')} | Best Clothing Deals`,
        description: app.t('noResults'),
        path: route.path,
        locale: app.locale,
        robots: NOINDEX_ROBOTS,
      });
    }
  };
  if (silent) {
    await task();
  } else {
    await app.runPageLoad(task);
  }
}

function syncProductSeo() {
  if (!product.value) return;
  const p = product.value;
  const rawName = app.locText(p.name);
  const fullName =
    p.brandName && !rawName.toLowerCase().startsWith(p.brandName.toLowerCase())
      ? `${p.brandName} ${rawName}`
      : rawName;
  const summary = app.locText(p.summary);
  const priceStr = formatCAD(p.bestPrice, app.locale);
  const shopName = bestOffer.value?.shopName || 'Best Clothing Deals';
  const curr = app.currency;
  const title = `${fullName} — ${priceStr} ${curr}${p.discountPct > 0 ? ` (−${p.discountPct}%)` : ''} | Best Clothing Deals`;
  const disc = p.discountPct > 0 ? ` (−${p.discountPct}%)` : '';
  const description = app.t('seoProductDescTpl', {
    name: fullName,
    price: priceStr,
    curr,
    shop: shopName,
    disc,
    summary,
    shops: p.offers?.length || 1,
  });

  const crumbs = [{ name: 'Best Clothing Deals', url: `/${app.locale}` }];
  if (p.category) {
    crumbs.push({
      name: app.locText(p.category.name),
      url: `/${app.locale}/category/${p.category.slug}`,
    });
  }
  if (p.subcategory) {
    crumbs.push({
      name: app.locText(p.subcategory.name),
      url: `/${app.locale}/category/${p.subcategory.slug}`,
    });
  }
  crumbs.push({ name: fullName, url: `/${app.locale}/product/${p.slug}` });

  const productCountries =
    Array.isArray(p.countries) && p.countries.length
      ? p.countries
      : [...new Set((p.offers || []).map((o) => o.country || 'CA'))];
  const nativeLocales = getNativeLocalesForCountries(productCountries);
  const canonicalLocale = nativeLocales.includes(app.locale)
    ? app.locale
    : nativeLocales[0] || 'en-ca';
  const productPath = `/${app.locale}/product/${p.slug}`;
  const canonicalPath = `/${canonicalLocale}/product/${p.slug}`;
  const productUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const crumbsList = buildBreadcrumbJsonLd(crumbs, productUrl);
  const productSchema = buildProductJsonLd(p, canonicalLocale, app.lang);
  const webPageSchema = buildWebPageJsonLd({
    type: 'ItemPage',
    name: title,
    description,
    path: canonicalPath,
    locale: canonicalLocale,
    image: p.image,
    breadcrumbId: crumbsList['@id'],
    mainEntityId: productSchema ? productSchema['@id'] : null,
  });

  const graph = [webPageSchema];
  if (productSchema) graph.push(productSchema);
  graph.push(crumbsList);

  const displayAmount = convertFromCad(p.bestPrice, app.locale).toFixed(2);
  const offerCount = p.offers?.length || 1;
  const stockLabel = p.inStock ? app.t('inStock') : app.t('outOfStock');
  const shopsLabel =
    offerCount === 1
      ? app.t('shopCountOne')
      : app.t('shopsCount', { n: offerCount });

  applySeo({
    title,
    description,
    path: productPath,
    canonicalPath,
    alternateLocales: nativeLocales,
    locale: app.locale,
    ogType: 'product',
    image: p.image,
    imageAlt: fullName,
    ogProduct: {
      amount: displayAmount,
      currency: curr,
      availability: p.inStock ? 'instock' : 'oos',
      brand: p.brandName || 'Best Clothing Deals',
      sku: p.sku || p.slug,
    },
    twitterLabels: [
      {
        label: app.t('currentBestPrice'),
        data: `${priceStr} ${curr}${disc}`,
      },
      {
        label: stockLabel,
        data: `${shopName} · ${shopsLabel}`,
      },
    ],
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graph,
    },
  });
}

watch(() => [route.params.slug, app.locale], () => loadProduct(), { immediate: true });
watch([product, () => app.locale], syncProductSeo, { immediate: true, flush: 'post' });
</script>
