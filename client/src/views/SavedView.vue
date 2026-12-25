<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item">{{ app.t('navWardrobe') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-section-head">
        <div class="vd-stack" style="gap:6px">
          <span class="vd-eyebrow">BOOKMARKED DEALS</span>
          <h1 class="vd-display-l">{{ app.t('wardrobeTitle') }}</h1>
          <p class="vd-lead">{{ app.t('wardrobeSub') }}</p>
        </div>

        <button
          v-if="saved.items.length"
          type="button"
          class="vd-btn vd-btn--primary"
          @click="sendAllToBuilder"
        >
          ⚡ {{ app.t('moveAllToBuilder') }}
        </button>
      </div>

      <!-- 3-Metric Wardrobe Summary -->
      <div v-if="saved.items.length" class="bb-telemetry-grid bb-telemetry-grid--3">
        <div class="bb-metric">
          <strong>{{ formatCAD(saved.summary.totalRegular, app.locale) }}</strong>
          <span>{{ app.t('wardrobeTotalRetail') }}</span>
        </div>
        <div class="bb-metric bb-metric--cyan">
          <strong>{{ formatCAD(saved.summary.totalBest, app.locale) }}</strong>
          <span>{{ app.t('wardrobeTotalBest') }}</span>
        </div>
        <div class="bb-metric bb-metric--volt">
          <strong>−{{ formatCAD(saved.summary.totalSavings, app.locale) }}</strong>
          <span>{{ app.t('wardrobeTotalSaved') }}</span>
        </div>
      </div>

      <div v-if="saved.items.length" class="vd-grid-4">
        <ProductCard v-for="item in saved.items" :key="item.slug" :product="item" />
      </div>

      <div v-else-if="hasLoaded" class="vd-empty">
        <p>{{ app.t('wardrobeEmpty') }}</p>
        <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--primary">
          {{ app.t('allDeals') }}
        </RouterLink>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import ProductCard from '../components/ProductCard.vue';

const app = useAppStore();
const router = useRouter();
const saved = ref({ items: [], summary: { count: 0, totalRegular: 0, totalBest: 0, totalSavings: 0 } });
const hasLoaded = ref(false);

async function loadSaved({ silent = false } = {}) {
  const task = async () => {
    try {
      saved.value = await api.getSaved();
    } catch (_e) {
    } finally {
      hasLoaded.value = true;
    }
  };
  if (silent) {
    await task();
  } else {
    await app.runPageLoad(task);
  }
}

function sendAllToBuilder() {
  saved.value.items.forEach((p) => app.addToBuild(p.slug));
  router.push(`/${app.locale}/builder`);
}

watch(() => app.savedSlugs.join(','), () => loadSaved({ silent: true }));
onMounted(() => loadSaved());
</script>
