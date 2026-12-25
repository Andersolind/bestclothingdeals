<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item">{{ app.t('navShops') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-stack" style="gap:8px">
        <h1 class="vd-display-l">{{ app.t('shopsTitle') }}</h1>
        <p class="vd-lead">{{ app.t('shopsSub') }}</p>
      </div>

      <!-- Country Switcher Row -->
      <div v-if="countries.length > 1" class="vd-row" style="gap:8px" role="group" :aria-label="app.t('filterCountry')">
        <button
          v-for="cc in countries"
          :key="cc"
          type="button"
          class="vd-chip"
          :aria-pressed="activeCountry === cc"
          @click="selectCountry(cc)"
        >
          {{ countryLabel(cc) }} ({{ countryCounts[cc] || 0 }})
        </button>
        <button
          type="button"
          class="vd-chip"
          :aria-pressed="activeCountry === 'ALL'"
          @click="selectCountry('ALL')"
        >
          {{ app.t('allCountries') }} ({{ totalAllCountries }})
        </button>
      </div>

      <!-- Province / State Filter Pills -->
      <div class="vd-row" style="gap:8px">
        <button
          type="button"
          class="vd-chip"
          :aria-pressed="activeProvince === 'ALL'"
          @click="selectProvince('ALL')"
        >
          {{ app.t('allProvinces') }} ({{ totalShops }})
        </button>
        <button
          v-for="prov in provinces"
          :key="prov"
          type="button"
          class="vd-chip"
          :aria-pressed="activeProvince === prov"
          @click="selectProvince(prov)"
        >
          {{ prov }}
        </button>
      </div>

      <!-- Shops Grid -->
      <div class="vd-grid-4 bb-shops-grid" data-shops-directory :data-locale="app.locale" :data-country="activeCountry">
        <div
          v-for="shop in shops"
          :key="shop.slug"
          class="vd-card"
          data-vendor-card
          :data-vendor-slug="shop.slug"
          :data-vendor-country="shop.country"
          :data-vendor-currency="shop.currency"
          :style="shop.partner ? 'border:2px solid var(--brand);box-shadow:var(--pop)' : ''"
          style="padding:20px;gap:12px"
        >
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
            <div class="vd-stack" style="gap:4px">
              <RouterLink
                :to="`/${app.locale}/shops/${shop.slug}`"
                style="font:800 22px/1.15 var(--font-display);text-decoration:none;display:inline-flex;align-items:center;min-height:26px"
              >
                {{ shop.name }}
              </RouterLink>
              <span class="vd-card__meta">
                {{ shop.city }}, {{ shop.province }} · {{ shop.country }} ({{ shop.currency }})
              </span>
            </div>
            <span v-if="shop.partner" class="vd-verified-pill vd-verified-pill--partner">
              ★ {{ app.t('partnerBadge') }}
            </span>
            <span v-else-if="shop.verified" class="vd-verified-pill">
              ✓ {{ app.t('verifiedBadge') }}
            </span>
          </div>

          <p class="vd-muted" style="font-size:14px;line-height:20px">
            {{ app.locText(shop.description) }}
          </p>

          <div class="vd-row" style="gap:8px;font-size:13px">
            <span class="vd-chip" style="min-height:28px;font-size:12px;cursor:default">
              {{ app.locText(shop.shippingNote) }}
            </span>
            <span
              v-if="shop.platform && shop.platform !== 'custom' && shop.platform !== 'host'"
              class="vd-mono vd-muted"
              style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em"
            >
              {{ shop.platform }}
            </span>
            <span v-if="shop.bestPriceWins > 0" class="vd-badge vd-badge--top" style="height:24px;font-size:12px">
              <span>{{ app.t('bestPriceWins', { n: shop.bestPriceWins }) }}</span>
            </span>
          </div>

          <div class="vd-card__foot" style="padding-top:8px;border-top:1px solid var(--line)">
            <span class="vd-card__meta"><strong>{{ app.t('dealsUnit', { n: shop.dealCount }) }}</strong></span>
            <div class="vd-row" style="gap:8px">
              <a
                v-if="shop.website && /^https?:\/\//i.test(shop.website)"
                :href="shop.website"
                target="_blank"
                rel="noopener noreferrer"
                class="vd-btn vd-btn--secondary vd-btn--sm"
                data-vendor-website
              >
                {{ app.t('visitShopWebsite') }} ↗
              </a>
              <RouterLink :to="`/${app.locale}/shops/${shop.slug}`" class="vd-btn vd-btn--primary vd-btn--sm" data-vendor-deals>
                {{ app.t('viewShopDeals') }}
              </RouterLink>
            </div>
          </div>
        </div>
      </div>

      <!-- Suggest a Shop Form (with automatic platform fingerprinting) -->
      <div id="suggest" class="vd-panel" style="padding:28px;margin-top:24px;max-width:760px">
        <div class="vd-stack" style="gap:6px;margin-bottom:20px">
          <h2 class="vd-heading">{{ app.t('suggestShopTitle') }}</h2>
          <p class="vd-muted">{{ app.t('suggestShopSub') }}</p>
        </div>

        <div v-if="submitted" class="vd-bpitch" style="border-color:var(--go);background:var(--go-soft)">
          <div class="vd-stack" style="gap:4px">
            <strong style="color:var(--go)">{{ app.t('shopSubmittedMsg') }}</strong>
            <span v-if="verifiedSiteUrl" class="vd-card__meta" style="font-family:var(--font-mono)">
              ✓ {{ app.t('shopVerifiedNote', { url: verifiedSiteUrl }) }}
            </span>
            <span v-if="detectedPlatform" class="vd-card__meta" style="font-family:var(--font-mono)">
              ⚙ {{ app.t('platformDetectedNote', { platform: detectedPlatform }) }}
            </span>
          </div>
        </div>

        <form v-else class="vd-form" @submit.prevent="submitSuggestion">
          <div v-if="submitError" class="vd-form-error" role="alert">
            {{ submitError }}
          </div>
          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="s-name">{{ app.t('shopNameLabel') }}</label>
              <input id="s-name" v-model="form.name" type="text" required placeholder="Atelier Saint-Laurent" />
            </div>
            <div class="vd-form__field">
              <label for="s-url">{{ app.t('shopUrlLabel') }}</label>
              <input id="s-url" v-model="form.website" type="url" required placeholder="https://example.ca" @input="submitError = ''" />
            </div>
          </div>
          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="s-country">{{ app.t('countryLabel') }}</label>
              <select id="s-country" v-model="form.country" @change="onFormCountryChange">
                <option value="CA">Canada (CAD)</option>
                <option value="US">United States (USD)</option>
                <option value="GB">United Kingdom (GBP)</option>
                <option value="PT">Portugal (EUR)</option>
                <option value="IT">Italy (EUR)</option>
              </select>
            </div>
            <div class="vd-form__field">
              <label for="s-city">{{ app.t('cityLabel') }}</label>
              <input id="s-city" v-model="form.city" type="text" placeholder="Toronto" />
            </div>
            <div class="vd-form__field">
              <label for="s-prov">{{ app.t('provinceLabel') }}</label>
              <select id="s-prov" v-model="form.province">
                <option v-for="code in formRegionList" :key="code" :value="code">{{ code }}</option>
              </select>
            </div>
          </div>
          <div class="vd-form__field">
            <label for="s-notes">{{ app.t('notesLabel') }}</label>
            <textarea id="s-notes" v-model="form.notes" rows="3" />
          </div>
          <button
            type="submit"
            class="vd-btn vd-btn--primary"
            :disabled="submitting"
            style="align-self:flex-start"
          >
            {{ submitting ? app.t('validatingShopBtn') : app.t('submitShopBtn') }}
          </button>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { COUNTRY_LABELS } from '../config/markets.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../utils/seo.js';

