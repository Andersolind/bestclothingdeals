<template>
  <header class="bb-header">
    <BrandLogo />

    <nav class="bb-nav" aria-label="Primary navigation">
      <button
        type="button"
        class="bb-nav__link"
        :aria-expanded="megaOpen"
        @click="megaOpen = !megaOpen"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        {{ app.t('navCategories') }}
      </button>

      <RouterLink class="bb-nav__link" :to="`/${app.locale}/todays-drops`" @click="megaOpen = false">
        {{ app.t('navTodaysDrops') }}
      </RouterLink>

      <RouterLink class="bb-nav__link" :to="`/${app.locale}/builder`" @click="megaOpen = false">
        {{ app.t('navBuilder') }}
        <span v-if="app.buildKit.length" class="bb-nav__pill">{{ app.buildKit.length }}</span>
      </RouterLink>

      <RouterLink class="bb-nav__link" :to="`/${app.locale}/brands`" @click="megaOpen = false">
        {{ app.t('navBrands') }}
      </RouterLink>

      <RouterLink class="bb-nav__link" :to="`/${app.locale}/shops`" @click="megaOpen = false">
        {{ app.t('navShops') }}
      </RouterLink>

      <RouterLink class="bb-nav__link" :to="`/${app.locale}/mailing-list`" rel="nofollow" data-nav-newsletter @click="megaOpen = false">
        {{ app.t('navNewsletter') }}
      </RouterLink>
    </nav>

    <!-- Command Palette Search Trigger -->
    <button
      type="button"
      class="bb-cmd-trigger"
      @click="app.commandOpen = true"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <span class="bb-cmd-trigger__label">{{ app.t('cmdSearchTrigger') }}</span>
      <kbd aria-hidden="true">Ctrl K</kbd>
    </button>

    <div class="bb-actions">
      <!-- Saved Wardrobe -->
      <RouterLink
        :to="`/${app.locale}/saved`"
        rel="nofollow"
        class="vd-icon-btn bb-act-icon"
        :title="app.t('navWardrobe')"
      >
        <span class="vd-sr">{{ app.t('navWardrobe') }}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
        <span v-if="app.savedSlugs.length" class="vd-bell__dot vd-bell__dot--cyan">{{ app.savedSlugs.length }}</span>
      </RouterLink>

      <!-- Price Alerts -->
      <RouterLink
        :to="`/${app.locale}/alerts`"
        rel="nofollow"
        class="vd-icon-btn bb-act-icon"
        :title="app.t('navAlerts')"
      >
        <span class="vd-sr">{{ app.t('navAlerts') }}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span v-if="app.alertsCount > 0" class="vd-bell__dot">{{ app.alertsCount }}</span>
      </RouterLink>

      <!-- Market / Locale Switcher (CA FR/EN, US, UK, PT, IT) -->
      <div class="vd-toggle bb-locale-toggle" role="group" aria-label="Region and language">
        <button type="button" :aria-pressed="app.locale === 'fr-ca'" title="Canada (Français · CAD)" @click="switchLocale('fr-ca')">FR</button>
        <button type="button" :aria-pressed="app.locale === 'en-ca'" title="Canada (English · CAD)" @click="switchLocale('en-ca')">EN</button>
        <button type="button" :aria-pressed="app.locale === 'en-us'" title="United States (USD)" @click="switchLocale('en-us')">US</button>
        <button type="button" :aria-pressed="app.locale === 'en-gb'" title="United Kingdom (GBP)" @click="switchLocale('en-gb')">UK</button>
        <button type="button" :aria-pressed="app.locale === 'pt-pt'" title="Portugal (EUR · IVA incl.)" @click="switchLocale('pt-pt')">PT</button>
        <button type="button" :aria-pressed="app.locale === 'it-it'" title="Italy (EUR · IVA incl.)" @click="switchLocale('it-it')">IT</button>
      </div>

      <!-- Admin Sign-Up & Email Tracker (visible only to verified ADMIN_EMAILS accounts) -->
      <RouterLink
        v-if="app.user?.isAdmin"
        :to="`/${app.locale}/admin`"
        rel="nofollow"
        class="vd-icon-btn bb-act-icon"
        :title="app.t('adminTitle')"
        data-header-admin
      >
        <span class="vd-sr">{{ app.t('adminTitle') }}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </RouterLink>

      <!-- Sign-In / Account Portal -->
      <RouterLink
        :to="`/${app.locale}/signin`"
        rel="nofollow"
        class="vd-icon-btn bb-act-icon"
        :class="{ 'bb-act-icon--authed': Boolean(app.user) }"
        :title="app.user ? `${app.t('authAccountTitle')} (${app.user.name})` : app.t('authSignInTitle')"
        data-header-signin
      >
        <span class="vd-sr">{{ app.user ? app.t('authAccountTitle') : app.t('authSignInTitle') }}</span>
        <span v-if="app.user" class="bb-user-monogram" aria-hidden="true">
          {{ (app.user.name || app.user.email || 'U').slice(0, 1).toUpperCase() }}
        </span>
        <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </RouterLink>

      <!-- Dark / Light Theme Switcher -->
      <button
        type="button"
        class="vd-icon-btn bb-act-icon"
        :aria-label="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
        :title="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
        @click="app.toggleTheme()"
      >
        <svg v-if="app.theme === 'dark'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
        </svg>
        <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </button>
    </div>

    <!-- 6-Column Categories Mega Menu -->
    <div v-if="megaOpen" class="vd-mega" role="region" aria-label="Categories">
      <div class="vd-section-head">
        <span class="vd-eyebrow">{{ app.t('dealsByCategory') }}</span>
        <RouterLink class="vd-link" :to="`/${app.locale}/deals`" @click="megaOpen = false">
          {{ app.t('megaAllDeals') }}
        </RouterLink>
      </div>
      <div class="vd-mega__grid">
        <div v-for="cat in app.categories.slice(0, 6)" :key="cat.slug" class="vd-mega__col">
          <RouterLink class="vd-mega__title" :to="`/${app.locale}/category/${cat.slug}`" @click="megaOpen = false">
            <span>{{ app.locText(cat.name) }}</span>
            <span class="vd-mega__deals">{{ cat.dealCount }}</span>
          </RouterLink>
          <ul>
            <li v-for="sub in cat.subcategories.filter((s) => s.dealCount > 0)" :key="sub.slug">
              <RouterLink :to="`/${app.locale}/category/${sub.slug}`" @click="megaOpen = false">
                {{ app.locText(sub.name) }}
              </RouterLink>
            </li>
          </ul>
        </div>
      </div>
      <div v-if="app.categories.length > 6" class="vd-row" style="border-top:1px solid var(--line);padding-top:14px">
        <RouterLink
          v-for="cat in app.categories.slice(6)"
          :key="cat.slug"
          :to="`/${app.locale}/category/${cat.slug}`"
          class="vd-chip"
          @click="megaOpen = false"
        >
          {{ app.locText(cat.name) }} <b>{{ cat.dealCount }}</b>
        </RouterLink>
      </div>
    </div>
  </header>

  <div v-if="megaOpen" class="vd-scrim" @click="megaOpen = false"></div>

  <!-- Mobile & Tablet Quick Nav Strip -->
  <nav class="bb-m-nav" aria-label="Mobile quick links">
    <button
      type="button"
      class="bb-nav__link"
      :aria-expanded="megaOpen"
      @click="megaOpen = !megaOpen"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16" />
      </svg>
      {{ app.t('navCategories') }}
    </button>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/deals`">{{ app.t('navExplore') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/todays-drops`">{{ app.t('navTodaysDrops') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/builder`">{{ app.t('navBuilder') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/compare`">{{ app.t('navCompare') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/brands`">{{ app.t('navBrands') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/shops`">{{ app.t('navShops') }}</RouterLink>
    <RouterLink class="bb-nav__link" :to="`/${app.locale}/mailing-list`" rel="nofollow">{{ app.t('navNewsletter') }}</RouterLink>
  </nav>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import BrandLogo from './BrandLogo.vue';

const app = useAppStore();
const route = useRoute();
const router = useRouter();
const megaOpen = ref(false);

watch(() => route.fullPath, () => {
  megaOpen.value = false;
});

function onKeydown(e) {
  if (e.key === 'Escape' && megaOpen.value) {
    megaOpen.value = false;
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

function switchLocale(nextLocale) {
  if (app.locale === nextLocale) return;
  const pathRest = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|\?|#|$)/i.test(route.fullPath)
    ? route.fullPath.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)/i, '')
    : '';
  router.push(`/${nextLocale}${pathRest}`);
}
</script>
