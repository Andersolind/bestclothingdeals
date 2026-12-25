<template>
  <a class="vd-skip" href="#contenu">{{ app.t('skipToContent') }}</a>

  <!-- Full store behind the auth gate (20% translucent & non-interactive while signed out) -->
  <div
    class="bb-gate-backdrop"
    :class="{ 'is-locked': showAuthGateOverlay }"
    :inert="showAuthGateOverlay ? '' : undefined"
    :aria-hidden="showAuthGateOverlay ? 'true' : undefined"
    data-gate-backdrop
  >
    <LiveTicker />
    <SiteHeader />

    <component
      :is="showAuthGateOverlay ? 'div' : 'main'"
      :id="showAuthGateOverlay ? undefined : 'contenu'"
      :tabindex="showAuthGateOverlay ? undefined : -1"
      :aria-busy="!showAuthGateOverlay && app.pageLoading ? 'true' : undefined"
    >
      <HomeView v-if="!app.user && !isMailingTokenBypass" :background-preview="true" />
      <RouterView v-else />
    </component>

    <SiteFooter />
    <CompareDock v-if="!showAuthGateOverlay" />
  </div>

  <!-- Full-viewport Login Gate overlay shown whenever the user is not signed in -->
  <div
    v-if="showAuthGateOverlay"
    class="bb-auth-gate"
    data-auth-gate
  >
    <main
      id="contenu"
      tabindex="-1"
      class="bb-auth-gate__shell"
      :aria-busy="app.pageLoading ? 'true' : undefined"
    >
      <AuthView :gated="true" />
    </main>
  </div>

  <CommandPalette />
  <PageLoader />

  <div v-if="app.toastMessage" class="vd-toast" role="status" aria-live="polite">
    {{ app.toastMessage }}
  </div>
</template>

<script setup>
import { computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from './stores/app.js';
import { isSupportedLocale, getMarket } from './config/markets.js';
import {
  applySeo,
  SITE_ORIGIN,
  INDEX_ROBOTS,
  NOINDEX_ROBOTS,
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  buildSiteNavigationJsonLd,
  buildItemListJsonLd,
} from './utils/seo.js';
import LiveTicker from './components/LiveTicker.vue';
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import CompareDock from './components/CompareDock.vue';
import CommandPalette from './components/CommandPalette.vue';
import PageLoader from './components/PageLoader.vue';
import AuthView from './views/AuthView.vue';
import HomeView from './views/HomeView.vue';

const route = useRoute();
const router = useRouter();
const app = useAppStore();

const isMailingTokenBypass = computed(
  () =>
    route.name === 'mailing-list' &&
    Boolean(String(route.query.unsubscribe || route.query.token || '').trim())
);
const showAuthGateOverlay = computed(
  () => app.authLoaded && !app.user && !isMailingTokenBypass.value
);

watch(
  showAuthGateOverlay,
  (locked) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('is-auth-gated', locked);
    }
    if (locked) {
      app.commandOpen = false;
      if (route.name && route.name !== 'signin' && !isMailingTokenBypass.value) {
        const loc = String(route.params.locale || app.locale || 'en-ca').toLowerCase();
        router.replace(`/${loc}/signin`);
      }
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('is-auth-gated');
  }
});

const NOINDEX_ROUTES = new Set(['search', 'saved', 'alerts', 'signin', 'admin', 'mailing-list']);

function applyRouteDefaultSeo() {
  const rawLoc = String(route.params.locale || 'en-ca').toLowerCase();
  const loc = isSupportedLocale(rawLoc) ? rawLoc : 'en-ca';
  const name = String(route.name || 'home');
  const robots = NOINDEX_ROUTES.has(name) ? NOINDEX_ROBOTS : INDEX_ROBOTS;

  const routeMeta = {
    home: { title: app.t('seoHomeTitle'), description: app.t('seoHomeDesc') },
    deals: { title: app.t('seoDealsTitle'), description: app.t('seoDealsDesc') },
    'todays-drops': { title: app.t('seoTodaysDropsTitle'), description: app.t('seoTodaysDropsDesc') },
    search: { title: app.t('seoSearchTitle'), description: app.t('seoSearchDesc') },
    category: { title: app.t('seoCategoryTitle'), description: app.t('seoCategoryDesc') },
    product: { title: app.t('seoProductTitle'), description: app.t('seoProductDesc') },
    brands: { title: app.t('seoBrandsTitle'), description: app.t('seoBrandsDesc') },
    'brand-detail': { title: app.t('seoBrandDetailTitle'), description: app.t('seoBrandDetailDesc') },
    shops: { title: app.t('seoShopsTitle'), description: app.t('seoShopsDesc') },
    'shop-detail': { title: app.t('seoShopDetailTitle'), description: app.t('seoShopDetailDesc') },
    builder: { title: app.t('seoBuilderTitle'), description: app.t('seoBuilderDesc') },
    compare: { title: app.t('seoCompareTitle'), description: app.t('seoCompareDesc') },
    alerts: { title: app.t('seoAlertsTitle'), description: app.t('seoAlertsDesc') },
    saved: { title: app.t('seoSavedTitle'), description: app.t('seoSavedDesc') },
    signin: { title: app.t('seoSignInTitle'), description: app.t('seoSignInDesc') },
    admin: { title: app.t('seoAdminTitle'), description: app.t('seoAdminDesc') },
    'mailing-list': { title: app.t('seoMailingListTitle'), description: app.t('seoMailingListDesc') },
    about: { title: app.t('seoAboutTitle'), description: app.t('seoAboutDesc') },
    faq: { title: app.t('seoFaqTitle'), description: app.t('seoFaqDesc') },
  };

  const selected = routeMeta[name] || routeMeta.home;
  const canonicalUrl = `${SITE_ORIGIN}/${loc}`;
  let jsonLd = null;

  if (name === 'home') {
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
    const crumbs = buildBreadcrumbJsonLd(
      [{ name: 'Best Clothing Deals', url: `/${loc}` }],
      canonicalUrl
    );
    const hubsList = buildItemListJsonLd({
      id: `${canonicalUrl}#featured-links`,
      name: app.t('browseDeals'),
      items: coreHubLinks,
    });
    const webPage = buildWebPageJsonLd({
      type: 'CollectionPage',
      name: selected.title,
      description: selected.description,
      path: `/${loc}`,
      locale: loc,
      breadcrumbId: crumbs['@id'],
      mainEntityId: hubsList['@id'],
    });
    jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        webPage,
        buildSiteNavigationJsonLd(loc, coreHubLinks),
        hubsList,
        crumbs,
      ],
    };
  }

  applySeo({
    title: selected.title,
    description: selected.description,
    path: route.path,
    locale: loc,
    robots,
    jsonLd,
  });
}

watch(
  () => route.params.locale,
  (loc) => {
    if (isSupportedLocale(loc)) {
      const prevCountry = app.country;
      app.setLocale(loc);
      if (getMarket(loc).country !== prevCountry) {
        app.runPageLoad(() => app.refreshBootstrap());
      }
    }
  },
  { immediate: true }
);

watch(
  () => [route.fullPath, app.locale],
  () => {
    applyRouteDefaultSeo();
  },
  { immediate: true }
);

onMounted(() => {
  app.applyTheme(app.theme);
  app.runPageLoad(() => Promise.all([app.fetchCurrentUser(), app.refreshBootstrap()]));
});
</script>