const REGION_BY_COUNTRY = {
  CA: ['ON', 'QC', 'BC', 'AB', 'NS', 'NB', 'MB', 'SK'],
  US: ['CA', 'NY', 'CO', 'WA', 'UT', 'AZ', 'OR', 'TX'],
  GB: ['LDN', 'LAN', 'STS', 'BST', 'SCT', 'WLS'],
  PT: ['LIS', 'PRT', 'BRG', 'COI', 'FAR', 'MAD'],
  IT: ['LOM', 'VEN', 'TAA', 'PIE', 'EMR', 'TOS', 'LAZ'],
};

const app = useAppStore();
const shops = ref([]);
const provinces = ref([]);
const countries = ref([]);
const countryCounts = ref({});
const totalShops = ref(0);
const totalAllCountries = ref(0);
const activeCountry = ref(app.country || 'CA');
const activeProvince = ref('ALL');
const submitted = ref(false);
const submitting = ref(false);
const submitError = ref('');
const verifiedSiteUrl = ref('');
const detectedPlatform = ref('');
const form = ref({
  name: '',
  website: '',
  country: app.country || 'CA',
  city: '',
  province: (REGION_BY_COUNTRY[app.country] || REGION_BY_COUNTRY.CA)[0],
  notes: '',
});

const formRegionList = computed(() => REGION_BY_COUNTRY[form.value.country] || REGION_BY_COUNTRY.CA);

