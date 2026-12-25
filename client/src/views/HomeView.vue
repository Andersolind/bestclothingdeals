<template>
  <div v-if="homeData">
    <!-- Asymmetric Bento Telemetry Hero -->
    <section class="bb-bento">
      <!-- Left Main Command Card -->
      <div class="bb-hero-card">
        <div class="bb-hero-card__top">
          <span class="bb-live-pill">
            <span class="bb-pulse" aria-hidden="true"></span>
            {{ app.t('heroBadgeLive') }}
          </span>
          <span class="vd-mono vd-muted">{{ app.market.heroLocation }}</span>
        </div>

        <h1 class="vd-display-xl">
          {{ app.t('heroTitleLine1') }}<br />
          <span class="vd-accent-grad">{{ app.t('heroTitleLine2') }}</span>
        </h1>

        <p class="vd-lead">{{ app.t('heroSubNew') }}</p>

        <!-- Search + Quick Pills -->
        <div class="vd-stack" style="gap:12px">
          <form role="search" :aria-label="app.t('searchBtn')" class="bb-hero-search" @submit.prevent="submitHeroSearch">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              v-model="heroQuery"
              type="search"
              :placeholder="app.t('heroSearchPlaceholder')"
              :aria-label="app.t('heroSearchPlaceholder')"
              autocomplete="off"
            />
            <button type="submit" class="vd-btn vd-btn--primary">
              {{ app.t('searchBtn') }}
            </button>
          </form>

          <div class="vd-row" style="gap:8px">
            <button
              v-for="tag in quickTags"
              :key="tag"
              type="button"
              class="vd-chip"
              @click="searchTag(tag)"
            >
              # {{ tag }}
            </button>
            <RouterLink :to="`/${app.locale}/builder`" class="vd-chip" style="border-color:var(--brand-border);color:var(--brand)">
              ⚡ {{ app.t('navBuilder') }} →
            </RouterLink>
          </div>
        </div>

        <!-- 4-Metric Telemetry Strip -->
        <div class="bb-telemetry-grid">
          <div class="bb-metric bb-metric--volt">
            <strong>{{ formatInt(homeData.stats.dealsCount, app.locale) }}</strong>
            <span>{{ app.t('statDeals') }}</span>
          </div>
          <div class="bb-metric">
            <strong>{{ formatInt(homeData.stats.shopsCount, app.locale) }}</strong>
            <span>{{ app.t('statShops') }}</span>
          </div>
          <div class="bb-metric bb-metric--cyan">
            <strong>−{{ homeData.stats.avgDiscount }}%</strong>
            <span>{{ app.t('statDiscount') }}</span>
          </div>
          <div class="bb-metric">
            <strong>{{ app.market.currencySymbol }}{{ formatInt(homeData.stats.totalSavingsPool || 21400, app.locale) }}</strong>
            <span>{{ app.t('statSavingsPool') }}</span>
          </div>
        </div>
      </div>

      <!-- Right Spotlight Radar Hit -->
      <article v-if="homeData.dealOfTheMoment" class="bb-spotlight">
        <div class="bb-spotlight__head">
          <span class="vd-badge vd-badge--top">{{ app.t('spotlightLabel') }}</span>
          <span class="bb-score" :title="app.t('dealScoreTooltip')">
            {{ app.t('dealScoreLabel') }} {{ homeData.dealOfTheMoment.dealScore }}
          </span>
        </div>

        <RouterLink
          :to="`/${app.locale}/product/${homeData.dealOfTheMoment.slug}`"
          class="bb-spotlight__stage"
        >
          <span class="vd-sr">{{ app.locText(homeData.dealOfTheMoment.name) }}</span>
          <AsyncPhoto
            :src="homeData.dealOfTheMoment.image"
            :alt="app.locText(homeData.dealOfTheMoment.name)"
            loading="eager"
          />
          <div class="vd-card__badges" style="top:12px;left:12px">
            <span class="vd-badge vd-badge--deal vd-badge--lg">
              −{{ homeData.dealOfTheMoment.discountPct }}%
            </span>
          </div>
        </RouterLink>

        <div class="vd-stack" style="gap:4px">
          <span class="vd-card__brand">{{ homeData.dealOfTheMoment.brandName }}</span>
          <RouterLink
            :to="`/${app.locale}/product/${homeData.dealOfTheMoment.slug}`"
            style="font:800 26px/1.05 var(--font-display);text-decoration:none;text-transform:uppercase"
          >
            {{ app.locText(homeData.dealOfTheMoment.name) }}
          </RouterLink>
        </div>

        <div class="vd-card__spark">
          <div class="vd-price vd-price--xl">
            <span class="vd-price__now">{{ formatCAD(homeData.dealOfTheMoment.bestPrice, app.locale) }}</span>
            <span class="vd-price__was">{{ formatCAD(homeData.dealOfTheMoment.regularPrice, app.locale) }}</span>
          </div>
          <SparklineSvg :points="homeData.dealOfTheMoment.sparkline" :width="96" :height="30" />
        </div>

        <div class="vd-row" style="gap:8px;margin-top:auto">
          <RouterLink
            :to="`/${app.locale}/product/${homeData.dealOfTheMoment.slug}`"
            class="vd-btn vd-btn--primary"
            style="flex:1"
          >
            {{ app.t('seeTheDeal') }} →
          </RouterLink>
          <button
            type="button"
            class="vd-btn vd-btn--secondary"
            @click="app.toggleCompare(homeData.dealOfTheMoment.slug)"
          >
            {{ app.compareSlugs.includes(homeData.dealOfTheMoment.slug) ? '✓' : '+' }} {{ app.t('compareBtn') }}
          </button>
          <button
            type="button"
            class="vd-btn vd-btn--secondary"
            @click="app.addToBuild(homeData.dealOfTheMoment.slug)"
          >
            + {{ app.t('navBuilder').split(' ')[0] }}
          </button>
        </div>
      </article>
    </section>

    <!-- Instant Live Deals Radar Explorer (No-reload inline discipline filter + sort!) -->
    <section class="vd-section">
      <div class="vd-section-head">
        <div class="vd-stack" style="gap:4px">
          <span class="vd-eyebrow">{{ app.t('heroBadgeLive') }}</span>
          <h2 class="vd-heading">{{ app.t('liveExplorerTitle') }}</h2>
          <span class="vd-muted" style="font-size:14.5px">{{ app.t('liveExplorerSub') }}</span>
        </div>

        <div class="vd-toggle" role="group" :aria-label="app.t('sortLabel')">
          <button type="button" :aria-pressed="radarSort === 'score'" @click="radarSort = 'score'">
            {{ app.t('dealScoreLabel') }}
          </button>
          <button type="button" :aria-pressed="radarSort === 'discount'" @click="radarSort = 'discount'">
            % OFF
          </button>
          <button type="button" :aria-pressed="radarSort === 'drop'" @click="radarSort = 'drop'">
            $ DROP
          </button>
          <button type="button" :aria-pressed="radarSort === 'price'" @click="radarSort = 'price'">
            LOW $
          </button>
        </div>
      </div>

      <!-- Instant Discipline Filter Pills -->
      <div class="vd-row" style="gap:8px">
        <button
          type="button"
          class="vd-chip"
          :aria-pressed="activeDiscipline === 'all'"
          @click="activeDiscipline = 'all'"
        >
          {{ app.t('allDisciplines') }} <b>{{ homeData.allCatalogPreview.length }}</b>
        </button>
        <button
          v-for="cat in visibleRadarCategories"
          :key="cat.slug"
          type="button"
          class="vd-chip"
          :aria-pressed="activeDiscipline === cat.slug"
          @click="activeDiscipline = cat.slug"
        >
          {{ app.locText(cat.name) }} <b>{{ cat.dealCount }}</b>
        </button>
      </div>

      <div class="vd-grid-4">
        <ProductCard
          v-for="item in radarItems"
          :key="item.slug"
          :product="item"
          :meta-mode="radarSort === 'drop' ? 'week' : 'shops'"
        />
      </div>

      <div style="display:flex;justify-content:center;padding-top:4px">
        <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--secondary">
          {{ app.t('megaAllDeals') }}
        </RouterLink>
      </div>
    </section>

    <!-- Discipline Quick Cards -->
    <section class="vd-section" style="padding-top:0">
      <div class="vd-section-head">
        <h2 class="vd-heading">{{ app.t('browseDeals') }}</h2>
        <RouterLink class="vd-link" :to="`/${app.locale}/shops`">
          {{ app.t('footerAllShops') }} →
        </RouterLink>
      </div>
      <div class="bb-disc-grid">
        <RouterLink
          v-for="cat in homeData.browseCategories"
          :key="cat.slug"
          class="bb-disc"
          :to="`/${app.locale}/category/${cat.slug}`"
        >
          <span class="bb-disc__icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path v-if="cat.sprite === 'outerwear'" d="M6 3 2 7l3 2 1-1v13h12V8l1 1 3-2-4-4h-3l-3 4-3-4H6zM12 7v14" />
              <path v-else-if="cat.sprite === 'footwear'" d="M3 16c0 1.7 1.3 3 3 3h13a2 2 0 0 0 2-2v-1c0-1.1-.9-2-2-2h-3l-4-6-3 2-1-2H5l-2 8z" />
              <path v-else-if="cat.sprite === 'bottoms'" d="M6 3h12l1 18h-5l-2-10-2 10H5L6 3z" />
              <path v-else-if="cat.sprite === 'bags'" d="M6 8h12l1 13H5L6 8zm3 0V6a3 3 0 0 1 6 0v2" />
              <path v-else-if="cat.sprite === 'activewear'" d="M13 4a2 2 0 1 0 0 .01M6 12l4-3 3 2 3-3 2 2-4 4 2 6h-3l-2-5-3 5H5l3-6-2-2z" />
              <path v-else d="M6 3 2 7l3 2 1-1v13h12V8l1 1 3-2-4-4h-3a3 3 0 0 1-6 0H6z" />
            </svg>
          </span>
          <strong>{{ app.locText(cat.name) }}</strong>
          <span class="bb-disc__count">{{ app.t('dealsUnit', { n: cat.dealCount }) }}</span>
        </RouterLink>
      </div>
    </section>

    <!-- Biggest Price Drops This Week Band -->
    <div class="vd-band">
      <section class="vd-section">
        <div class="vd-section-head">
          <div class="vd-stack" style="gap:4px">
            <span class="vd-eyebrow">{{ app.t('priceHistoryEyebrow') }}</span>
            <h2 class="vd-heading">{{ app.t('weeklyDropsTitle') }}</h2>
            <span class="vd-muted" style="font-size:14.5px">{{ app.t('weeklyDropsSub') }}</span>
          </div>
          <RouterLink class="vd-link" :to="`/${app.locale}/todays-drops`">
            {{ app.t('seeAllTodaysDrops') }}
          </RouterLink>
        </div>

        <div class="vd-grid-4">
          <ProductCard
            v-for="item in homeData.weeklyBigDrops"
            :key="item.slug"
            :product="item"
            meta-mode="week"
          />
        </div>
      </section>
    </div>

    <!-- Brand Marquee -->
    <BrandMarquee :brands="homeData.marqueeBrands" />

    <!-- All Local Vendors for the Active Language / Country -->
    <LocalVendorsSection v-if="homeData.localShops?.length" :shops="homeData.localShops" />

    <!-- Dark Telemetry Newsletter -->
    <NewsletterBand />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { formatCAD, formatInt } from '../i18n/messages.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildSiteNavigationJsonLd,
  buildItemListJsonLd,
} from '../utils/seo.js';
import { getFeaturedTopicHubs } from '../config/seoTopicCopy.js';
import BrandMarquee from '../components/BrandMarquee.vue';
import LocalVendorsSection from '../components/LocalVendorsSection.vue';
import ProductCard from '../components/ProductCard.vue';
import SparklineSvg from '../components/SparklineSvg.vue';
import NewsletterBand from '../components/NewsletterBand.vue';
import AsyncPhoto from '../components/AsyncPhoto.vue';

