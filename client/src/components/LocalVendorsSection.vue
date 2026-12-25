<template>
  <section
    id="local-vendors"
    class="vd-section bb-local-vendors"
    data-local-vendors-section
    :data-locale="app.locale"
    :data-country="app.country"
    aria-labelledby="bb-local-vendors-heading"
  >
    <div class="vd-section-head">
      <div class="vd-stack" style="gap:4px">
        <span class="vd-eyebrow">{{ app.t('localVendorsEyebrow') }} · {{ app.currency }}</span>
        <h2 id="bb-local-vendors-heading" class="vd-heading">
          {{ app.t('homeLocalVendorsTitle', { n: shops.length }) }}
        </h2>
        <span class="vd-muted" style="font-size:14.5px">{{ app.t('homeLocalVendorsSub') }}</span>
      </div>
      <RouterLink class="vd-link" :to="`/${app.locale}/shops`">
        {{ app.t('footerAllShops') }} →
      </RouterLink>
    </div>

    <div class="bb-vendor-grid">
      <article
        v-for="shop in shops"
        :key="shop.slug"
        class="bb-vendor-card"
        :class="{ 'bb-vendor-card--partner': shop.partner }"
        data-vendor-card
        :data-vendor-slug="shop.slug"
        :data-vendor-country="shop.country"
        :data-vendor-currency="shop.currency"
      >
        <div class="bb-vendor-card__head">
          <div class="vd-stack" style="gap:3px;min-width:0">
            <RouterLink :to="`/${app.locale}/shops/${shop.slug}`" class="bb-vendor-card__name">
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

        <div class="vd-row" style="gap:6px">
          <span class="vd-chip bb-vendor-card__ship">
            {{ app.locText(shop.shippingNote) }}
          </span>
          <span
            v-if="shop.platform && shop.platform !== 'custom' && shop.platform !== 'host'"
            class="vd-mono vd-muted"
            style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em"
          >
            {{ shop.platform }}
          </span>
        </div>

        <div class="vd-card__foot bb-vendor-card__foot">
          <span class="vd-card__meta">
            <strong>{{ app.t('dealsUnit', { n: shop.dealCount }) }}</strong>
          </span>
          <div class="vd-row" style="gap:6px">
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
            <RouterLink
              :to="`/${app.locale}/shops/${shop.slug}`"
              class="vd-btn vd-btn--primary vd-btn--sm"
              data-vendor-deals
            >
              {{ app.t('viewShopDeals') }}
            </RouterLink>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';

defineProps({
  shops: { type: Array, default: () => [] },
});

const app = useAppStore();
</script>
