<template>
  <aside v-if="app.tickerDrops.length" class="bb-ticker" aria-label="Live clothing price drops">
    <span class="bb-ticker__tag">
      <span class="bb-pulse" aria-hidden="true"></span>
      {{ app.t('tickerLive') }}
    </span>
    <div class="bb-ticker__rail">
      <div class="bb-ticker__track">
        <RouterLink
          v-for="(drop, idx) in app.tickerDrops"
          :key="`${drop.slug}-${idx}`"
          :to="`/${app.locale}/product/${drop.slug}`"
          class="bb-ticker__item"
        >
          <span class="vd-card__brand" style="font-size:10.5px">{{ drop.brandName }}</span>
          <strong>{{ app.locText(drop.name) }}</strong>
          <span class="vd-mono">{{ formatCAD(drop.bestPrice, app.locale) }}</span>
          <span class="bb-ticker__drop">−{{ drop.discountPct }}%</span>
        </RouterLink>
        <RouterLink
          v-for="(drop, idx) in app.tickerDrops"
          :key="`${drop.slug}-dup-${idx}`"
          :to="`/${app.locale}/product/${drop.slug}`"
          class="bb-ticker__item"
          aria-hidden="true"
          tabindex="-1"
        >
          <span class="vd-card__brand" style="font-size:10.5px">{{ drop.brandName }}</span>
          <strong>{{ app.locText(drop.name) }}</strong>
          <span class="vd-mono">{{ formatCAD(drop.bestPrice, app.locale) }}</span>
          <span class="bb-ticker__drop">−{{ drop.discountPct }}%</span>
        </RouterLink>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';
import { formatCAD } from '../i18n/messages.js';

const app = useAppStore();
</script>
