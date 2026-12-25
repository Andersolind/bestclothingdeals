<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.t('navBuilder') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-stack" style="gap:8px">
        <span class="vd-eyebrow">{{ app.t('builderEyebrow') }}</span>
        <h1 class="vd-display-l">{{ app.t('builderTitle') }}</h1>
        <p class="vd-lead">{{ app.t('builderSub') }}</p>
      </div>

      <!-- One-click wardrobe starter presets -->
      <div class="vd-row" style="gap:10px">
        <span class="vd-eyebrow">{{ app.t('builderPresets') }}</span>
        <button type="button" class="vd-chip" @click="applyPreset('streetwear')">
          ⚡ {{ app.t('presetStreetwear') }}
        </button>
        <button type="button" class="vd-chip" @click="applyPreset('winter')">
          🧥 {{ app.t('presetWinter') }}
        </button>
        <button type="button" class="vd-chip" @click="applyPreset('smart')">
          ✨ {{ app.t('presetSmart') }}
        </button>
      </div>

      <div class="bb-builder-grid">
        <!-- Left: Kit Items + Add Gear Picker -->
        <div class="vd-stack" style="gap:14px">
          <div class="vd-panel" style="padding:16px">
            <div class="vd-row bb-builder-picker" style="gap:10px">
              <select
                v-model="selectedToAdd"
                class="vd-select"
                :aria-label="app.t('selectBuildItemAria')"
              >
                <option value="">+ {{ app.t('selectBuildItemPlaceholder') }}</option>
                <option v-for="p in app.catalogIndex" :key="p.slug" :value="p.slug">
                  [{{ p.brandName }}] {{ app.locText(p.name) }} — {{ formatCAD(p.bestPrice, app.locale) }} (−{{ p.discountPct }}%)
                </option>
              </select>
              <button type="button" class="vd-btn vd-btn--primary" :disabled="!selectedToAdd" @click="addSelected">
                + {{ app.t('addToBuild') }}
              </button>
            </div>
          </div>

          <div v-if="kitLines.length" class="vd-alert-list">
            <article v-for="line in kitLines" :key="line.slug" class="vd-alert bb-kit-line">
              <RouterLink
                :to="`/${app.locale}/product/${line.product.slug}`"
                class="vd-alert__media"
                :aria-label="app.locText(line.product.name)"
                style="width:80px;height:80px"
              >
                <AsyncPhoto :src="line.product.image" :alt="app.locText(line.product.name)" compact />
              </RouterLink>

              <div class="vd-stack" style="gap:4px;min-width:0">
                <span class="vd-card__brand">{{ line.product.brandName }} · {{ line.product.bestShopName }}</span>
                <RouterLink :to="`/${app.locale}/product/${line.product.slug}`" class="bb-kit-line__title">
                  {{ app.locText(line.product.name) }}
                </RouterLink>
                <div class="vd-price">
                  <span class="vd-price__now" style="font-size:22px">{{ formatCAD(line.product.bestPrice * line.qty, app.locale) }}</span>
                  <span class="vd-price__was">{{ formatCAD(line.product.regularPrice * line.qty, app.locale) }}</span>
                  <span class="vd-badge vd-badge--deal">−{{ line.product.discountPct }}%</span>
                </div>
              </div>

              <div class="vd-row bb-kit-line__qty" style="gap:6px">
                <button
                  type="button"
                  class="vd-icon-btn"
                  style="width:40px;height:40px"
                  :aria-label="`${app.t('decreaseQtyAria')} ${app.locText(line.product.name)}`"
                  @click="app.setBuildQty(line.slug, line.qty - 1)"
                >
                  −
                </button>
                <span class="vd-mono" style="min-width:24px;text-align:center;font-weight:700">{{ line.qty }}</span>
                <button
                  type="button"
                  class="vd-icon-btn"
                  style="width:40px;height:40px"
                  :aria-label="`${app.t('increaseQtyAria')} ${app.locText(line.product.name)}`"
                  @click="app.setBuildQty(line.slug, line.qty + 1)"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                class="vd-btn vd-btn--ghost vd-btn--sm bb-kit-line__del"
                style="color:var(--stop)"
                :aria-label="`${app.t('removeFromBuildAria')}: ${app.locText(line.product.name)}`"
                @click="app.setBuildQty(line.slug, 0)"
              >
                ✕
              </button>
            </article>
          </div>

          <div v-else-if="hasLoaded" class="vd-empty">
            <p>{{ app.t('builderEmpty') }}</p>
          </div>
        </div>

        <!-- Right: Sticky Budget & Free-Shipping Estimator -->
        <aside class="bb-summary-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="vd-eyebrow">{{ app.t('builderSummaryEyebrow') }}</span>
            <select
              :value="app.province"
              class="vd-select"
              :aria-label="app.t('provinceLabel')"
              style="height:34px;font-size:12.5px"
              @change="app.setProvince($event.target.value)"
            >
              <option v-for="(info, code) in app.regionOptions" :key="code" :value="code">{{ info.label }}</option>
            </select>
          </div>

          <div class="vd-stack" style="gap:10px;padding-bottom:14px;border-bottom:1px solid var(--line)">
            <div style="display:flex;justify-content:space-between">
              <span class="vd-muted">{{ app.t('builderRetail') }}</span>
              <span class="vd-mono" style="text-decoration:line-through;color:var(--ink-muted)">
                {{ formatCAD(totals.retail, app.locale) }}
              </span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:baseline">
              <strong>{{ app.t('builderDealTotal') }}</strong>
              <strong style="font:800 32px/1 var(--font-display);color:var(--brand)">
                {{ formatCAD(totals.deal, app.locale) }}
              </strong>
            </div>
            <div style="display:flex;justify-content:space-between">
              <span class="vd-muted">{{ app.t('builderYouSave') }}</span>
              <span class="vd-badge vd-badge--top">
                −{{ formatCAD(totals.saved, app.locale) }} (−{{ totals.savedPct }}%)
              </span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:13.5px;padding-top:6px;border-top:1px dashed var(--line)">
              <span class="vd-muted">{{ app.t('taxShowLanded') }} ({{ app.province }})</span>
              <strong class="vd-mono">{{ formatCAD(totals.landed, app.locale) }}</strong>
            </div>
          </div>

          <!-- Per-Shop Free-Shipping Breakdown -->
          <div class="vd-stack" style="gap:10px">
            <span class="vd-eyebrow">{{ app.t('builderShopSplit') }}</span>
            <div
              v-for="group in shopBreakdown"
              :key="group.shopName"
              style="padding:12px;border-radius:10px;background:var(--surface-sunk);border:1px solid var(--line)"
            >
              <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px">
                <strong>{{ group.shopName }} ({{ group.count }})</strong>
                <span class="vd-mono">{{ formatCAD(group.subtotal, app.locale) }}</span>
              </div>
              <div style="height:6px;border-radius:99px;background:var(--surface-elevated);overflow:hidden;margin-bottom:6px">
                <div
                  :style="{
                    width: `${Math.min(100, Math.round((group.subtotal / group.freeShipMin) * 100))}%`,
                    height: '100%',
                    background: group.subtotal >= group.freeShipMin ? 'var(--brand)' : 'var(--cyan)',
                  }"
                />
              </div>
              <span class="vd-mono" style="font-size:11.5px" :style="{ color: group.subtotal >= group.freeShipMin ? 'var(--brand)' : 'var(--ink-muted)' }">
                {{
                  group.subtotal >= group.freeShipMin
                    ? '✓ ' + app.t('freeShipUnlocked')
                    : app.t('freeShipAway', { amt: Math.ceil(group.freeShipMin - group.subtotal) })
                }}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useAppStore, PROVINCE_TAXES } from '../stores/app.js';
