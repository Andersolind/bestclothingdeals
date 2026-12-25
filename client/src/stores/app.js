import { defineStore } from 'pinia';
import { ref, computed, nextTick } from 'vue';
import { MESSAGES } from '../i18n/messages.js';
import { api } from '../services/api.js';
import { getMarket, isSupportedLocale } from '../config/markets.js';

function waitForDocumentLoaded(timeoutMs = 2500) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (document.readyState === 'complete') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;

    const done = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('load', done);
      document.removeEventListener('DOMContentLoaded', onDomReady);
      if (timer) clearTimeout(timer);
      resolve();
    };

    const onDomReady = () => {
      if (document.readyState === 'complete') {
        done();
      } else if (!timer) {
        timer = setTimeout(done, timeoutMs);
      }
    };

    window.addEventListener('load', done, { once: true });
    if (document.readyState === 'interactive') {
      onDomReady();
    } else {
      document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
      timer = setTimeout(done, timeoutMs + 2500);
    }
  });
}

function waitForDomPaint() {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fallback = setTimeout(done, 80);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        clearTimeout(fallback);
        done();
      });
    });
  });
}

export const PROVINCE_TAXES = {
  ON: { label: 'ON (13%)', rate: 0.13 },
  QC: { label: 'QC (14.975%)', rate: 0.14975 },
  BC: { label: 'BC (12%)', rate: 0.12 },
  AB: { label: 'AB (5%)', rate: 0.05 },
  NS: { label: 'NS (14%)', rate: 0.14 },
  MB: { label: 'MB (12%)', rate: 0.12 },
  SK: { label: 'SK (11%)', rate: 0.11 },
  NB: { label: 'NB (15%)', rate: 0.15 },
};

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const useAppStore = defineStore('app', () => {
  const locale = ref('en-ca');
  const theme = ref(
    (typeof window !== 'undefined' && localStorage.getItem('bcd-theme-v1') === 'light')
      ? 'light'
      : 'dark'
  );
  const province = ref(
    (typeof window !== 'undefined' && localStorage.getItem('bcd-province')) || 'ON'
  );
  const categories = ref([]);
  const tickerDrops = ref([]);
  const catalogIndex = ref([]);
  const localShops = ref([]);
  const alertsCount = ref(0);
  const triggeredAlertsCount = ref(0);
  const followedBrands = ref([]);
  const savedSlugs = ref([]);
  const user = ref(null);
  const authLoaded = ref(false);
  const mailerProvider = ref('preview');
  const mailerStatus = ref(null);
  const smsProvider = ref('preview');
  const compareSlugs = ref(
    typeof window !== 'undefined' ? readJsonStorage('bcd-compare', []) : []
  );
  const buildKit = ref(
    typeof window !== 'undefined' ? readJsonStorage('bcd-outfit-kit', []) : []
  );
  const commandOpen = ref(false);
  const stats = ref({
    dealsCount: 0,
    totalProducts: 0,
    shopsCount: 26,
    totalShopsAllCountries: 74,
    countriesCount: 5,
    avgDiscount: 35,
    totalOffers: 0,
    totalSavingsPool: 0,
  });
  const toastMessage = ref('');
  let toastTimer = null;

  // Page loading spinner state (covers initial DOM load + every SPA route transition)
  const pageLoading = ref(true);
  const bootLoaderActive = ref(
    typeof document !== 'undefined' && Boolean(document.getElementById('bcd-boot-loader'))
  );
  const bootstrapLoaded = ref(false);
  const lastHomeData = ref(null);
  let bootstrapPromise = null;
  let bootstrapLocale = '';
  let authPromise = null;

  let loadToken = 1;
  let navigationSettled = false;
  let safetyTimer = null;
  const tasksByToken = new Map([[1, 0]]);

  function clearSafetyTimer() {
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  }

  function armSafetyTimer(token) {
    clearSafetyTimer();
    safetyTimer = setTimeout(() => {
      if (token !== loadToken) return;
      tasksByToken.set(token, 0);
      navigationSettled = true;
      pageLoading.value = false;
      if (bootLoaderActive.value) dismissBootLoader();
    }, 12_000);
  }

  function dismissBootLoader() {
    if (typeof document === 'undefined') {
      bootLoaderActive.value = false;
      return;
    }
    const el = document.getElementById('bcd-boot-loader');
    bootLoaderActive.value = false;
    if (!el) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      el.remove();
      return;
    }

    el.classList.add('is-hiding');
    el.setAttribute('aria-hidden', 'true');
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      el.remove();
    };
    el.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 220);
  }

  function syncBootLoaderLabel() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('bcd-boot-loader');
    if (!el) return;
    const labelText = t('loadingPage');
    el.setAttribute('aria-label', labelText);
    const lbl = el.querySelector('.bb-page-loader__label');
    if (lbl) lbl.textContent = labelText;
  }

  function beginPageLoad({ isInitial = false } = {}) {
    if (isInitial && !navigationSettled) {
      // Reuse initial token (1) so boot tasks registered before router guards stay attached
      pageLoading.value = true;
      if (!safetyTimer) armSafetyTimer(loadToken);
      return loadToken;
    }
    loadToken += 1;
    tasksByToken.set(loadToken, 0);
    navigationSettled = false;
    pageLoading.value = true;
    armSafetyTimer(loadToken);
    return loadToken;
  }

  async function maybeFinishPageLoad(token) {
    if (token !== loadToken) return;
    if (!navigationSettled || (tasksByToken.get(token) || 0) > 0) return;

    // On initial document boot, wait until the browser DOM is fully loaded
    if (bootLoaderActive.value) {
      await waitForDocumentLoaded();
      if (token !== loadToken || !navigationSettled || (tasksByToken.get(token) || 0) > 0) return;
    }

    // Wait for Vue to commit all reactive DOM updates and for browser paint
    await nextTick();
    if (token !== loadToken || !navigationSettled || (tasksByToken.get(token) || 0) > 0) return;

    await waitForDomPaint();
    if (token !== loadToken || !navigationSettled || (tasksByToken.get(token) || 0) > 0) return;

    clearSafetyTimer();
    tasksByToken.delete(token);
    pageLoading.value = false;
    if (bootLoaderActive.value) {
      dismissBootLoader();
    }
  }

  async function markNavigationSettled(token) {
    // Allow mounted/updated views to run setup(), immediate watchers, and onMounted()
    await nextTick();
    await nextTick();
    if (token !== loadToken) return;
    navigationSettled = true;
    await maybeFinishPageLoad(token);
  }

  async function runPageLoad(fn) {
    if (!pageLoading.value) {
      loadToken += 1;
      tasksByToken.set(loadToken, 0);
      navigationSettled = true;
      pageLoading.value = true;
      armSafetyTimer(loadToken);
    }
    const token = loadToken;
    tasksByToken.set(token, (tasksByToken.get(token) || 0) + 1);
    try {
      return await fn();
    } finally {
      await nextTick();
      const remaining = Math.max(0, (tasksByToken.get(token) || 1) - 1);
      tasksByToken.set(token, remaining);
      if (token === loadToken && remaining === 0 && navigationSettled) {
        maybeFinishPageLoad(token);
      }
    }
  }

  const market = computed(() => getMarket(locale.value));
  const lang = computed(() => market.value.lang);
  const country = computed(() => market.value.country);
  const currency = computed(() => market.value.currency);
  const regionOptions = computed(() => market.value.regions || PROVINCE_TAXES);
  const taxRate = computed(() => {
    const regions = regionOptions.value;
    if (regions[province.value]) return regions[province.value].rate;
    const def = market.value.defaultRegion;
    return regions[def]?.rate ?? 0.13;
  });

  function applyTheme(next) {
    theme.value = next === 'light' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme.value;
      const metaTheme = document.head.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', theme.value === 'light' ? '#f6f5f1' : '#08090d');
      }
      try {
        localStorage.setItem('bcd-theme-v1', theme.value);
      } catch (_e) {}
    }
  }

  function toggleTheme() {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark');
  }

  function setProvince(next) {
    const regions = regionOptions.value;
    province.value = regions[next] ? next : market.value.defaultRegion;
    try {
      localStorage.setItem('bcd-province', province.value);
    } catch (_e) {}
  }

  function setLocale(next) {
    const normalized = isSupportedLocale(next) ? String(next).toLowerCase() : 'en-ca';
    const prevCountry = getMarket(locale.value).country;
    locale.value = normalized;
    const nextMarket = getMarket(normalized);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextMarket.hreflang;
    }
    // Reset selected tax region if switching to a different country
    if (nextMarket.country !== prevCountry || !nextMarket.regions[province.value]) {
      province.value = nextMarket.defaultRegion;
    }
    syncBootLoaderLabel();
  }

  function t(key, vars = {}) {
    const dict = MESSAGES[locale.value] || MESSAGES['en-ca'];
    let text = dict[key] ?? MESSAGES['en-ca'][key] ?? key;
    Object.entries(vars).forEach(([k, v]) => {
      text = text.replaceAll(`{${k}}`, String(v));
    });
    return text;
  }

  function locText(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[lang.value] || obj.en || '';
  }

  function showToast(msg) {
    toastMessage.value = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMessage.value = '';
    }, 3200);
  }

  function persistCompare() {
    try {
      localStorage.setItem('bcd-compare', JSON.stringify(compareSlugs.value));
    } catch (_e) {}
  }

  function toggleCompare(slug) {
    const idx = compareSlugs.value.indexOf(slug);
    if (idx >= 0) {
      compareSlugs.value.splice(idx, 1);
      persistCompare();
      return false;
    }
    if (compareSlugs.value.length >= 4) {
      showToast(t('compareMaxToast'));
      return false;
    }
    compareSlugs.value.push(slug);
    persistCompare();
    showToast(t('addedToCompareToast'));
    return true;
  }

  function clearCompare() {
    compareSlugs.value = [];
    persistCompare();
  }

  async function toggleSaved(slug) {
    const res = await api.toggleSaved(slug);
    savedSlugs.value = res.savedSlugs || [];
    showToast(res.saved ? t('savedBtn') : t('removedFromWardrobeToast'));
    return res.saved;
  }

  function persistBuildKit() {
    try {
      localStorage.setItem('bcd-outfit-kit', JSON.stringify(buildKit.value));
    } catch (_e) {}
  }

  function addToBuild(slug) {
    const existing = buildKit.value.find((i) => i.slug === slug);
    if (existing) {
      existing.qty += 1;
    } else {
      buildKit.value.push({ slug, qty: 1 });
    }
    persistBuildKit();
    showToast(t('inBuild'));
  }

  function setBuildQty(slug, qty) {
    if (qty <= 0) {
      buildKit.value = buildKit.value.filter((i) => i.slug !== slug);
    } else {
      const found = buildKit.value.find((i) => i.slug === slug);
      if (found) found.qty = qty;
    }
    persistBuildKit();
  }

  function loadBuildPreset(slugs) {
    buildKit.value = slugs.map((slug) => ({ slug, qty: 1 }));
    persistBuildKit();
  }

  async function refreshBootstrap({ force = false } = {}) {
    const reqLocale = locale.value;
    if (!force && bootstrapPromise && bootstrapLocale === reqLocale) {
      return bootstrapPromise;
    }
    bootstrapLocale = reqLocale;
    const p = (async () => {
      try {
        const data = await api.getHome(reqLocale);
        if (locale.value !== reqLocale) return data;
        categories.value = data.categories || [];
        tickerDrops.value = data.tickerDrops || [];
        catalogIndex.value = data.allCatalogPreview || [];
        localShops.value = data.localShops || [];
        stats.value = data.stats || stats.value;
        alertsCount.value = data.alertsCount || 0;
        triggeredAlertsCount.value = data.triggeredAlertsCount || 0;
        followedBrands.value = data.followedBrands || [];
        savedSlugs.value = data.savedSlugs || [];
        if (!buildKit.value.length && Array.isArray(data.allCatalogPreview) && data.allCatalogPreview.length >= 3) {
          buildKit.value = data.allCatalogPreview.slice(0, 3).map((p) => ({ slug: p.slug, qty: 1 }));
        }
        lastHomeData.value = data;
        bootstrapLoaded.value = true;
        return data;
      } catch (_e) {
        return null;
      } finally {
        if (bootstrapPromise === p) {
          bootstrapPromise = null;
        }
      }
    })();
    bootstrapPromise = p;
    return p;
  }

  async function fetchCurrentUser({ force = false } = {}) {
    if (!force && authLoaded.value) {
      return user.value;
    }
    if (!force && authPromise) {
      return authPromise;
    }
    const p = (async () => {
      try {
        const res = await api.authMe();
        user.value = res?.authenticated ? res.user : null;
        if (res?.mailerProvider) mailerProvider.value = res.mailerProvider;
        if (res?.mailerStatus) mailerStatus.value = res.mailerStatus;
        if (res?.smsProvider) smsProvider.value = res.smsProvider;
      } catch {
        user.value = null;
      } finally {
        authLoaded.value = true;
        if (authPromise === p) {
          authPromise = null;
        }
      }
      return user.value;
    })();
    authPromise = p;
    return p;
  }

  function setAuthUser(nextUser, provider = null, sms = null, status = null) {
    user.value = nextUser || null;
    authLoaded.value = true;
    if (provider) mailerProvider.value = provider;
    if (sms) smsProvider.value = sms;
    if (status) mailerStatus.value = status;
  }

  async function logout() {
    try {
      await api.authLogout();
    } catch (_e) {}
    user.value = null;
    showToast(t('authSignedOutNotice'));
  }

  async function ensureBootstrap() {
    if (bootstrapLoaded.value && bootstrapLocale === locale.value && lastHomeData.value) {
      return lastHomeData.value;
    }
    return refreshBootstrap();
  }

  return {
    locale,
    market,
    lang,
    country,
    currency,
    regionOptions,
    theme,
    province,
    taxRate,
    categories,
    tickerDrops,
    catalogIndex,
    localShops,
    alertsCount,
    triggeredAlertsCount,
    followedBrands,
    savedSlugs,
    user,
    authLoaded,
    mailerProvider,
    mailerStatus,
    smsProvider,
    compareSlugs,
    buildKit,
    commandOpen,
    stats,
    toastMessage,
    pageLoading,
    bootLoaderActive,
    bootstrapLoaded,
    beginPageLoad,
    markNavigationSettled,
    runPageLoad,
    applyTheme,
    toggleTheme,
    setProvince,
    setLocale,
    t,
    locText,
    showToast,
    toggleCompare,
    clearCompare,
    toggleSaved,
    addToBuild,
    setBuildQty,
    loadBuildPreset,
    refreshBootstrap,
    ensureBootstrap,
    fetchCurrentUser,
    setAuthUser,
    logout,
  };
});