function countryLabel(code) {
  const entry = COUNTRY_LABELS[code];
  return entry ? app.locText(entry) : code;
}

function onFormCountryChange() {
  const list = formRegionList.value;
  if (!list.includes(form.value.province)) {
    form.value.province = list[0];
  }
}

watch(
  () => app.locale,
  () => {
    const nextCountry = app.country || 'CA';
    activeCountry.value = nextCountry;
    activeProvince.value = 'ALL';
    form.value.country = nextCountry;
    onFormCountryChange();
    loadShops('ALL', nextCountry);
  }
);

watch(
  () => [app.locale, totalShops.value, shops.value],
  () => {
    const count = totalShops.value || 26;
    const title = app.t('seoShopsTitle');
    const description = app.t('seoShopsCountDesc', { count });
    const path = `/${app.locale}/shops`;
    const canonicalUrl = `${SITE_ORIGIN}${path}`;
    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${app.locale}` },
        { name: app.t('navShops'), url: path },
      ],
      canonicalUrl
    );
    const shopItems = (shops.value || []).slice(0, 24).map((s) => ({
      name: s.name,
      url: `/${app.locale}/shops/${s.slug}`,
    }));
    const itemList = shopItems.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: app.t('shopsTitle'),
          items: shopItems,
        })
      : null;

    const graph = [
      buildCollectionJsonLd({
        name: app.t('shopsTitle'),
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

function isValidClientUrl(raw) {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('.') || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

let shopSeq = 0;

async function loadShops(prov = 'ALL', country = activeCountry.value, { silent = false } = {}) {
  const seq = ++shopSeq;
  const task = async () => {
    try {
      const res = await api.getShops({
        country: country === 'ALL' ? 'ALL' : country,
        province: prov === 'ALL' ? '' : prov,
      });
      if (seq !== shopSeq) return;
      shops.value = res.shops || [];
      provinces.value = res.provinces || [];
      countries.value = res.countries || [];
      countryCounts.value = res.countryCounts || {};
      totalShops.value = res.total || shops.value.length;
      totalAllCountries.value = res.totalAllCountries || totalShops.value;
    } catch (_e) {}
  };
  if (silent) {
    await task();
  } else {
    await app.runPageLoad(task);
  }
}

function selectCountry(cc) {
  activeCountry.value = cc;
  activeProvince.value = 'ALL';
  loadShops('ALL', cc, { silent: true });
}

function selectProvince(prov) {
  activeProvince.value = prov;
  loadShops(prov, activeCountry.value, { silent: true });
}

async function submitSuggestion() {
  submitError.value = '';
  if (!isValidClientUrl(form.value.website)) {
    submitError.value = app.t('shopUrlInvalidClient');
    return;
  }

  submitting.value = true;
  try {
    const res = await api.suggestShop(form.value);
    verifiedSiteUrl.value = res?.suggestion?.website || form.value.website;
    detectedPlatform.value = res?.platform?.platform || res?.suggestion?.platform || '';
    submitted.value = true;
    app.showToast(app.t('shopSubmittedMsg'));
  } catch (err) {
    submitError.value = err?.message || app.t('shopUrlInvalidClient');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => loadShops('ALL', activeCountry.value));
</script>
