<template>
  <div class="vd-card">
    <div class="vd-card__mediawrap">
      <div class="vd-card__media">
        <div class="bb-color-stage">
          <AsyncPhoto
            :src="product.image"
            :alt="app.locText(product.name)"
            img-class="vd-photo"
            :img-style="colorway.imgStyle"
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

        <!-- Active Colorway Pill (shown when user selects an alternate swatch) -->
        <span
          v-if="colorway.activeColor && !colorway.isDefault"
          class="bb-color-pill"
        >
          <span
            class="bb-color-pill__swatch"
            :style="{ background: colorway.activeColor.swatch }"
            aria-hidden="true"
          />
          <span>{{ colorway.activeColor.name }}</span>
        </span>

        <!-- Left Badges -->
        <div class="vd-card__badges">
          <span v-if="product.discountPct > 0" class="vd-badge vd-badge--deal">
            −{{ product.discountPct }}%
          </span>
          <span v-if="product.isRecordLow" class="vd-badge vd-badge--top">
            {{ app.t('verdictRecord') }}
          </span>
        </div>

        <!-- Right Quick Action Buttons (Save, Compare, Add to Build) -->
        <div class="vd-card__quick">
          <button
            type="button"
            class="bb-card-act"
            :class="{ 'is-saved': isSaved }"
            :title="isSaved ? app.t('savedBtn') : app.t('saveBtn')"
            :aria-label="`${isSaved ? app.t('savedBtn') : app.t('saveBtn')}: ${app.locText(product.name)}`"
            :aria-pressed="isSaved"
            @click.stop.prevent="app.toggleSaved(product.slug)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" :fill="isSaved ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>

          <button
            type="button"
            class="bb-card-act"
            :class="{ 'is-active': isComparing }"
            :title="isComparing ? app.t('comparingBtn') : app.t('compareBtn')"
            :aria-label="`${isComparing ? app.t('comparingBtn') : app.t('compareBtn')}: ${app.locText(product.name)}`"
            :aria-pressed="isComparing"
            @click.stop.prevent="app.toggleCompare(product.slug)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
            </svg>
          </button>

          <button
            type="button"
            class="bb-card-act"
            :class="{ 'is-active': isInBuild }"
            :title="app.t('addToBuild')"
            :aria-label="`${app.t('addToBuild')}: ${app.locText(product.name)}`"
            :aria-pressed="isInBuild"
            @click.stop.prevent="app.addToBuild(product.slug)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Color Swatch Dots -->
      <div
        v-if="product.colors?.length > 1"
        class="vd-colors"
        role="group"
        :aria-label="`${product.colors.length} colours`"
      >
        <button
          v-for="(c, idx) in product.colors.slice(0, 4)"
          :key="c.name"
          type="button"
          class="vd-colors__dot"
          :class="{ 'vd-colors__dot--oos': !c.inStock }"
          :aria-label="c.inStock ? c.name : `${c.name} (${app.t('outOfStock')})`"
          :title="c.inStock ? c.name : `${c.name} (${app.t('outOfStock')})`"
          :aria-pressed="selectedColor === idx"
          @click.stop.prevent="selectedColor = idx"
        >
          <span class="vd-colors__swatch" :style="{ background: c.swatch }" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Brand + Deal Score -->
    <div class="vd-card__score-row">
      <span class="vd-card__brand">{{ product.brandName }}</span>
      <span v-if="product.dealScore" class="bb-score" :title="app.t('dealScoreTooltip')">
        {{ app.t('dealScoreLabel') }} {{ product.dealScore }}
      </span>
    </div>

    <span class="vd-card__name">{{ app.locText(product.name) }}</span>

    <!-- Price Row -->
    <div class="vd-price">
      <span class="vd-price__now">{{ formatCAD(product.bestPrice, app.locale) }}</span>
      <span v-if="product.regularPrice > product.bestPrice" class="vd-price__was">
        {{ formatCAD(product.regularPrice, app.locale) }}
      </span>
    </div>

    <!-- Inline 180-Day Sparkline Telemetry Strip -->
    <div v-if="product.sparkline?.length" class="vd-card__spark">
      <span class="vd-card__meta" style="font-family:var(--font-mono);font-size:11.5px">
        <template v-if="metaMode === 'today' && product.dailyDropDollars > 0">
          {{ app.t('downToday', { pct: product.dailyDropPct, amt: formatInt(product.dailyDropDollars, app.locale) }) }}
        </template>
        <template v-else-if="metaMode === 'week' && product.weeklyDropDollars > 0">
          {{ app.t('downThisWeek', { amt: formatInt(product.weeklyDropDollars, app.locale) }) }}
        </template>
        <template v-else>
          {{ app.t('priceTrendLabel', { shop: product.bestShopName }) }}
        </template>
      </span>
      <SparklineSvg :points="product.sparkline" :width="68" :height="20" />
    </div>

    <div class="vd-card__foot">
      <span class="vd-card__meta">
        {{ product.shopCount === 1 ? app.t('shopCountOne') : app.t('shopsCount', { n: product.shopCount }) }}
        ·
        <span :class="['vd-stock', product.inStock ? 'vd-stock--in' : 'vd-stock--out']">
          {{ product.inStock ? app.t('inStock') : app.t('outOfStock') }}
        </span>
      </span>
      <span class="vd-link" style="font-size:13px" aria-hidden="true">{{ app.t('see') }} →</span>
    </div>

    <RouterLink
      class="vd-card__link"
      :aria-label="app.locText(product.name)"
      :to="productLink"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import { formatCAD, formatInt } from '../i18n/messages.js';
import { getColorwayVisual } from '../utils/colorway.js';
import SparklineSvg from './SparklineSvg.vue';
import AsyncPhoto from './AsyncPhoto.vue';

const props = defineProps({
  product: { type: Object, required: true },
  metaMode: { type: String, default: 'shops' },
});

const app = useAppStore();
const selectedColor = ref(0);

watch(
  () => props.product.slug,
  () => {
    selectedColor.value = 0;
  }
);

const colorway = computed(() => getColorwayVisual(props.product, selectedColor.value));
const productLink = computed(() => {
  const base = `/${app.locale}/product/${props.product.slug}`;
  return selectedColor.value > 0 ? { path: base, query: { color: String(selectedColor.value) } } : base;
});

const isSaved = computed(() => app.savedSlugs.includes(props.product.slug));
const isComparing = computed(() => app.compareSlugs.includes(props.product.slug));
const isInBuild = computed(() => app.buildKit.some((i) => i.slug === props.product.slug));
</script>
