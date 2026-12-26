<template>
  <div
    v-if="app.commandOpen"
    class="bb-cmdk-layer"
    role="dialog"
    aria-modal="true"
    :aria-label="app.t('cmdSearchTrigger')"
    @click.self="close"
  >
    <div class="bb-cmdk">
      <form class="bb-cmdk__bar" @submit.prevent="submitSearch">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref="inputEl"
          v-model="q"
          type="search"
          :placeholder="app.t('cmdPlaceholder')"
          :aria-label="app.t('cmdPlaceholder')"
          autocomplete="off"
          @input="onInput"
        />
        <button type="button" class="vd-btn vd-btn--ghost vd-btn--sm" @click="close">
          ESC<span class="vd-sr"> — {{ app.t('closeSearch') }}</span>
        </button>
      </form>

      <div class="bb-cmdk__body">
        <!-- Trending or SEO-matched query suggestions -->
        <template v-if="results.queries?.length">
          <div class="bb-cmdk__label">{{ q.trim() ? app.t('cmdSuggestedQueries') : app.t('cmdTrending') }}</div>
          <div class="bb-cmdk__chips">
            <button
              v-for="item in results.queries"
              :key="item.text"
              type="button"
              class="vd-chip"
              @click="go(item.href)"
            >
              # {{ item.text }}
            </button>
          </div>
        </template>

        <!-- Scoped Brand + Category shortcuts -->
        <template v-if="results.scoped?.length">
          <div class="bb-cmdk__label">{{ app.t('cmdScoped') }}</div>
          <RouterLink
            v-for="sc in results.scoped"
            :key="`${sc.brandSlug}-${sc.categorySlug}`"
            :to="sc.href"
            class="bb-cmdk__item"
            @click="close"
          >
            <span class="vd-badge vd-badge--top">{{ sc.brand }}</span>
            <strong>{{ app.locText(sc.category) }}</strong>
            <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.t('resultsCount', { n: sc.count }) }}</span>
          </RouterLink>
        </template>

        <!-- Matching Categories & Subcategories -->
        <template v-if="results.categories?.length">
          <div class="bb-cmdk__label">{{ app.t('cmdCategories') }}</div>
          <RouterLink
            v-for="cat in results.categories"
            :key="cat.slug"
            :to="cat.href"
            class="bb-cmdk__item"
            @click="close"
          >
            <span class="vd-badge vd-badge--cyan">{{ cat.parent ? app.locText(cat.parent) : app.t('navCategories') }}</span>
            <strong>{{ app.locText(cat.name) }}</strong>
            <span class="vd-mono vd-muted" style="margin-left:auto">
              {{ app.t('cmdInStock', { n: cat.inStock }) }}
              <template v-if="cat.onSale > 0"> · {{ app.t('cmdOnSale', { n: cat.onSale }) }}</template>
            </span>
          </RouterLink>
        </template>

        <!-- Matching Products -->
        <template v-if="results.products?.length">
          <div class="bb-cmdk__label">{{ app.t('allDeals') }}</div>
          <RouterLink
            v-for="item in results.products"
            :key="item.slug"
            :to="`/${app.locale}/product/${item.slug}`"
            class="bb-cmdk__item"
            @click="close"
          >
            <span class="bb-cmdk__thumb">
              <AsyncPhoto :src="item.image" :alt="app.locText(item.name)" compact />
            </span>
            <span class="vd-stack" style="gap:2px;flex:1;min-width:0">
              <span class="vd-card__brand">{{ item.brandName }}</span>
              <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{{ app.locText(item.name) }}</strong>
            </span>
            <span v-if="item.discountPct > 0" class="vd-badge vd-badge--deal">−{{ item.discountPct }}%</span>
            <span class="vd-mono" style="font-weight:700;color:var(--brand)">{{ formatCAD(item.bestPrice, app.locale) }}</span>
          </RouterLink>

          <button
            v-if="q.trim() && results.total > results.products.length"
            type="button"
            class="bb-cmdk__item bb-cmdk__all"
            @click="submitSearch"
          >
            <strong>{{ app.t('cmdSeeAllResults', { n: results.total, q: q.trim() }) }}</strong>
          </button>
        </template>

        <!-- Matching Brands -->
        <template v-if="results.brands?.length">
          <div class="bb-cmdk__label">{{ app.t('navBrands') }}</div>
          <RouterLink
            v-for="b in results.brands"
            :key="b.slug"
            :to="`/${app.locale}/brands/${b.slug}`"
            class="bb-cmdk__item"
            @click="close"
          >
            <strong>{{ b.name }}</strong>
            <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.t('resultsCount', { n: b.dealCount }) }}</span>
          </RouterLink>
        </template>

        <!-- Matching Boutiques -->
        <template v-if="results.shops?.length">
          <div class="bb-cmdk__label">{{ app.t('cmdShops') }}</div>
          <RouterLink
            v-for="s in results.shops"
            :key="s.slug"
            :to="s.href"
            class="bb-cmdk__item"
            @click="close"
          >
            <strong>{{ s.name }}</strong>
            <span class="vd-mono vd-muted" style="margin-left:auto">{{ s.city }}, {{ s.province }}</span>
          </RouterLink>
        </template>

        <div class="bb-cmdk__label">{{ app.t('cmdQuickActions') }}</div>
        <button type="button" class="bb-cmdk__item" @click="go(`/${app.locale}/builder`)">
          <span class="vd-badge vd-badge--top">LOOK</span>
          <strong>{{ app.t('builderTitle') }}</strong>
          <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.buildKit.length }} items</span>
        </button>
        <button type="button" class="bb-cmdk__item" @click="go(`/${app.locale}/compare`)">
          <span class="vd-badge vd-badge--cyan">VS</span>
          <strong>{{ app.t('compareTitle') }}</strong>
          <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.compareSlugs.length }}/4</span>
        </button>
        <button type="button" class="bb-cmdk__item" @click="go(`/${app.locale}/saved`)">
          <span class="vd-badge vd-badge--deal">♥</span>
          <strong>{{ app.t('wardrobeTitle') }}</strong>
          <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.savedSlugs.length }}</span>
        </button>
        <button type="button" class="bb-cmdk__item" @click="go(`/${app.locale}/alerts`)">
          <span class="vd-badge vd-badge--cyan">BELL</span>
          <strong>{{ app.t('alertsPageTitle') }}</strong>
          <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.alertsCount }}</span>
        </button>
        <button type="button" class="bb-cmdk__item" @click="go(`/${app.locale}/mailing-list`)">
          <span class="vd-badge vd-badge--top">DAILY</span>
          <strong>{{ app.t('mailingListNavLabel') }}</strong>
          <span class="vd-mono vd-muted" style="margin-left:auto">{{ app.t('dailyNewsletterBadge') }}</span>
        </button>
        <button type="button" class="bb-cmdk__item" @click="app.toggleTheme(); close()">
          <span class="vd-badge vd-badge--top">UI</span>
          <strong>{{ app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark') }}</strong>
        </button>
      </div>

      <div class="bb-cmdk__foot">
        <span>{{ app.t('cmdHintEsc') }}</span>
        <span>BEST CLOTHING DEALS // {{ app.currency }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from './AsyncPhoto.vue';

const app = useAppStore();
const router = useRouter();

const emptyResults = () => ({
  queries: [],
  scoped: [],
  categories: [],
  brands: [],
  shops: [],
  products: [],
  total: 0,
});

const q = ref('');
const inputEl = ref(null);
const results = ref(emptyResults());
let timer = null;

async function fetchSuggest(term) {
  try {
    results.value = await api.suggestProducts(term, app.lang, app.locale);
  } catch (_e) {}
}

watch(() => app.commandOpen, (open) => {
  if (open) {
    q.value = '';
    results.value = emptyResults();
    fetchSuggest('');
    nextTick(() => inputEl.value?.focus());
  }
});

function close() {
  app.commandOpen = false;
}

function go(path) {
  close();
  router.push(path);
}

function onInput() {
  clearTimeout(timer);
  const val = q.value.trim();
  if (!val) {
    fetchSuggest('');
    return;
  }
  if (val.length < 2) {
    results.value = emptyResults();
    return;
  }
  timer = setTimeout(() => fetchSuggest(val), 120);
}

function submitSearch() {
  const val = q.value.trim();
  close();
  if (val) {
    router.push({ path: `/${app.locale}/search`, query: { q: val } });
  } else {
    router.push(`/${app.locale}/deals`);
  }
}

function onGlobalKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    app.commandOpen = !app.commandOpen;
  } else if (e.key === 'Escape' && app.commandOpen) {
    app.commandOpen = false;
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown));
</script>