import { formatCAD } from '../i18n/messages.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildWebApplicationJsonLd,
} from '../utils/seo.js';
import AsyncPhoto from '../components/AsyncPhoto.vue';

const app = useAppStore();
const selectedToAdd = ref('');
const hasLoaded = computed(() => app.bootstrapLoaded || kitLines.value.length > 0);

onMounted(() => {
  app.runPageLoad(() => app.ensureBootstrap());
});

watch(
  () => app.locale,
  () => {
    const path = `/${app.locale}/builder`;
    const canonicalUrl = `${SITE_ORIGIN}${path}`;
    const title = app.t('seoBuilderTitle');
    const description = app.t('seoBuilderDesc');
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${app.locale}` },
        { name: app.t('navBuilder'), url: path },
      ],
      canonicalUrl
    );
    const webApp = buildWebApplicationJsonLd({
      name: app.t('builderTitle'),
      description,
      path,
      locale: app.locale,
    });
    const webPage = buildWebPageJsonLd({
      name: title,
      description,
      path,
      locale: app.locale,
      breadcrumbId: crumbs['@id'],
      mainEntityId: webApp['@id'],
    });
    applySeo({
      title,
      description,
      path,
      locale: app.locale,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [webPage, webApp, crumbs],
      },
    });
  },
  { immediate: true, flush: 'post' }
);

const PRESET_SLOTS = {
  streetwear: ['streetwear', 'tops-and-knitwear', 'bottoms-and-denim', 'footwear'],
  winter: ['outerwear', 'tops-and-knitwear', 'footwear', 'accessories-and-eyewear'],
  smart: ['outerwear', 'dresses-and-tailoring', 'bottoms-and-denim', 'bags-and-leather'],
};

function applyPreset(name) {
  const slots = PRESET_SLOTS[name] || ['outerwear', 'tops-and-knitwear', 'bottoms-and-denim', 'footwear'];
  const pool = app.catalogIndex || [];
  const picked = [];
  const seen = new Set();
  for (const catSlug of slots) {
    const match = pool.find((p) => p.categorySlug === catSlug && !seen.has(p.slug));
    if (match) {
      picked.push(match.slug);
      seen.add(match.slug);
    }
  }
  for (const p of pool) {
    if (picked.length >= 4) break;
    if (!seen.has(p.slug)) {
      picked.push(p.slug);
      seen.add(p.slug);
    }
  }
  app.loadBuildPreset(picked);
  app.showToast(app.t('starterBuildLoadedToast'));
}

function addSelected() {
  if (!selectedToAdd.value) return;
  app.addToBuild(selectedToAdd.value);
  selectedToAdd.value = '';
}

const kitLines = computed(() =>
  app.buildKit
    .map((entry) => {
      const product = app.catalogIndex.find((p) => p.slug === entry.slug);
      return product ? { ...entry, product } : null;
    })
    .filter(Boolean)
);

const shopBreakdown = computed(() => {
  const map = new Map();
  for (const line of kitLines.value) {
    const key = line.product.bestShopName || 'Best Clothing Deals';
    const cur = map.get(key) || {
      shopName: key,
      count: 0,
      subtotal: 0,
      freeShipMin: line.product.bestShopFreeShipMin || 99,
    };
    cur.count += line.qty;
    cur.subtotal += line.product.bestPrice * line.qty;
    map.set(key, cur);
  }
  return [...map.values()];
});

const totals = computed(() => {
  const retail = kitLines.value.reduce((s, l) => s + l.product.regularPrice * l.qty, 0);
  const deal = kitLines.value.reduce((s, l) => s + l.product.bestPrice * l.qty, 0);
  const saved = Math.max(0, retail - deal);
  const savedPct = retail > 0 ? Math.round((saved / retail) * 100) : 0;
  const shipping = shopBreakdown.value.reduce(
    (s, g) => s + (g.subtotal >= g.freeShipMin ? 0 : 15),
    0
  );
  const landed = (deal + shipping) * (1 + app.taxRate);
  return { retail, deal, saved, savedPct, landed };
});
</script>
