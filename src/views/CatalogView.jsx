'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { COUNTRY_LABELS } from '../config/markets.js';
import { getCategorySeoTopic } from '../config/seoTopicCopy.js';
import ProductCard from '../components/ProductCard.jsx';

const CORE_SIZES = new Set(['S', 'M', 'L', 'XL']);
const FULL_SIZE_ORDER = [
  'XXS',
  'XS',
  'XS/S',
  'S',
  'S/M',
  'M',
  'M/L',
  'L',
  'L/XL',
  'XL',
  'XL/XXL',
  'XXL',
];

export default function CatalogView({
  mode = 'deals',
  slug = '',
  initialCatalog,
  initialBrand = null,
  initialShop = null,
}) {
  const app = useApp();
  const router = useRouter();
  const pathname = usePathname() || `/${app.locale}/deals`;
  const searchParams = useSearchParams();

  const searchQuery = String(searchParams?.get('q') || '');
  const scopedCategory = String(searchParams?.get('category') || '');
  const activeCategory = mode === 'category' ? slug : '';
  const effectiveCategory = activeCategory || scopedCategory;
  const fixedBrand = mode === 'brand' ? slug : '';
  const fixedShop = mode === 'shop' ? slug : '';

  const defaultSort =
    mode === 'search' ? 'relevance' : mode === 'todays-drops' ? 'drop_pct' : 'discount';

  const [catalog, setCatalog] = useState(
    initialCatalog || {
      items: [],
      total: 0,
      onSaleTotal: 0,
      page: 1,
      totalPages: 1,
      matchMode: 'all',
      vendorSearchLinks: [],
      localShops: [],
      facets: { brands: [], shops: [], countries: [], regions: [], genders: [], sizes: [], categories: [] },
    }
  );
  const [brandInfo, setBrandInfo] = useState(initialBrand);
  const [shopInfo, setShopInfo] = useState(initialShop);
  const [isFiltering, setIsFiltering] = useState(false);

  const [sort, setSort] = useState(() => String(searchParams?.get('sort') || defaultSort));
  const [saleOnly, setSaleOnly] = useState(() => searchParams?.get('sale') === '1');
  const [inStockOnly, setInStockOnly] = useState(() => searchParams?.get('inStock') === '1');
  const [domesticOnly, setDomesticOnly] = useState(() => searchParams?.get('domesticOnly') === '1');
  const [selectedCountry, setSelectedCountry] = useState(() =>
    String(searchParams?.get('country') || 'ALL').toUpperCase()
  );
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [selectedGenders, setSelectedGenders] = useState(() =>
    String(searchParams?.get('gender') || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s === 'male' || s === 'female')
  );
  const [selectedSizes, setSelectedSizes] = useState(() =>
    String(searchParams?.get('size') || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => FULL_SIZE_ORDER.includes(s))
  );
  const [minPrice, setMinPrice] = useState(() => String(searchParams?.get('minPrice') || ''));
  const [maxPrice, setMaxPrice] = useState(() => String(searchParams?.get('maxPrice') || ''));
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [selectedShops, setSelectedShops] = useState([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [shopSearch, setShopSearch] = useState('');
  const [sizeSearch, setSizeSearch] = useState('');

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(true);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  // Today's Drops inline newsletter banner state
  const [dropsNewsletterEmail, setDropsNewsletterEmail] = useState(app.user?.email || '');
  const [dropsNewsletterBusy, setDropsNewsletterBusy] = useState(false);
  const [dropsNewsletterDone, setDropsNewsletterDone] = useState(false);
  const [dropsNewsletterError, setDropsNewsletterError] = useState('');

  const fetchSeqRef = useRef(0);
  const priceTimerRef = useRef(null);
  const knownBrandsRef = useRef(new Map());
  const knownShopsRef = useRef(new Map());

  const rememberFacetLabels = useCallback((facets) => {
    for (const b of facets?.brands || []) {
      if (b.slug && b.name) knownBrandsRef.current.set(b.slug, b.name);
    }
    for (const s of facets?.shops || []) {
      if (s.slug && s.name) knownShopsRef.current.set(s.slug, s.name);
    }
  }, []);

  useEffect(() => {
    rememberFacetLabels(initialCatalog?.facets);
    setCatalog(
      initialCatalog || {
        items: [],
        total: 0,
        onSaleTotal: 0,
        page: 1,
        totalPages: 1,
        matchMode: 'all',
        vendorSearchLinks: [],
        localShops: [],
        facets: { brands: [], shops: [], countries: [], regions: [], genders: [], sizes: [], categories: [] },
      }
    );
    setBrandInfo(initialBrand);
    setShopInfo(initialShop);
    setSort(String(searchParams?.get('sort') || defaultSort));
    setSaleOnly(searchParams?.get('sale') === '1');
    setInStockOnly(searchParams?.get('inStock') === '1');
    setDomesticOnly(searchParams?.get('domesticOnly') === '1');
    setSelectedCountry(String(searchParams?.get('country') || 'ALL').toUpperCase());
    setSelectedRegions([]);
    setSelectedBrands([]);
    setSelectedShops([]);
    setSelectedGenders(
      String(searchParams?.get('gender') || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s === 'male' || s === 'female')
    );
    setSelectedSizes(
      String(searchParams?.get('size') || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => FULL_SIZE_ORDER.includes(s))
    );
    setMinPrice(String(searchParams?.get('minPrice') || ''));
    setMaxPrice(String(searchParams?.get('maxPrice') || ''));
  }, [initialCatalog, initialBrand, initialShop, mode, slug, searchQuery, scopedCategory, defaultSort, rememberFacetLabels]);

  useEffect(() => {
    if (app.user?.email && !dropsNewsletterEmail) setDropsNewsletterEmail(app.user.email);
  }, [app.user?.email, dropsNewsletterEmail]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 899px)');
    setIsMobileViewport(mq.matches);
    const onChange = (e) => setIsMobileViewport(e.matches);
    mq.addEventListener?.('change', onChange);
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mq.removeEventListener?.('change', onChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (priceTimerRef.current) clearTimeout(priceTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = mobileFiltersOpen && isMobileViewport ? 'hidden' : '';
    }
  }, [mobileFiltersOpen, isMobileViewport]);

  const fetchCatalogWith = useCallback(
    async (overrides = {}, page = 1) => {
      const seq = ++fetchSeqRef.current;
      setIsFiltering(true);
      const st = {
        sort,
        saleOnly,
        inStockOnly,
        domesticOnly,
        selectedCountry,
        selectedRegions,
        selectedGenders,
        selectedSizes,
        selectedBrands,
        selectedShops,
        minPrice,
        maxPrice,
        ...overrides,
      };
      const minStr = String(st.minPrice ?? '').trim();
      const maxStr = String(st.maxPrice ?? '').trim();
      const params = {
        page,
        limit: 16,
        sort: st.sort,
        locale: app.locale,
        lang: app.lang,
        q: searchQuery || undefined,
        category: effectiveCategory || undefined,
        country: st.selectedCountry !== 'ALL' ? st.selectedCountry : undefined,
        region: st.selectedRegions.length ? st.selectedRegions.join(',') : undefined,
        gender: st.selectedGenders.length ? st.selectedGenders.join(',') : undefined,
        size: st.selectedSizes.length ? st.selectedSizes.join(',') : undefined,
        domesticOnly: st.domesticOnly ? '1' : undefined,
        brand: fixedBrand || (st.selectedBrands.length ? st.selectedBrands.join(',') : undefined),
        shop: fixedShop || (st.selectedShops.length ? st.selectedShops.join(',') : undefined),
        sale: st.saleOnly ? '1' : undefined,
        inStock: st.inStockOnly ? '1' : undefined,
        todaysDrops: mode === 'todays-drops' ? '1' : undefined,
        minPrice: minStr !== '' ? minStr : undefined,
        maxPrice: maxStr !== '' ? maxStr : undefined,
      };
      try {
        const data = await api.getProducts(params);
        if (seq !== fetchSeqRef.current) return;
        rememberFacetLabels(data.facets);
        setCatalog(data);
      } finally {
        if (seq === fetchSeqRef.current) setIsFiltering(false);
      }
    },
    [
      sort,
      saleOnly,
      inStockOnly,
      domesticOnly,
      selectedCountry,
      selectedRegions,
      selectedGenders,
      selectedSizes,
      selectedBrands,
      selectedShops,
      minPrice,
      maxPrice,
      app.locale,
      app.lang,
      searchQuery,
      effectiveCategory,
      fixedBrand,
      fixedShop,
      mode,
      rememberFacetLabels,
    ]
  );

  const isFiltersPanelOpen = isMobileViewport ? mobileFiltersOpen : desktopFiltersOpen;
  const hasPriceFilter = String(minPrice).trim() !== '' || String(maxPrice).trim() !== '';

  const activeFilterCount =
    selectedBrands.length +
    selectedShops.length +
    selectedRegions.length +
    selectedGenders.length +
    selectedSizes.length +
    (scopedCategory ? 1 : 0) +
    (saleOnly ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (domesticOnly ? 1 : 0) +
    (selectedCountry && selectedCountry !== 'ALL' ? 1 : 0) +
    (hasPriceFilter ? 1 : 0);

  const hasActiveFilters = Boolean(searchQuery) || activeFilterCount > 0;

  const brandLabel = (s) =>
    catalog.facets.brands?.find((b) => b.slug === s)?.name || knownBrandsRef.current.get(s) || s;
  const shopLabel = (s) =>
    catalog.facets.shops?.find((sh) => sh.slug === s)?.name || knownShopsRef.current.get(s) || s;
  const countryLabel = (code) => {
    const entry = COUNTRY_LABELS[code];
    return entry ? app.locText(entry) : code;
  };
  const genderLabel = (code) =>
    code === 'male' ? app.t('genderMale') : code === 'female' ? app.t('genderFemale') : app.t('genderAll');
  const sizeDisplayLabel = (code) => {
    if (code === 'S') return `${app.t('sizeSmall')} (S)`;
    if (code === 'M') return `${app.t('sizeMedium')} (M)`;
    if (code === 'L') return `${app.t('sizeLarge')} (L)`;
    if (code === 'XL') return `${app.t('sizeXLarge')} (XL)`;
    return code;
  };

  const seeProductsLabel =
    (catalog.total || 0) === 1
      ? app.t('seeProductOne')
      : app.t('seeProductsCount', { n: catalog.total || 0 });

  const genderFacetOptions = catalog.facets.genders?.length
    ? catalog.facets.genders
    : [
        { code: 'male', count: 0 },
        { code: 'female', count: 0 },
      ];

  const filteredSizeFacets = useMemo(() => {
    const rawList = catalog.facets.sizes || [];
    const byCode = new Map(rawList.map((s) => [s.code, s]));
    const ordered = FULL_SIZE_ORDER.map((code) => byCode.get(code) || { code, count: 0 }).filter(
      (s) => s.count > 0 || CORE_SIZES.has(s.code) || selectedSizes.includes(s.code)
    );
    const q = sizeSearch.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((s) => {
      const label = sizeDisplayLabel(s.code).toLowerCase();
      return s.code.toLowerCase().includes(q) || label.includes(q);
    });
  }, [catalog.facets.sizes, selectedSizes, sizeSearch, app.locale]);

  const categorySeoTopic =
    mode === 'category' && activeCategory ? getCategorySeoTopic(activeCategory, app.lang) : null;
  const categorySeoIntro = categorySeoTopic?.summary || '';

  const visibleSidebarCategories = useMemo(() => {
    const list = catalog.facets.categories || [];
    if (!searchQuery) return list;
    return list.filter(
      (c) =>
        c.dealCount > 0 ||
        scopedCategory === c.slug ||
        (c.subcategories || []).some((s) => s.slug === scopedCategory)
    );
  }, [catalog.facets.categories, searchQuery, scopedCategory]);

  const totalSearchCategoriesCount = (catalog.facets.categories || []).reduce(
    (sum, c) => sum + (c.dealCount || 0),
    0
  );

  const scopedCategoryLabel = useMemo(() => {
    if (!scopedCategory) return '';
    for (const cat of catalog.facets.categories || app.categories) {
      if (cat.slug === scopedCategory) return app.locText(cat.name);
      const sub = (cat.subcategories || []).find((s) => s.slug === scopedCategory);
      if (sub) return app.locText(sub.name);
    }
    return scopedCategory;
  }, [scopedCategory, catalog.facets.categories, app.categories, app.locText]);

  const visibleRegionFacets = useMemo(() => {
    const list = catalog.facets.regions || [];
    const byCode = new Map(list.map((r) => [r.code, r]));
    const selected = selectedRegions.map((code) => byCode.get(code) || { code, count: 0 });
    const selectedSet = new Set(selectedRegions);
    const rest = list.filter((r) => !selectedSet.has(r.code)).slice(0, Math.max(0, 10 - selected.length));
    return [...selected, ...rest];
  }, [catalog.facets.regions, selectedRegions]);

  const filteredBrandFacets = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    const list = catalog.facets.brands || [];
    if (q) return list.filter((b) => b.name.toLowerCase().includes(q));
    const bySlug = new Map(list.map((b) => [b.slug, b]));
    const selected = selectedBrands.map((s) => bySlug.get(s) || { slug: s, name: brandLabel(s), count: 0 });
    const selectedSet = new Set(selectedBrands);
    const rest = list.filter((b) => !selectedSet.has(b.slug)).slice(0, Math.max(0, 14 - selected.length));
    return [...selected, ...rest];
  }, [catalog.facets.brands, brandSearch, selectedBrands]);

  const filteredShopFacets = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    const list = catalog.facets.shops || [];
    if (q) return list.filter((s) => s.name.toLowerCase().includes(q));
    const bySlug = new Map(list.map((s) => [s.slug, s]));
    const selected = selectedShops.map((s) => bySlug.get(s) || { slug: s, name: shopLabel(s), count: 0 });
    const selectedSet = new Set(selectedShops);
    const local = list.filter((s) => !selectedSet.has(s.slug) && (s.country || 'CA') === app.country);
    const remainingSlots = Math.max(0, 14 - selected.length);
    if (local.length >= remainingSlots) return [...selected, ...local];
    const localSlugs = new Set(local.map((s) => s.slug));
    const rest = list
      .filter((s) => !selectedSet.has(s.slug) && !localSlugs.has(s.slug))
      .slice(0, Math.max(0, remainingSlots - local.length));
    return [...selected, ...local, ...rest];
  }, [catalog.facets.shops, shopSearch, selectedShops, app.country]);

  const paginationItems = useMemo(() => {
    const total = catalog.totalPages || 1;
    const current = catalog.page || 1;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = new Set([1, total, current, current - 1, current + 1]);
    const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i += 1) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…');
      out.push(sorted[i]);
    }
    return out;
  }, [catalog.totalPages, catalog.page]);

  const pageTitle = useMemo(() => {
    if (mode === 'todays-drops') return app.t('navTodaysDrops');
    if (mode === 'search') {
      return searchQuery ? app.t('searchFor', { q: searchQuery }) : app.t('searchResults');
    }
    if (mode === 'brand' && brandInfo) {
      return scopedCategoryLabel ? `${brandInfo.name} — ${scopedCategoryLabel}` : brandInfo.name;
    }
    if (mode === 'shop' && shopInfo) return shopInfo.name;
    if (mode === 'category' && activeCategory) {
      for (const cat of catalog.facets.categories || app.categories) {
        if (cat.slug === activeCategory) return app.locText(cat.name);
        const sub = (cat.subcategories || []).find((s) => s.slug === activeCategory);
        if (sub) return app.locText(sub.name);
      }
    }
    return app.t('allDeals');
  }, [mode, searchQuery, brandInfo, shopInfo, activeCategory, scopedCategoryLabel, catalog.facets.categories, app]);

  const parentCrumb = useMemo(() => {
    if (mode === 'brand' && fixedBrand) return { name: app.t('navBrands'), url: `/${app.locale}/brands` };
    if (mode === 'shop' && fixedShop) return { name: app.t('navShops'), url: `/${app.locale}/shops` };
    if (mode === 'category' && activeCategory) {
      for (const cat of catalog.facets.categories || app.categories) {
        if ((cat.subcategories || []).some((s) => s.slug === activeCategory)) {
          return { name: app.locText(cat.name), url: `/${app.locale}/category/${cat.slug}` };
        }
      }
    }
    return null;
  }, [mode, fixedBrand, fixedShop, activeCategory, catalog.facets.categories, app]);

  function toggleFiltersPanel() {
    if (isMobileViewport) setMobileFiltersOpen((o) => !o);
    else setDesktopFiltersOpen((o) => !o);
  }

  function setScopedCategory(nextCat) {
    const qs = new URLSearchParams(searchParams?.toString() || '');
    if (nextCat) qs.set('category', nextCat);
    else qs.delete('category');
    const qStr = qs.toString();
    router.push(qStr ? `${pathname}?${qStr}` : pathname);
  }

  function toggleMulti(key, list, setter, val, checked) {
    const next = checked
      ? list.includes(val) ? list : [...list, val]
      : list.filter((x) => x !== val);
    setter(next);
    fetchCatalogWith({ [key]: next }, 1);
  }

  function handleSwitch(key, setter, checked) {
    setter(checked);
    fetchCatalogWith({ [key]: checked }, 1);
  }

  function handleCountry(code) {
    setSelectedCountry(code);
    setSelectedRegions([]);
    fetchCatalogWith({ selectedCountry: code, selectedRegions: [] }, 1);
  }

  function schedulePriceFetch(nextMin, nextMax) {
    if (priceTimerRef.current) clearTimeout(priceTimerRef.current);
    priceTimerRef.current = setTimeout(() => {
      priceTimerRef.current = null;
      fetchCatalogWith({ minPrice: nextMin, maxPrice: nextMax }, 1);
    }, 200);
  }

  function applyPriceNow(e, nextMin = minPrice, nextMax = maxPrice) {
    if (e) e.preventDefault();
    if (priceTimerRef.current) {
      clearTimeout(priceTimerRef.current);
      priceTimerRef.current = null;
    }
    fetchCatalogWith({ minPrice: nextMin, maxPrice: nextMax }, 1);
  }

  function resetAllFilters() {
    if (priceTimerRef.current) {
      clearTimeout(priceTimerRef.current);
      priceTimerRef.current = null;
    }
    setSaleOnly(false);
    setInStockOnly(false);
    setDomesticOnly(false);
    setSelectedCountry('ALL');
    setSelectedRegions([]);
    setSelectedGenders([]);
    setSelectedSizes([]);
    setMinPrice('');
    setMaxPrice('');
    setSelectedBrands([]);
    setSelectedShops([]);
    setBrandSearch('');
    setShopSearch('');
    setSizeSearch('');
    if (searchQuery || scopedCategory) {
      router.push(`/${app.locale}/deals`);
    } else {
      fetchCatalogWith(
        {
          saleOnly: false,
          inStockOnly: false,
          domesticOnly: false,
          selectedCountry: 'ALL',
          selectedRegions: [],
          selectedGenders: [],
          selectedSizes: [],
          minPrice: '',
          maxPrice: '',
          selectedBrands: [],
          selectedShops: [],
        },
        1
      );
    }
  }

  async function toggleBrandFollow() {
    if (!brandInfo) return;
    const res = await api.toggleFollowBrand(brandInfo.slug);
    setBrandInfo((prev) => (prev ? { ...prev, following: res.following } : prev));
    app.setFollowedBrands(res.followedBrands || []);
    app.showToast(
      res.following ? app.t('followingBrand', { brand: brandInfo.name }) : brandInfo.name
    );
  }

  async function submitDropsNewsletter(e) {
    e.preventDefault();
    setDropsNewsletterError('');
    setDropsNewsletterBusy(true);
    try {
      await api.subscribeNewsletter({
        email: dropsNewsletterEmail,
        locale: app.locale,
        frequency: 'daily',
        followedBrands: app.followedBrands || [],
      });
      setDropsNewsletterDone(true);
      app.showToast(app.t('newsletterDoneTitle'));
    } catch (err) {
      setDropsNewsletterError(err.message);
    } finally {
      setDropsNewsletterBusy(false);
    }
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        {parentCrumb && (
          <span className="vd-crumbs__item">
            <Link href={parentCrumb.url}>{parentCrumb.name}</Link>
          </span>
        )}
        <span className="vd-crumbs__item" aria-current="page">
          {pageTitle}
        </span>
      </nav>

      {brandInfo && (
        <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 var(--gutter) 24px' }}>
          <div className="vd-bpitch">
            <span className="vd-bpitch__icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </span>
            <div className="vd-bpitch__text">
              <p className="vd-bpitch__title">{app.t('followPitchTitle', { brand: brandInfo.name })}</p>
              <p className="vd-muted" style={{ fontSize: '15px' }}>
                {app.t('followPitchSub', { brand: brandInfo.name })}
              </p>
            </div>
            <button
              type="button"
              className={`vd-btn ${brandInfo.following ? 'vd-btn--secondary' : 'vd-btn--primary'}`}
              onClick={toggleBrandFollow}
            >
              {brandInfo.following
                ? app.t('followingBrand', { brand: brandInfo.name })
                : app.t('followBrand', { brand: brandInfo.name })}
            </button>
          </div>
        </div>
      )}

      {shopInfo && (
        <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 var(--gutter) 24px' }}>
          <div
            className="vd-bpitch"
            data-shop-detail-banner=""
            data-vendor-slug={shopInfo.slug}
            data-vendor-country={shopInfo.country || 'CA'}
          >
            <div className="vd-bpitch__text">
              <div className="vd-row" style={{ gap: '8px', marginBottom: '4px' }}>
                <span className="vd-eyebrow">
                  {shopInfo.city}, {shopInfo.province} · {shopInfo.country || 'CA'} ({shopInfo.currency || 'CAD'})
                </span>
                {shopInfo.partner ? (
                  <span className="vd-verified-pill vd-verified-pill--partner">★ {app.t('partnerBadge')}</span>
                ) : shopInfo.verified ? (
                  <span className="vd-verified-pill">✓ {app.t('verifiedBadge')}</span>
                ) : null}
              </div>
              <p className="vd-bpitch__title">{app.locText(shopInfo.description) || shopInfo.name}</p>
              <p className="vd-muted" style={{ fontSize: '14px' }}>
                {app.locText(shopInfo.shippingNote)}
              </p>
            </div>
            {shopInfo.website && /^https?:\/\//i.test(shopInfo.website) && (
              <a
                href={shopInfo.website}
                target="_blank"
                rel="noopener noreferrer"
                className="vd-btn vd-btn--primary"
                data-vendor-website=""
              >
                {app.t('visitShopWebsite')} ↗
              </a>
            )}
          </div>
        </div>
      )}

      {mode === 'todays-drops' && (
        <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 var(--gutter) 24px' }}>
          <div className="vd-panel bb-drops-newsletter-bar" data-todays-drops-newsletter="">
            <div className="vd-stack" style={{ gap: '4px', flex: 1, minWidth: '240px' }}>
              <span className="vd-eyebrow">{app.t('dailyDropsBannerEyebrow')}</span>
              <strong style={{ fontSize: '17px', color: 'var(--ink)' }}>{app.t('dailyDropsBannerTitle')}</strong>
              <p className="vd-muted" style={{ fontSize: '13.5px', margin: 0 }}>
                {app.t('dailyDropsBannerSub')}
              </p>
            </div>

            {dropsNewsletterDone ? (
              <div className="vd-row" style={{ gap: '10px', flexWrap: 'wrap' }} data-drops-newsletter-done="">
                <span className="bb-status-pill bb-status-pill--ok">✓ {app.t('newsletterDoneTitle')}</span>
                <Link
                  href={`/${app.locale}/mailing-list`}
                  rel="nofollow"
                  className="vd-btn vd-btn--secondary vd-btn--sm"
                >
                  {app.t('mailingCustomizeBtn')} →
                </Link>
              </div>
            ) : (
              <form className="bb-drops-newsletter-form" onSubmit={submitDropsNewsletter}>
                <label className="vd-sr" htmlFor="drops-nl-email">
                  {app.t('emailLabel')}
                </label>
                <input
                  id="drops-nl-email"
                  value={dropsNewsletterEmail}
                  onChange={(e) => setDropsNewsletterEmail(e.target.value)}
                  type="email"
                  required
                  className="vd-facet-search"
                  style={{ margin: 0, minWidth: '220px', flex: 1 }}
                  placeholder={app.t('newsletterPlaceholder')}
                />
                <button
                  type="submit"
                  className="vd-btn vd-btn--primary vd-btn--sm"
                  disabled={dropsNewsletterBusy}
                  data-drops-newsletter-submit=""
                >
                  {dropsNewsletterBusy ? '…' : app.t('newsletterBtn')}
                </button>
                <Link
                  href={`/${app.locale}/mailing-list`}
                  rel="nofollow"
                  className="vd-btn vd-btn--secondary vd-btn--sm"
                >
                  {app.t('mailingCustomizeBtn')} →
                </Link>
                {dropsNewsletterError && (
                  <span style={{ color: 'var(--stop)', fontSize: '12.5px', fontWeight: 700, flexBasis: '100%' }}>
                    {dropsNewsletterError}
                  </span>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* Listing Header */}
      <div className="vd-list-head">
        <div className="vd-stack" style={{ gap: '6px', maxWidth: '780px' }}>
          <h1 className="vd-display-l">{pageTitle}</h1>
          {categorySeoIntro && (
            <p className="vd-muted" style={{ fontSize: '15px', lineHeight: 1.5, margin: 0 }}>
              {categorySeoIntro}
            </p>
          )}
          <span className="vd-list-head__count" role="status" aria-live="polite">
            {catalog.onSaleTotal > 0
              ? app.t('resultsOnSale', { n: catalog.total, sale: catalog.onSaleTotal })
              : app.t('resultsCount', { n: catalog.total })}
            {shopInfo ? ` · ${shopInfo.city}, ${shopInfo.province} · ${app.locText(shopInfo.shippingNote)}` : ''}
          </span>
        </div>

        <div className="vd-row bb-catalog-controls">
          <button
            type="button"
            className={`vd-btn vd-btn--sm bb-m-filters-btn ${activeFilterCount > 0 ? 'vd-btn--primary is-active' : 'vd-btn--secondary'}${isFiltersPanelOpen ? ' is-open' : ''}`}
            aria-expanded={isFiltersPanelOpen}
            data-filters-active={activeFilterCount > 0 ? 'true' : 'false'}
            aria-controls="catalog-filters-panel"
            onClick={toggleFiltersPanel}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            <span>{app.t('mobileFilters')}</span>
            {activeFilterCount > 0 && <span className="bb-nav__pill">{activeFilterCount}</span>}
          </button>
          <label className="vd-sr" htmlFor="sort-select">
            {app.t('sortLabel')}
          </label>
          <select
            id="sort-select"
            value={sort}
            className="vd-select"
            onChange={(e) => {
              const next = e.target.value;
              setSort(next);
              fetchCatalogWith({ sort: next }, 1);
            }}
          >
            {searchQuery && <option value="relevance">{app.t('sortRelevance')}</option>}
            <option value="score">{app.t('dealScoreLabel')} (0–100)</option>
            <option value="discount">{app.t('sortDiscount')}</option>
            <option value="drop_dollars">{app.t('sortDropDollars')}</option>
            <option value="drop_pct">{app.t('sortDropPct')}</option>
            <option value="price_asc">{app.t('sortPriceAsc')}</option>
            <option value="price_desc">{app.t('sortPriceDesc')}</option>
            <option value="shops">{app.t('sortShops')}</option>
          </select>
        </div>
      </div>

      {/* Local Vendors Strip */}
      {!fixedShop && catalog.localShops?.length > 0 && (
        <div className="bb-local-strip-wrap">
          <div
            className="bb-local-strip"
            data-catalog-local-vendors=""
            data-locale={app.locale}
            data-country={app.country}
          >
            <div className="bb-local-strip__head">
              <span className="vd-eyebrow">
                {app.t('catalogLocalVendorsTitle', { n: catalog.localShops.length })}
              </span>
              <Link href={`/${app.locale}/shops`} className="vd-link" style={{ fontSize: '13px' }}>
                {app.t('footerAllShops')} →
              </Link>
            </div>
            <div className="bb-local-strip__list">
              {catalog.localShops.map((v) => (
                <Link
                  key={v.slug}
                  href={`/${app.locale}/shops/${v.slug}`}
                  className="vd-chip"
                  data-local-vendor-chip=""
                  data-vendor-slug={v.slug}
                  data-vendor-country={v.country}
                >
                  <span>{v.name}</span>
                  <span className="vd-mono vd-muted" style={{ fontSize: '11px' }}>
                    {v.province}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Catalog Layout */}
      <div className={`vd-list${!desktopFiltersOpen ? ' is-filters-collapsed' : ''}`}>
        <aside
          id="catalog-filters-panel"
          className={`vd-list__side${mobileFiltersOpen ? ' is-open' : ''}`}
          aria-label={app.t('filtersTitle')}
        >
          <div className="vd-drawer-head">
            <span className="vd-drawer-head__title">
              <span>{app.t('filtersTitle')}</span>
              {activeFilterCount > 0 && <span className="vd-filters__badge">{activeFilterCount}</span>}
            </span>
            <div className="vd-drawer-head__actions">
              {hasActiveFilters && (
                <button type="button" className="vd-filters__clear" onClick={resetAllFilters}>
                  {app.t('clearFilters')}
                </button>
              )}
              <button
                type="button"
                className="vd-drawer-close"
                aria-label={app.t('closeFilters')}
                onClick={() => setMobileFiltersOpen(false)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div className="vd-drawer-body">
            <div className="vd-panel vd-filters">
              <div className={`vd-filters__head${activeFilterCount > 0 ? ' is-active' : ''}`}>
                <span className="vd-filters__title">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M4 6h16M7 12h10M10 18h4" />
                  </svg>
                  <span>{app.t('filtersTitle')}</span>
                  {activeFilterCount > 0 && <span className="vd-filters__badge">{activeFilterCount}</span>}
                </span>
                {hasActiveFilters && (
                  <button type="button" className="vd-filters__clear" onClick={resetAllFilters}>
                    {app.t('clearFilters')}
                  </button>
                )}
              </div>

              <div className="vd-filter">
                <label className={`vd-switch-row${saleOnly ? ' is-active' : ''}`}>
                  <span>{app.t('onSaleOnly')}</span>
                  <span className="vd-switch-control">
                    <input
                      type="checkbox"
                      role="switch"
                      className="vd-switch-native"
                      checked={saleOnly}
                      aria-checked={String(saleOnly)}
                      onChange={(e) => handleSwitch('saleOnly', setSaleOnly, e.target.checked)}
                    />
                    <span className="vd-switch-track" data-checked={String(saleOnly)} aria-hidden="true" />
                  </span>
                </label>
                <label className={`vd-switch-row${inStockOnly ? ' is-active' : ''}`}>
                  <span>{app.t('inStockOnly')}</span>
                  <span className="vd-switch-control">
                    <input
                      type="checkbox"
                      role="switch"
                      className="vd-switch-native"
                      checked={inStockOnly}
                      aria-checked={String(inStockOnly)}
                      onChange={(e) => handleSwitch('inStockOnly', setInStockOnly, e.target.checked)}
                    />
                    <span className="vd-switch-track" data-checked={String(inStockOnly)} aria-hidden="true" />
                  </span>
                </label>
                <label className={`vd-switch-row${domesticOnly ? ' is-active' : ''}`}>
                  <span>{app.t('domesticOnlyLabel')}</span>
                  <span className="vd-switch-control">
                    <input
                      type="checkbox"
                      role="switch"
                      className="vd-switch-native"
                      checked={domesticOnly}
                      aria-checked={String(domesticOnly)}
                      onChange={(e) => handleSwitch('domesticOnly', setDomesticOnly, e.target.checked)}
                    />
                    <span className="vd-switch-track" data-checked={String(domesticOnly)} aria-hidden="true" />
                  </span>
                </label>
              </div>

              <div className="vd-filter" data-filter-gender="">
                <h2>{app.t('filterGender')}</h2>
                {genderFacetOptions.map((g) => (
                  <label
                    key={g.code}
                    className={`vd-check${selectedGenders.includes(g.code) ? ' is-active' : ''}`}
                  >
                    <input
                      type="checkbox"
                      name="catalog-gender"
                      value={g.code}
                      checked={selectedGenders.includes(g.code)}
                      onChange={(e) =>
                        toggleMulti('selectedGenders', selectedGenders, setSelectedGenders, g.code, e.target.checked)
                      }
                    />
                    <span>{genderLabel(g.code)}</span>
                    <span className="vd-count">{g.count}</span>
                  </label>
                ))}
              </div>

              <div className="vd-filter" data-filter-size="">
                <h2>{app.t('filterSize')}</h2>
                <input
                  value={sizeSearch}
                  onChange={(e) => setSizeSearch(e.target.value)}
                  type="search"
                  className="vd-facet-search"
                  placeholder={app.t('filterSizeSearch')}
                  aria-label={app.t('filterSizeSearch')}
                />
                <div className="vd-size-list">
                  {filteredSizeFacets.map((sz) => (
                    <label
                      key={sz.code}
                      className={`vd-check${selectedSizes.includes(sz.code) ? ' is-active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        name="catalog-size"
                        value={sz.code}
                        checked={selectedSizes.includes(sz.code)}
                        onChange={(e) =>
                          toggleMulti('selectedSizes', selectedSizes, setSelectedSizes, sz.code, e.target.checked)
                        }
                      />
                      <span>{sizeDisplayLabel(sz.code)}</span>
                      <span className="vd-count">{sz.count}</span>
                    </label>
                  ))}
                </div>
              </div>

              {!fixedShop && catalog.facets.countries?.length > 1 && (
                <div className="vd-filter">
                  <h2>{app.t('filterCountry')}</h2>
                  <div className="vd-row" style={{ gap: '6px' }} role="radiogroup" aria-label={app.t('filterCountry')}>
                    <label className={`vd-chip vd-chip--radio${selectedCountry === 'ALL' ? ' is-active' : ''}`}>
                      <input
                        type="radio"
                        name="catalog-country"
                        className="vd-chip__input"
                        value="ALL"
                        checked={selectedCountry === 'ALL'}
                        onChange={() => handleCountry('ALL')}
                      />
                      <span>{app.t('allCountries')}</span>
                    </label>
                    {catalog.facets.countries.map((c) => (
                      <label
                        key={c.code}
                        className={`vd-chip vd-chip--radio${selectedCountry === c.code ? ' is-active' : ''}`}
                      >
                        <input
                          type="radio"
                          name="catalog-country"
                          className="vd-chip__input"
                          value={c.code}
                          checked={selectedCountry === c.code}
                          onChange={() => handleCountry(c.code)}
                        />
                        <span>
                          {countryLabel(c.code)} <b>{c.count}</b>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {!fixedShop && visibleRegionFacets.length > 0 && (
                <div className="vd-filter">
                  <h2>{app.t('filterRegion')}</h2>
                  {visibleRegionFacets.map((r) => (
                    <label
                      key={r.code}
                      className={`vd-check${selectedRegions.includes(r.code) ? ' is-active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        value={r.code}
                        checked={selectedRegions.includes(r.code)}
                        onChange={(e) =>
                          toggleMulti('selectedRegions', selectedRegions, setSelectedRegions, r.code, e.target.checked)
                        }
                      />
                      <span>{r.code}</span>
                      <span className="vd-count">{r.count}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="vd-filter">
                <h2>{app.t('filterPrice')}</h2>
                <form className="vd-range" onSubmit={applyPriceNow}>
                  <label>
                    {app.t('min')}
                    <input
                      value={minPrice}
                      type="number"
                      min="0"
                      placeholder="0"
                      onChange={(e) => {
                        const v = e.target.value;
                        setMinPrice(v);
                        schedulePriceFetch(v, maxPrice);
                      }}
                    />
                  </label>
                  <label>
                    {app.t('max')}
                    <input
                      value={maxPrice}
                      type="number"
                      min="0"
                      placeholder="15000"
                      onChange={(e) => {
                        const v = e.target.value;
                        setMaxPrice(v);
                        schedulePriceFetch(minPrice, v);
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    className={`vd-btn vd-btn--sm ${hasPriceFilter ? 'vd-btn--primary is-active' : 'vd-btn--secondary'}`}
                    data-price-active={hasPriceFilter ? 'true' : 'false'}
                    style={{ height: '38px' }}
                  >
                    {app.t('apply')}
                  </button>
                </form>
              </div>

              {!fixedBrand && (catalog.facets.brands.length > 0 || selectedBrands.length > 0) && (
                <div className="vd-filter">
                  <h2>{app.t('filterBrand')}</h2>
                  <input
                    value={brandSearch}
                    onChange={(e) => setBrandSearch(e.target.value)}
                    type="search"
                    className="vd-facet-search"
                    placeholder={app.t('filterBrandSearch')}
                    aria-label={app.t('filterBrandSearch')}
                  />
                  {filteredBrandFacets.map((b) => (
                    <label
                      key={b.slug}
                      className={`vd-check${selectedBrands.includes(b.slug) ? ' is-active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        value={b.slug}
                        checked={selectedBrands.includes(b.slug)}
                        onChange={(e) =>
                          toggleMulti('selectedBrands', selectedBrands, setSelectedBrands, b.slug, e.target.checked)
                        }
                      />
                      <span>{b.name}</span>
                      <span className="vd-count">{b.count}</span>
                    </label>
                  ))}
                </div>
              )}

              {!fixedShop && (catalog.facets.shops.length > 0 || selectedShops.length > 0) && (
                <div className="vd-filter">
                  <h2>{app.t('filterShop')}</h2>
                  {catalog.facets.shops.length > 8 && (
                    <input
                      value={shopSearch}
                      onChange={(e) => setShopSearch(e.target.value)}
                      type="search"
                      className="vd-facet-search"
                      placeholder={app.t('filterShopSearch')}
                      aria-label={app.t('filterShopSearch')}
                    />
                  )}
                  {filteredShopFacets.map((s) => (
                    <label
                      key={s.slug}
                      className={`vd-check${selectedShops.includes(s.slug) ? ' is-active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        value={s.slug}
                        checked={selectedShops.includes(s.slug)}
                        onChange={(e) =>
                          toggleMulti('selectedShops', selectedShops, setSelectedShops, s.slug, e.target.checked)
                        }
                      />
                      <span>{s.name}</span>
                      <span className="vd-count">{s.count}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterCount > 0 && (
                <div className="vd-filters__cta-wrap">
                  <button
                    type="button"
                    className="vd-btn vd-btn--primary vd-btn--block is-active vd-filters__see-btn"
                    data-see-products-desktop=""
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  >
                    {seeProductsLabel}
                  </button>
                </div>
              )}
            </div>

            <div className="vd-panel vd-tree">
              {!searchQuery ? (
                <Link
                  className={`vd-tree__row${!activeCategory ? ' is-current' : ''}`}
                  href={`/${app.locale}/deals`}
                  onClick={() => setMobileFiltersOpen(false)}
                >
                  <span>{app.t('allDeals')}</span>
                  <span className="vd-tree__count">{app.stats.totalProducts || app.stats.dealsCount}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className={`vd-tree__row vd-tree__btn${!scopedCategory ? ' is-current' : ''}`}
                  onClick={() => {
                    setScopedCategory('');
                    setMobileFiltersOpen(false);
                  }}
                >
                  <span>{app.t('allDeals')}</span>
                  <span className="vd-tree__count">{totalSearchCategoriesCount}</span>
                </button>
              )}

              {visibleSidebarCategories.map((cat) => {
                const showSubs =
                  Boolean(searchQuery) ||
                  activeCategory === cat.slug ||
                  (cat.subcategories || []).some((s) => s.slug === activeCategory);
                return (
                  <div key={cat.slug}>
                    {!searchQuery ? (
                      <Link
                        className={`vd-tree__row${activeCategory === cat.slug ? ' is-current' : ''}`}
                        href={`/${app.locale}/category/${cat.slug}`}
                        onClick={() => setMobileFiltersOpen(false)}
                      >
                        <span>{app.locText(cat.name)}</span>
                        <span className="vd-tree__count">{cat.dealCount}</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className={`vd-tree__row vd-tree__btn${scopedCategory === cat.slug ? ' is-current' : ''}`}
                        onClick={() => {
                          setScopedCategory(cat.slug);
                          setMobileFiltersOpen(false);
                        }}
                      >
                        <span>{app.locText(cat.name)}</span>
                        <span className="vd-tree__count">{cat.dealCount}</span>
                      </button>
                    )}

                    {showSubs &&
                      (cat.subcategories || [])
                        .filter((s) => s.dealCount > 0 || activeCategory === s.slug || scopedCategory === s.slug)
                        .map((sub) =>
                          !searchQuery ? (
                            <Link
                              key={sub.slug}
                              className={`vd-tree__row vd-tree__row--d1${activeCategory === sub.slug ? ' is-current' : ''}`}
                              href={`/${app.locale}/category/${sub.slug}`}
                              onClick={() => setMobileFiltersOpen(false)}
                            >
                              <span>{app.locText(sub.name)}</span>
                              <span className="vd-tree__count">{sub.dealCount}</span>
                            </Link>
                          ) : (
                            <button
                              key={sub.slug}
                              type="button"
                              className={`vd-tree__row vd-tree__row--d1 vd-tree__btn${scopedCategory === sub.slug ? ' is-current' : ''}`}
                              onClick={() => {
                                setScopedCategory(sub.slug);
                                setMobileFiltersOpen(false);
                              }}
                            >
                              <span>{app.locText(sub.name)}</span>
                              <span className="vd-tree__count">{sub.dealCount}</span>
                            </button>
                          )
                        )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="vd-drawer-foot">
            <button
              type="button"
              className={`vd-btn vd-btn--primary vd-btn--block vd-drawer-see${activeFilterCount > 0 ? ' is-active' : ''}`}
              data-see-products-btn=""
              onClick={() => setMobileFiltersOpen(false)}
            >
              {seeProductsLabel}
            </button>
          </div>
        </aside>

        <section
          className="vd-list__main"
          aria-busy={isFiltering ? 'true' : undefined}
          aria-hidden={mobileFiltersOpen && isMobileViewport ? 'true' : undefined}
        >
          {hasActiveFilters && (
            <div className="vd-active" data-active-filters="">
              {searchQuery && (
                <button type="button" onClick={() => router.push(`/${app.locale}/deals`)}>
                  “{searchQuery}” ✕
                </button>
              )}
              {scopedCategoryLabel && (
                <button type="button" onClick={() => setScopedCategory('')}>
                  {scopedCategoryLabel} ✕
                </button>
              )}
              {saleOnly && (
                <button type="button" onClick={() => handleSwitch('saleOnly', setSaleOnly, false)}>
                  {app.t('onSaleOnly')} ✕
                </button>
              )}
              {inStockOnly && (
                <button type="button" onClick={() => handleSwitch('inStockOnly', setInStockOnly, false)}>
                  {app.t('inStockOnly')} ✕
                </button>
              )}
              {domesticOnly && (
                <button type="button" onClick={() => handleSwitch('domesticOnly', setDomesticOnly, false)}>
                  {app.t('domesticOnlyLabel')} ✕
                </button>
              )}
              {selectedGenders.map((g) => (
                <button
                  key={`ag-${g}`}
                  type="button"
                  onClick={() => toggleMulti('selectedGenders', selectedGenders, setSelectedGenders, g, false)}
                >
                  {genderLabel(g)} ✕
                </button>
              ))}
              {selectedSizes.map((sz) => (
                <button
                  key={`asz-${sz}`}
                  type="button"
                  onClick={() => toggleMulti('selectedSizes', selectedSizes, setSelectedSizes, sz, false)}
                >
                  {sizeDisplayLabel(sz)} ✕
                </button>
              ))}
              {selectedCountry !== 'ALL' && (
                <button type="button" onClick={() => handleCountry('ALL')}>
                  {countryLabel(selectedCountry)} ✕
                </button>
              )}
              {selectedRegions.map((reg) => (
                <button
                  key={`ar-${reg}`}
                  type="button"
                  onClick={() => toggleMulti('selectedRegions', selectedRegions, setSelectedRegions, reg, false)}
                >
                  {reg} ✕
                </button>
              ))}
              {selectedBrands.map((s) => (
                <button
                  key={`ab-${s}`}
                  type="button"
                  onClick={() => toggleMulti('selectedBrands', selectedBrands, setSelectedBrands, s, false)}
                >
                  {brandLabel(s)} ✕
                </button>
              ))}
              {selectedShops.map((s) => (
                <button
                  key={`as-${s}`}
                  type="button"
                  onClick={() => toggleMulti('selectedShops', selectedShops, setSelectedShops, s, false)}
                >
                  {shopLabel(s)} ✕
                </button>
              ))}
              {hasPriceFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setMinPrice('');
                    setMaxPrice('');
                    applyPriceNow(null, '', '');
                  }}
                >
                  {app.market.currencySymbol}
                  {minPrice || 0} – {maxPrice !== '' ? `${app.market.currencySymbol}${maxPrice}` : '∞'} ✕
                </button>
              )}
              <button type="button" className="vd-active__clear" onClick={resetAllFilters}>
                {app.t('clearFilters')}
              </button>
            </div>
          )}

          {searchQuery && catalog.matchMode === 'fuzzy' && catalog.items.length > 0 && (
            <div className="bb-search-hint">{app.t('fuzzySearchNotice', { q: searchQuery })}</div>
          )}

          {catalog.items.length > 0 ? (
            <div className={`vd-list__grid${isFiltering ? ' is-filtering' : ''}`}>
              {catalog.items.map((item, idx) => (
                <ProductCard
                  key={item.slug}
                  product={item}
                  priority={idx < 2}
                  metaMode={mode === 'todays-drops' ? 'today' : sort === 'drop_dollars' ? 'week' : 'shops'}
                />
              ))}
            </div>
          ) : (
            <div className="vd-empty">
              <strong>{app.t('noResults')}</strong>
              <button type="button" className="vd-btn vd-btn--primary" onClick={resetAllFilters}>
                {app.t('resetFilters')}
              </button>
            </div>
          )}

          {catalog.totalPages > 1 && (
            <nav className="vd-pages" aria-label="Pagination">
              <button
                type="button"
                disabled={catalog.page <= 1}
                onClick={() => fetchCatalogWith({}, catalog.page - 1)}
              >
                ←
              </button>
              {paginationItems.map((p, idx) =>
                p === '…' ? (
                  <span key={`gap-${idx}`} className="vd-pages__gap" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    aria-current={p === catalog.page ? 'page' : undefined}
                    onClick={() => fetchCatalogWith({}, p)}
                  >
                    {p}
                  </button>
                )
              )}
              <button
                type="button"
                disabled={catalog.page >= catalog.totalPages}
                onClick={() => fetchCatalogWith({}, catalog.page + 1)}
              >
                →
              </button>
            </nav>
          )}

          {searchQuery && catalog.vendorSearchLinks?.length > 0 && (
            <div className="vd-panel bb-vendor-fallback">
              <div className="vd-stack" style={{ gap: '4px' }}>
                <span className="vd-eyebrow">{app.t('vendorFallbackEyebrow')}</span>
                <strong style={{ fontSize: '15px' }}>
                  {app.t('vendorFallbackTitle', { q: searchQuery })}
                </strong>
              </div>
              <div className="vd-row" style={{ gap: '8px', marginTop: '12px' }}>
                {catalog.vendorSearchLinks.map((shop) => (
                  <a
                    key={shop.slug}
                    href={shop.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vd-chip"
                  >
                    <span>{shop.name}</span>
                    <span className="vd-mono vd-muted" style={{ fontSize: '11px' }}>
                      {shop.province} ↗
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
