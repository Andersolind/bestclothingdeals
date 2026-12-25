<template>
  <div v-if="app.compareSlugs.length > 0 && !isComparePage" class="bb-dock" role="region" aria-label="Compare tray">
    <span class="vd-eyebrow" style="white-space:nowrap">
      {{ app.t('dockComparing', { n: app.compareSlugs.length }) }}
    </span>

    <div class="bb-dock__thumbs">
      <div v-for="item in selectedItems" :key="item.slug" class="bb-dock__chip">
        <span class="bb-dock__thumb">
          <AsyncPhoto :src="item.image" :alt="app.locText(item.name)" compact />
        </span>
        <span>{{ app.locText(item.name) }}</span>
        <button
          type="button"
          :aria-label="`${app.t('removeLabel')} ${app.locText(item.name)}`"
          @click="app.toggleCompare(item.slug)"
        >
          ✕
        </button>
      </div>
    </div>

    <div class="vd-row bb-dock__actions" style="gap:8px">
      <RouterLink :to="`/${app.locale}/compare`" class="vd-btn vd-btn--primary vd-btn--sm">
        {{ app.t('dockOpenMatrix') }}
      </RouterLink>
      <button type="button" class="vd-btn vd-btn--ghost vd-btn--sm" @click="app.clearCompare()">
        {{ app.t('dockClear') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import AsyncPhoto from './AsyncPhoto.vue';

const app = useAppStore();
const route = useRoute();

const isComparePage = computed(() => route.name === 'compare');

const selectedItems = computed(() =>
  app.compareSlugs
    .map((slug) => app.catalogIndex.find((p) => p.slug === slug))
    .filter(Boolean)
);
</script>
