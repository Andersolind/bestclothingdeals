<template>
  <section class="vd-section vd-brands-section" aria-labelledby="vd-brands-title">
    <h2 id="vd-brands-title" class="vd-heading">{{ app.t('dealsByBrand') }}</h2>
    <div class="vd-brands">
      <div class="vd-brands__track">
        <ul class="vd-brands__list">
          <li v-for="brand in brands" :key="brand.slug">
            <RouterLink
              class="vd-brands__item"
              :to="`/${app.locale}/brands/${brand.slug}`"
              :aria-label="`All ${brand.name} deals`"
            >
              <span class="vd-brands__wordmark">{{ brand.name }}</span>
            </RouterLink>
          </li>
        </ul>
        <ul class="vd-brands__list" aria-hidden="true">
          <li v-for="brand in brands" :key="`${brand.slug}-copy`">
            <RouterLink
              class="vd-brands__item"
              tabindex="-1"
              :to="`/${app.locale}/brands/${brand.slug}`"
            >
              <span class="vd-brands__wordmark">{{ brand.name }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';

defineProps({
  brands: { type: Array, default: () => [] },
});

const app = useAppStore();
</script>