const props = defineProps({
  backgroundPreview: { type: Boolean, default: false },
});

const app = useAppStore();
const router = useRouter();

const homeData = ref(null);
const heroQuery = ref('');
const activeDiscipline = ref('all');
const radarSort = ref('score');
const quickTags = ['Outerwear', 'Hoodies', 'Sneakers', 'Selvedge Denim', 'Merino Wool', 'Boots'];

async function loadHome() {
  await app.runPageLoad(async () => {
    homeData.value = await app.refreshBootstrap();
  });
}

onMounted(() => {
  loadHome();
});

watch(
  () => [homeData.value, app.locale],
  () => {
    if (props.backgroundPreview || !homeData.value) return;
    const loc = app.locale;
    const canonicalUrl = `${SITE_ORIGIN}/${loc}`;
    const title = app.t('seoHomeTitle');
    const description = app.t('seoHomeDesc');
    const coreHubLinks = [
      { name: app.t('allDeals'), url: `/${loc}/deals` },
      { name: app.t('navTodaysDrops'), url: `/${loc}/todays-drops` },
      { name: app.t('footerOuterwear'), url: `/${loc}/category/outerwear` },
      { name: app.t('footerFootwear'), url: `/${loc}/category/footwear` },
      { name: app.t('navBrands'), url: `/${loc}/brands` },
      { name: app.t('navShops'), url: `/${loc}/shops` },
      { name: app.t('navBuilder'), url: `/${loc}/builder` },
      { name: app.t('compareTitle'), url: `/${loc}/compare` },
    ];
    const topDeals = (homeData.value.allCatalogPreview || []).slice(0, 12).map((p) => {
      const rawName = app.locText(p.name);
      const fullName =
        p.brandName && !rawName.toLowerCase().startsWith(p.brandName.toLowerCase())
          ? `${p.brandName} ${rawName}`
          : rawName;
      return {
        name: fullName,
        url: `/${loc}/product/${p.slug}`,
      };
    });
    const crumbs = buildBreadcrumbJsonLd(
      [{ name: 'Best Clothing Deals', url: `/${loc}` }],
      canonicalUrl
    );
    const dealsList = buildItemListJsonLd({
      id: `${canonicalUrl}#featured-deals`,
      name: app.t('liveExplorerTitle'),
      items: topDeals.length ? topDeals : coreHubLinks,
    });
    const spotlightImage =
      typeof homeData.value.dealOfTheMoment?.image === 'string' &&
      homeData.value.dealOfTheMoment.image.startsWith('/images/')
        ? homeData.value.dealOfTheMoment.image
        : undefined;
    const webPage = buildWebPageJsonLd({
      type: 'CollectionPage',
      name: title,
      description,
      path: `/${loc}`,
      locale: loc,
      image: spotlightImage,
      breadcrumbId: crumbs['@id'],
      mainEntityId: dealsList['@id'],
    });
    const topicHubs = getFeaturedTopicHubs(loc).map((h) => ({ name: h.label, url: h.to }));
    applySeo({
      title,
      description,
      path: `/${loc}`,
      locale: loc,
      image: spotlightImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          webPage,
          buildSiteNavigationJsonLd(loc, [...coreHubLinks, ...topicHubs]),
          dealsList,
          crumbs,
        ],
      },
    });
  },
  { flush: 'post' }
);

watch(
  () => app.locale,
  () => {
    activeDiscipline.value = 'all';
    loadHome();
  }
);

const visibleRadarCategories = computed(() =>
  (homeData.value?.categories || []).filter((c) => c.dealCount > 0)
);

const radarItems = computed(() => {
  if (!homeData.value?.allCatalogPreview) return [];
  let list = homeData.value.allCatalogPreview;
  if (activeDiscipline.value !== 'all') {
    list = list.filter((p) => p.categorySlug === activeDiscipline.value);
  }
  return [...list]
    .sort((a, b) => {
      if (radarSort.value === 'discount') return b.discountPct - a.discountPct;
      if (radarSort.value === 'drop') return b.weeklyDropDollars - a.weeklyDropDollars;
      if (radarSort.value === 'price') return a.bestPrice - b.bestPrice;
      return (b.dealScore || 0) - (a.dealScore || 0);
    })
    .slice(0, 8);
});

function submitHeroSearch() {
  const q = heroQuery.value.trim();
  if (!q) {
    router.push(`/${app.locale}/deals`);
  } else {
    router.push({ path: `/${app.locale}/search`, query: { q } });
  }
}

function searchTag(tag) {
  router.push({ path: `/${app.locale}/search`, query: { q: tag } });
}
</script>
