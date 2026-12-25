<template>
  <div class="vd-util" role="group" aria-label="Market, language and theme">
    <span class="vd-util__tagline">{{ app.t('utilTagline') }}</span>

    <div class="vd-util__set">
      <span class="vd-market">
        <svg width="22" height="11" viewBox="0 0 9600 4800" aria-hidden="true">
          <path
            fill="#d52b1e"
            d="m0 0h2400l99 99h4602l99-99h2400v4800h-2400l-99-99h-4602l-99 99H0z"
          />
          <path
            fill="#fff"
            d="m2400 0h4800v4800h-4800zm2490 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z"
          />
        </svg>
        {{ app.t('cadLabel') }}
      </span>

      <span class="vd-util__sep" aria-hidden="true"></span>

      <div class="vd-toggle" role="group" aria-label="Language">
        <button
          type="button"
          :aria-pressed="app.locale === 'fr-ca'"
          @click="switchLocale('fr-ca')"
        >
          FR
        </button>
        <button
          type="button"
          :aria-pressed="app.locale === 'en-ca'"
          @click="switchLocale('en-ca')"
        >
          EN
        </button>
      </div>

      <span class="vd-util__sep" aria-hidden="true"></span>

      <button
        type="button"
        class="vd-util__theme"
        :aria-label="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
        :title="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
        @click="app.toggleTheme()"
      >
        <svg
          v-if="app.theme !== 'dark'"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
        <svg
          v-else
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';

const app = useAppStore();
const route = useRoute();
const router = useRouter();

function switchLocale(nextLocale) {
  if (app.locale === nextLocale) return;
  app.setLocale(nextLocale);
  const pathRest = route.fullPath.replace(/^\/(en-ca|fr-ca)/i, '');
  router.push(`/${nextLocale}${pathRest}`);
}
</script>
