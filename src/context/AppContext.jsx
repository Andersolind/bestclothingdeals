'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { MESSAGES } from '../i18n/messages.js';
import { api } from '../services/api.js';
import { getMarket, isSupportedLocale } from '../config/markets.js';
import { initAnalytics } from '../utils/analytics.js';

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
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const AppContext = createContext(null);

export function AppProvider({ locale: initialLocale = 'en-ca', initialBootstrap = null, children }) {
  const normalizedLocale = isSupportedLocale(initialLocale)
    ? String(initialLocale).toLowerCase()
    : 'en-ca';

  const [locale, setLocaleState] = useState(normalizedLocale);
  const [theme, setThemeState] = useState('dark');
  const [province, setProvinceState] = useState(() => getMarket(normalizedLocale).defaultRegion);

  const [categories, setCategories] = useState(() => initialBootstrap?.categories || []);
  const [tickerDrops, setTickerDrops] = useState(() => initialBootstrap?.tickerDrops || []);
  const [catalogIndex, setCatalogIndex] = useState(() => initialBootstrap?.allCatalogPreview || []);
  const [localShops, setLocalShops] = useState(() => initialBootstrap?.localShops || []);
  const [alertsCount, setAlertsCount] = useState(() => initialBootstrap?.alertsCount || 0);
  const [triggeredAlertsCount, setTriggeredAlertsCount] = useState(
    () => initialBootstrap?.triggeredAlertsCount || 0
  );
  const [followedBrands, setFollowedBrands] = useState(
    () => initialBootstrap?.followedBrands || []
  );
  const [savedSlugs, setSavedSlugs] = useState(() => initialBootstrap?.savedSlugs || []);
  const [stats, setStats] = useState(
    () =>
      initialBootstrap?.stats || {
        dealsCount: 0,
        totalProducts: 0,
        shopsCount: 26,
        totalShopsAllCountries: 74,
        countriesCount: 5,
        avgDiscount: 35,
        totalOffers: 0,
        totalSavingsPool: 0,
      }
  );

  const [user, setUser] = useState(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [mailerProvider, setMailerProvider] = useState('preview');
  const [mailerStatus, setMailerStatus] = useState(null);
  const [smsProvider, setSmsProvider] = useState('preview');

  const [compareSlugs, setCompareSlugs] = useState([]);
  const [buildKit, setBuildKit] = useState([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [bootstrapLoaded, setBootstrapLoaded] = useState(Boolean(initialBootstrap));

  const toastTimerRef = useRef(null);
  const authPromiseRef = useRef(null);
  const authEpochRef = useRef(0);
  const bootstrapPromiseRef = useRef(null);
  const bootstrapLocaleRef = useRef(normalizedLocale);

  // Sync SSR prop updates whenever locale or server bootstrap changes across navigations
  useEffect(() => {
    const nextLoc = isSupportedLocale(initialLocale)
      ? String(initialLocale).toLowerCase()
      : 'en-ca';
    setLocaleState(nextLoc);
    const nextMarket = getMarket(nextLoc);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextMarket.hreflang;
    }
    setProvinceState((prev) => (nextMarket.regions[prev] ? prev : nextMarket.defaultRegion));
  }, [initialLocale]);

  useEffect(() => {
    if (!initialBootstrap) return;
    if (initialBootstrap.categories) setCategories(initialBootstrap.categories);
    if (initialBootstrap.tickerDrops) setTickerDrops(initialBootstrap.tickerDrops);
    if (initialBootstrap.stats) setStats(initialBootstrap.stats);
    if (typeof initialBootstrap.alertsCount === 'number') setAlertsCount(initialBootstrap.alertsCount);
    if (typeof initialBootstrap.triggeredAlertsCount === 'number') {
      setTriggeredAlertsCount(initialBootstrap.triggeredAlertsCount);
    }
    if (initialBootstrap.followedBrands) setFollowedBrands(initialBootstrap.followedBrands);
    if (initialBootstrap.savedSlugs) setSavedSlugs(initialBootstrap.savedSlugs);
    if (initialBootstrap.allCatalogPreview?.length) {
      setCatalogIndex(initialBootstrap.allCatalogPreview);
    }
    if (initialBootstrap.localShops?.length) {
      setLocalShops(initialBootstrap.localShops);
    }
    setBootstrapLoaded(true);
  }, [initialBootstrap]);

  // Hydrate client-only preferences (theme, province, compare tray, outfit kit) cleanly after mount
  useEffect(() => {
    initAnalytics();
    try {
      const savedTheme = localStorage.getItem('bcd-theme-v1') === 'light' ? 'light' : 'dark';
      setThemeState(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
      const metaTheme = document.head.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', savedTheme === 'light' ? '#f6f5f1' : '#08090d');
      }

      const savedProv = localStorage.getItem('bcd-province');
      const m = getMarket(normalizedLocale);
      if (savedProv && m.regions[savedProv]) {
        setProvinceState(savedProv);
      }
    } catch {}

    setCompareSlugs(readJsonStorage('bcd-compare', []));
    setBuildKit(readJsonStorage('bcd-outfit-kit', []));
  }, []);

  const market = useMemo(() => getMarket(locale), [locale]);
  const lang = market.lang;
  const country = market.country;
  const currency = market.currency;
  const regionOptions = market.regions || PROVINCE_TAXES;
  const taxRate = useMemo(() => {
    if (regionOptions[province]) return regionOptions[province].rate;
    const def = market.defaultRegion;
    return regionOptions[def]?.rate ?? 0.13;
  }, [regionOptions, province, market.defaultRegion]);

  const t = useCallback(
    (key, vars = {}) => {
      const dict = MESSAGES[locale] || MESSAGES['en-ca'];
      let text = dict[key] ?? MESSAGES['en-ca'][key] ?? key;
      Object.entries(vars).forEach(([k, v]) => {
        text = text.replaceAll(`{${k}}`, String(v));
      });
      return text;
    },
    [locale]
  );

  const locText = useCallback(
    (obj) => {
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      return obj[lang] || obj.en || '';
    },
    [lang]
  );

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 3200);
  }, []);

  const applyTheme = useCallback((next) => {
    const resolved = next === 'light' ? 'light' : 'dark';
    setThemeState(resolved);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = resolved;
      const metaTheme = document.head.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', resolved === 'light' ? '#f6f5f1' : '#08090d');
      }
      try {
        localStorage.setItem('bcd-theme-v1', resolved);
      } catch {}
    }
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, applyTheme]);

  const setProvince = useCallback(
    (next) => {
      const resolved = regionOptions[next] ? next : market.defaultRegion;
      setProvinceState(resolved);
      try {
        localStorage.setItem('bcd-province', resolved);
      } catch {}
    },
    [regionOptions, market.defaultRegion]
  );

  const toggleCompare = useCallback(
    (slug) => {
      let added = false;
      setCompareSlugs((prev) => {
        const idx = prev.indexOf(slug);
        if (idx >= 0) {
          const next = prev.filter((s) => s !== slug);
          try {
            localStorage.setItem('bcd-compare', JSON.stringify(next));
          } catch {}
          added = false;
          return next;
        }
        if (prev.length >= 4) {
          showToast(t('compareMaxToast'));
          return prev;
        }
        const next = [...prev, slug];
        try {
          localStorage.setItem('bcd-compare', JSON.stringify(next));
        } catch {}
        added = true;
        showToast(t('addedToCompareToast'));
        return next;
      });
      return added;
    },
    [showToast, t]
  );

  const clearCompare = useCallback(() => {
    setCompareSlugs([]);
    try {
      localStorage.setItem('bcd-compare', JSON.stringify([]));
    } catch {}
  }, []);

  const toggleSaved = useCallback(
    async (slug) => {
      const res = await api.toggleSaved(slug);
      setSavedSlugs(res.savedSlugs || []);
      showToast(res.saved ? t('savedBtn') : t('removedFromWardrobeToast'));
      return res.saved;
    },
    [showToast, t]
  );

  const addToBuild = useCallback(
    (slug) => {
      setBuildKit((prev) => {
        const existing = prev.find((i) => i.slug === slug);
        const next = existing
          ? prev.map((i) => (i.slug === slug ? { ...i, qty: i.qty + 1 } : i))
          : [...prev, { slug, qty: 1 }];
        try {
          localStorage.setItem('bcd-outfit-kit', JSON.stringify(next));
        } catch {}
        return next;
      });
      showToast(t('inBuild'));
    },
    [showToast, t]
  );

  const setBuildQty = useCallback((slug, qty) => {
    setBuildKit((prev) => {
      const next =
        qty <= 0
          ? prev.filter((i) => i.slug !== slug)
          : prev.map((i) => (i.slug === slug ? { ...i, qty } : i));
      try {
        localStorage.setItem('bcd-outfit-kit', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const loadBuildPreset = useCallback((slugs) => {
    const next = slugs.map((slug) => ({ slug, qty: 1 }));
    setBuildKit(next);
    try {
      localStorage.setItem('bcd-outfit-kit', JSON.stringify(next));
    } catch {}
  }, []);

  const hydrateCatalogPreview = useCallback((previewItems = []) => {
    if (!Array.isArray(previewItems) || !previewItems.length) return;
    setCatalogIndex(previewItems);
    setBuildKit((prev) => {
      if (prev.length) return prev;
      const existingStored = readJsonStorage('bcd-outfit-kit', []);
      if (existingStored.length) return existingStored;
      if (previewItems.length >= 3) {
        return previewItems.slice(0, 3).map((p) => ({ slug: p.slug, qty: 1 }));
      }
      return prev;
    });
  }, []);

  const refreshBootstrap = useCallback(
    async ({ force = false } = {}) => {
      const reqLocale = locale;
      if (!force && bootstrapPromiseRef.current && bootstrapLocaleRef.current === reqLocale) {
        return bootstrapPromiseRef.current;
      }
      bootstrapLocaleRef.current = reqLocale;
      const p = (async () => {
        try {
          const data = await api.getHome(reqLocale);
          setCategories(data.categories || []);
          setTickerDrops(data.tickerDrops || []);
          hydrateCatalogPreview(data.allCatalogPreview || []);
          setLocalShops(data.localShops || []);
          if (data.stats) setStats(data.stats);
          setAlertsCount(data.alertsCount || 0);
          setTriggeredAlertsCount(data.triggeredAlertsCount || 0);
          setFollowedBrands(data.followedBrands || []);
          setSavedSlugs(data.savedSlugs || []);
          setBootstrapLoaded(true);
          return data;
        } catch {
          return null;
        } finally {
          if (bootstrapPromiseRef.current === p) {
            bootstrapPromiseRef.current = null;
          }
        }
      })();
      bootstrapPromiseRef.current = p;
      return p;
    },
    [locale, hydrateCatalogPreview]
  );

  const fetchCurrentUser = useCallback(
    async ({ force = false } = {}) => {
      if (!force && authLoaded) return user;
      if (!force && authPromiseRef.current) return authPromiseRef.current;
      const reqEpoch = authEpochRef.current;
      const p = (async () => {
        try {
          const res = await api.authMe();
          if (authEpochRef.current !== reqEpoch) {
            return null;
          }
          const nextUser = res?.authenticated ? res.user : null;
          setUser(nextUser);
          if (res?.mailerProvider) setMailerProvider(res.mailerProvider);
          if (res?.mailerStatus) setMailerStatus(res.mailerStatus);
          if (res?.smsProvider) setSmsProvider(res.smsProvider);
          return nextUser;
        } catch {
          if (authEpochRef.current === reqEpoch) {
            setUser(null);
          }
          return null;
        } finally {
          setAuthLoaded(true);
          if (authPromiseRef.current === p) {
            authPromiseRef.current = null;
          }
        }
      })();
      authPromiseRef.current = p;
      return p;
    },
    [authLoaded, user]
  );

  const setAuthUser = useCallback((nextUser, provider = null, sms = null, status = null) => {
    authEpochRef.current += 1;
    setUser(nextUser || null);
    setAuthLoaded(true);
    if (provider) setMailerProvider(provider);
    if (sms) setSmsProvider(sms);
    if (status) setMailerStatus(status);
  }, []);

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await api.authLogout();
    } catch {}
    setUser(null);
    showToast(t('authSignedOutNotice'));
  }, [showToast, t]);

  // Fetch current auth user lazily on mount (non-blocking — never delays rendering)
  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const value = useMemo(
    () => ({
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
      setFollowedBrands,
      savedSlugs,
      setSavedSlugs,
      user,
      authLoaded,
      mailerProvider,
      mailerStatus,
      smsProvider,
      compareSlugs,
      buildKit,
      commandOpen,
      setCommandOpen,
      stats,
      toastMessage,
      bootstrapLoaded,
      applyTheme,
      toggleTheme,
      setProvince,
      t,
      locText,
      showToast,
      toggleCompare,
      clearCompare,
      toggleSaved,
      addToBuild,
      setBuildQty,
      loadBuildPreset,
      hydrateCatalogPreview,
      refreshBootstrap,
      fetchCurrentUser,
      setAuthUser,
      logout,
    }),
    [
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
      bootstrapLoaded,
      applyTheme,
      toggleTheme,
      setProvince,
      t,
      locText,
      showToast,
      toggleCompare,
      clearCompare,
      toggleSaved,
      addToBuild,
      setBuildQty,
      loadBuildPreset,
      hydrateCatalogPreview,
      refreshBootstrap,
      fetchCurrentUser,
      setAuthUser,
      logout,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
