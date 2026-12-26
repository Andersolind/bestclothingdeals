<template>
  <div>
    <!-- Breadcrumbs -->
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span v-if="parentCrumb" class="vd-crumbs__item">
        <RouterLink :to="parentCrumb.url">{{ parentCrumb.name }}</RouterLink>
      </span>
      <span class="vd-crumbs__item" aria-current="page">{{ pageTitle }}</span>
    </nav>

    <!-- Brand Follow Pitch when viewing a brand page -->
    <div v-if="brandInfo" style="max-width:1440px;margin:0 auto;padding:0 var(--gutter) 24px">
      <div class="vd-bpitch">
        <span class="vd-bpitch__icon" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </span>
        <div class="vd-bpitch__text">
          <p class="vd-bpitch__title">{{ app.t('followPitchTitle', { brand: brandInfo.name }) }}</p>
          <p class="vd-muted" style="font-size:15px">{{ app.t('followPitchSub', { brand: brandInfo.name }) }}</p>
        </div>
        <button
          type="button"
          class="vd-btn"
          :class="brandInfo.following ? 'vd-btn--secondary' : 'vd-btn--primary'"
          @click="toggleBrandFollow"
        >
          {{ brandInfo.following ? app.t('followingBrand', { brand: brandInfo.name }) : app.t('followBrand', { brand: brandInfo.name }) }}
        </button>
      </div>
    </div>

    <!-- Shop Info Banner when viewing a single shop detail page -->
    <div v-if="shopInfo" style="max-width:1440px;margin:0 auto;padding:0 var(--gutter) 24px">
      <div class="vd-bpitch" data-shop-detail-banner :data-vendor-slug="shopInfo.slug" :data-vendor-country="shopInfo.country || 'CA'">
        <div class="vd-bpitch__text">
          <div class="vd-row" style="gap:8px;margin-bottom:4px">
            <span class="vd-eyebrow">{{ shopInfo.city }}, {{ shopInfo.province }} · {{ shopInfo.country || 'CA' }} ({{ shopInfo.currency || 'CAD' }})</span>
            <span v-if="shopInfo.partner" class="vd-verified-pill vd-verified-pill--partner">★ {{ app.t('partnerBadge') }}</span>
            <span v-else-if="shopInfo.verified" class="vd-verified-pill">✓ {{ app.t('verifiedBadge') }}</span>
          </div>
          <p class="vd-bpitch__title">{{ app.locText(shopInfo.description) || shopInfo.name }}</p>
          <p class="vd-muted" style="font-size:14px">{{ app.locText(shopInfo.shippingNote) }}</p>
        </div>
        <a
          v-if="shopInfo.website && /^https?:\/\//i.test(shopInfo.website)"
          :href="shopInfo.website"
          target="_blank"
          rel="noopener noreferrer"
          class="vd-btn vd-btn--primary"
          data-vendor-website
        >
          {{ app.t('visitShopWebsite') }} ↗
        </a>
      </div>
    </div>

    <!-- Optional Daily Drops Newsletter Callout on Today's Drops page -->
    <div v-if="mode === 'todays-drops'" style="max-width:1440px;margin:0 auto;padding:0 var(--gutter) 24px">
      <div class="vd-panel bb-drops-newsletter-bar" data-todays-drops-newsletter>
        <div class="vd-stack" style="gap:4px;flex:1;min-width:240px">
          <span class="vd-eyebrow">{{ app.t('dailyDropsBannerEyebrow') }}</span>
          <strong style="font-size:17px;color:var(--ink)">{{ app.t('dailyDropsBannerTitle') }}</strong>
          <p class="vd-muted" style="font-size:13.5px;margin:0">{{ app.t('dailyDropsBannerSub') }}</p>
        </div>

        <div v-if="dropsNewsletterDone" class="vd-row" style="gap:10px;flex-wrap:wrap" data-drops-newsletter-done>
          <span class="bb-status-pill bb-status-pill--ok">✓ {{ app.t('newsletterDoneTitle') }}</span>
          <RouterLink :to="`/${app.locale}/mailing-list`" rel="nofollow" class="vd-btn vd-btn--secondary vd-btn--sm">
            {{ app.t('mailingCustomizeBtn') }} →
          </RouterLink>
        </div>

        <form v-else class="bb-drops-newsletter-form" @submit.prevent="submitDropsNewsletter">
          <label class="vd-sr" for="drops-nl-email">{{ app.t('emailLabel') }}</label>
          <input
            id="drops-nl-email"
            v-model="dropsNewsletterEmail"
            type="email"
            required
            class="vd-facet-search"
            style="margin:0;min-width:220px;flex:1"
            :placeholder="app.t('newsletterPlaceholder')"
          />
          <button
            type="submit"
            class="vd-btn vd-btn--primary vd-btn--sm"
            :disabled="dropsNewsletterBusy"
            data-drops-newsletter-submit
          >
            {{ dropsNewsletterBusy ? '…' : app.t('newsletterBtn') }}
          </button>
          <RouterLink :to="`/${app.locale}/mailing-list`" rel="nofollow" class="vd-btn vd-btn--secondary vd-btn--sm">
            {{ app.t('mailingCustomizeBtn') }} →
          </RouterLink>
          <span v-if="dropsNewsletterError" style="color:var(--stop);font-size:12.5px;font-weight:700;flex-basis:100%">
            {{ dropsNewsletterError }}
          </span>
        </form>
      </div>
    </div>

    <!-- Listing Header -->
    <div class="vd-list-head">
      <div class="vd-stack" style="gap:6px;max-width:780px">
        <h1 class="vd-display-l">{{ pageTitle }}</h1>
        <p v-if="categorySeoIntro" class="vd-muted" style="font-size:15px;line-height:1.5;margin:0">
          {{ categorySeoIntro }}
        </p>
        <span class="vd-list-head__count" role="status" aria-live="polite">
          <template v-if="catalog.onSaleTotal > 0">
            {{ app.t('resultsOnSale', { n: catalog.total, sale: catalog.onSaleTotal }) }}
          </template>
          <template v-else>
            {{ app.t('resultsCount', { n: catalog.total }) }}
          </template>
          <template v-if="shopInfo"> · {{ shopInfo.city }}, {{ shopInfo.province }} · {{ app.locText(shopInfo.shippingNote) }}</template>
        </span>
      </div>

      <div class="vd-row bb-catalog-controls">
        <button
          type="button"
          class="vd-btn vd-btn--sm bb-m-filters-btn"
          :class="[
            activeFilterCount > 0 ? 'vd-btn--primary is-active' : 'vd-btn--secondary',
            { 'is-open': isFiltersPanelOpen },
          ]"
          :aria-expanded="isFiltersPanelOpen"
          :data-filters-active="activeFilterCount > 0 ? 'true' : 'false'"
          aria-controls="catalog-filters-panel"
          @click="toggleFiltersPanel"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          <span>{{ app.t('mobileFilters') }}</span>
          <span v-if="activeFilterCount > 0" class="bb-nav__pill">{{ activeFilterCount }}</span>
        </button>
        <label class="vd-sr" for="sort-select">{{ app.t('sortLabel') }}</label>
        <select id="sort-select" v-model="sort" class="vd-select" @change="onSortChange">
          <option v-if="searchQuery" value="relevance">{{ app.t('sortRelevance') }}</option>
          <option value="score">{{ app.t('dealScoreLabel') }} (0–100)</option>
          <option value="discount">{{ app.t('sortDiscount') }}</option>
          <option value="drop_dollars">{{ app.t('sortDropDollars') }}</option>
          <option value="drop_pct">{{ app.t('sortDropPct') }}</option>
          <option value="price_asc">{{ app.t('sortPriceAsc') }}</option>
          <option value="price_desc">{{ app.t('sortPriceDesc') }}</option>
          <option value="shops">{{ app.t('sortShops') }}</option>
        </select>
      </div>
    </div>

    <!-- Local Vendors Strip for the Active Language / Country -->
    <div
      v-if="!fixedShop && catalog.localShops?.length"
      class="bb-local-strip-wrap"
    >
      <div
        class="bb-local-strip"
        data-catalog-local-vendors
        :data-locale="app.locale"
        :data-country="app.country"
      >
        <div class="bb-local-strip__head">
          <span class="vd-eyebrow">{{ app.t('catalogLocalVendorsTitle', { n: catalog.localShops.length }) }}</span>
          <RouterLink :to="`/${app.locale}/shops`" class="vd-link" style="font-size:13px">
            {{ app.t('footerAllShops') }} →
          </RouterLink>
        </div>
        <div class="bb-local-strip__list">
          <RouterLink
            v-for="v in catalog.localShops"
            :key="v.slug"
            :to="`/${app.locale}/shops/${v.slug}`"
            class="vd-chip"
            data-local-vendor-chip
            :data-vendor-slug="v.slug"
            :data-vendor-country="v.country"
          >
            <span>{{ v.name }}</span>
            <span class="vd-mono vd-muted" style="font-size:11px">{{ v.province }}</span>
          </RouterLink>
        </div>
      </div>
    </div>

    <!-- Main 2-Column Catalog Layout -->
    <div class="vd-list" :class="{ 'is-filters-collapsed': !desktopFiltersOpen }">
      <!-- Filter Sidebar (open by default on desktop >= 900px, full-screen sheet on mobile/tablet) -->
      <aside
        id="catalog-filters-panel"
        class="vd-list__side"
        :class="{ 'is-open': mobileFiltersOpen }"
        :aria-label="app.t('filtersTitle')"
      >
        <!-- Mobile Sheet Sticky Header (matches Raveeto-style Filters + circular Close X) -->
        <div class="vd-drawer-head">
          <span class="vd-drawer-head__title">
            <span>{{ app.t('filtersTitle') }}</span>
            <span v-if="activeFilterCount > 0" class="vd-filters__badge">{{ activeFilterCount }}</span>
          </span>
          <div class="vd-drawer-head__actions">
            <button
              v-if="hasActiveFilters"
              type="button"
              class="vd-filters__clear"
              @click="resetAllFilters"
            >
              {{ app.t('clearFilters') }}
            </button>
            <button
              type="button"
              class="vd-drawer-close"
              :aria-label="app.t('closeFilters')"
              @click="mobileFiltersOpen = false"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div class="vd-drawer-body">
          <!-- Facet Filter Panel -->
          <div class="vd-panel vd-filters">
            <div class="vd-filters__head" :class="{ 'is-active': activeFilterCount > 0 }">
              <span class="vd-filters__title">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 6h16M7 12h10M10 18h4" />
                </svg>
                <span>{{ app.t('filtersTitle') }}</span>
                <span v-if="activeFilterCount > 0" class="vd-filters__badge">{{ activeFilterCount }}</span>
              </span>
              <button
                v-if="hasActiveFilters"
                type="button"
                class="vd-filters__clear"
                @click="resetAllFilters"
              >
                {{ app.t('clearFilters') }}
              </button>
            </div>

            <div class="vd-filter">
              <label class="vd-switch-row" :class="{ 'is-active': saleOnly }">
                <span>{{ app.t('onSaleOnly') }}</span>
                <span class="vd-switch-control">
                  <input
                    type="checkbox"
                    role="switch"
                    class="vd-switch-native"
                    :checked="saleOnly"
                    :aria-checked="String(saleOnly)"
                    @change="onSwitchChange('saleOnly', $event)"
                  />
                  <span class="vd-switch-track" :data-checked="String(saleOnly)" aria-hidden="true" />
                </span>
              </label>
              <label class="vd-switch-row" :class="{ 'is-active': inStockOnly }">
                <span>{{ app.t('inStockOnly') }}</span>
                <span class="vd-switch-control">
                  <input
                    type="checkbox"
                    role="switch"
                    class="vd-switch-native"
                    :checked="inStockOnly"
                    :aria-checked="String(inStockOnly)"
                    @change="onSwitchChange('inStockOnly', $event)"
                  />
                  <span class="vd-switch-track" :data-checked="String(inStockOnly)" aria-hidden="true" />
                </span>
              </label>
              <label class="vd-switch-row" :class="{ 'is-active': domesticOnly }">
                <span>{{ app.t('domesticOnlyLabel') }}</span>
                <span class="vd-switch-control">
                  <input
                    type="checkbox"
                    role="switch"
                    class="vd-switch-native"
                    :checked="domesticOnly"
                    :aria-checked="String(domesticOnly)"
                    @change="onSwitchChange('domesticOnly', $event)"
                  />
                  <span class="vd-switch-track" :data-checked="String(domesticOnly)" aria-hidden="true" />
                </span>
              </label>
            </div>

            <!-- Gender Filter (Male vs Female) -->
            <div class="vd-filter" data-filter-gender>
              <h2>{{ app.t('filterGender') }}</h2>
              <label
                v-for="g in genderFacetOptions"
                :key="g.code"
                class="vd-check"
                :class="{ 'is-active': selectedGenders.includes(g.code) }"
              >
                <input
                  type="checkbox"
                  name="catalog-gender"
                  :value="g.code"
                  :checked="selectedGenders.includes(g.code)"
                  @change="onMultiChange(selectedGenders, g.code, $event)"
                />
                <span>{{ genderLabel(g.code) }}</span>
                <span class="vd-count">{{ g.count }}</span>
              </label>
            </div>

            <!-- Size Filter (Search size + XXS to XXL including Small, Medium, Large, X-Large) -->
            <div class="vd-filter" data-filter-size>
              <h2>{{ app.t('filterSize') }}</h2>
              <input
                v-model="sizeSearch"
                type="search"
                class="vd-facet-search"
                :placeholder="app.t('filterSizeSearch')"
                :aria-label="app.t('filterSizeSearch')"
              />
              <div class="vd-size-list">
                <label
                  v-for="sz in filteredSizeFacets"
                  :key="sz.code"
                  class="vd-check"
                  :class="{ 'is-active': selectedSizes.includes(sz.code) }"
                >
                  <input
                    type="checkbox"
                    name="catalog-size"
                    :value="sz.code"
                    :checked="selectedSizes.includes(sz.code)"
                    @change="onMultiChange(selectedSizes, sz.code, $event)"
                  />
                  <span>{{ sizeDisplayLabel(sz.code) }}</span>
                  <span class="vd-count">{{ sz.count }}</span>
                </label>
              </div>
            </div>

            <!-- Country / Market Filter -->
            <div v-if="!fixedShop && catalog.facets.countries?.length > 1" class="vd-filter">
              <h2>{{ app.t('filterCountry') }}</h2>
              <div class="vd-row" style="gap:6px" role="radiogroup" :aria-label="app.t('filterCountry')">
                <label
                  class="vd-chip vd-chip--radio"
                  :class="{ 'is-active': selectedCountry === 'ALL' }"
                >
                  <input
                    type="radio"
                    name="catalog-country"
                    class="vd-chip__input"
                    value="ALL"
                    :checked="selectedCountry === 'ALL'"
                    @change="onCountryChange($event)"
                  />
                  <span>{{ app.t('allCountries') }}</span>
                </label>
                <label
                  v-for="c in catalog.facets.countries"
                  :key="c.code"
                  class="vd-chip vd-chip--radio"
                  :class="{ 'is-active': selectedCountry === c.code }"
                >
                  <input
                    type="radio"
                    name="catalog-country"
                    class="vd-chip__input"
                    :value="c.code"
                    :checked="selectedCountry === c.code"
                    @change="onCountryChange($event)"
                  />
                  <span>{{ countryLabel(c.code) }} <b>{{ c.count }}</b></span>
                </label>
              </div>
            </div>

            <!-- Province / State Region Filter -->
            <div v-if="!fixedShop && visibleRegionFacets.length" class="vd-filter">
              <h2>{{ app.t('filterRegion') }}</h2>
              <label
                v-for="r in visibleRegionFacets"
                :key="r.code"
                class="vd-check"
                :class="{ 'is-active': selectedRegions.includes(r.code) }"
              >
                <input
                  type="checkbox"
                  :value="r.code"
                  :checked="selectedRegions.includes(r.code)"
                  @change="onMultiChange(selectedRegions, r.code, $event)"
                />
                <span>{{ r.code }}</span>
                <span class="vd-count">{{ r.count }}</span>
              </label>
            </div>

            <!-- Price Range -->
            <div class="vd-filter">
              <h2>{{ app.t('filterPrice') }}</h2>
              <form class="vd-range" @submit.prevent="applyPriceNow">
                <label>
                  {{ app.t('min') }}
                  <input
                    v-model="minPrice"
                    type="number"
                    min="0"
                    placeholder="0"
                    @input="onPriceInput"
                    @change="onPriceChange"
                  />
                </label>
                <label>
                  {{ app.t('max') }}
                  <input
                    v-model="maxPrice"
                    type="number"
                    min="0"
                    placeholder="15000"
                    @input="onPriceInput"
                    @change="onPriceChange"
                  />
                </label>
                <button
                  type="submit"
                  class="vd-btn vd-btn--sm"
                  :class="hasPriceFilter ? 'vd-btn--primary is-active' : 'vd-btn--secondary'"
                  :data-price-active="hasPriceFilter ? 'true' : 'false'"
                  style="height:38px"
                >
                  {{ app.t('apply') }}
                </button>
              </form>
            </div>

            <!-- Brand Facets -->
            <div v-if="!fixedBrand && (catalog.facets.brands.length || selectedBrands.length)" class="vd-filter">
              <h2>{{ app.t('filterBrand') }}</h2>
              <input
                v-model="brandSearch"
                type="search"
                class="vd-facet-search"
                :placeholder="app.t('filterBrandSearch')"
                :aria-label="app.t('filterBrandSearch')"
              />
              <label
                v-for="b in filteredBrandFacets"
                :key="b.slug"
                class="vd-check"
                :class="{ 'is-active': selectedBrands.includes(b.slug) }"
              >
                <input
                  type="checkbox"
                  :value="b.slug"
                  :checked="selectedBrands.includes(b.slug)"
                  @change="onMultiChange(selectedBrands, b.slug, $event)"
                />
                <span>{{ b.name }}</span>
                <span class="vd-count">{{ b.count }}</span>
              </label>
            </div>

            <!-- Shop Facets -->
            <div v-if="!fixedShop && (catalog.facets.shops.length || selectedShops.length)" class="vd-filter">
              <h2>{{ app.t('filterShop') }}</h2>
              <input
                v-if="catalog.facets.shops.length > 8"
                v-model="shopSearch"
                type="search"
                class="vd-facet-search"
                :placeholder="app.t('filterShopSearch')"
                :aria-label="app.t('filterShopSearch')"
              />
              <label
                v-for="s in filteredShopFacets"
                :key="s.slug"
                class="vd-check"
                :class="{ 'is-active': selectedShops.includes(s.slug) }"
              >
                <input
                  type="checkbox"
                  :value="s.slug"
                  :checked="selectedShops.includes(s.slug)"
                  @change="onMultiChange(selectedShops, s.slug, $event)"
                />
                <span>{{ s.name }}</span>
                <span class="vd-count">{{ s.count }}</span>
              </label>
            </div>

            <!-- Desktop Live Results Action Footer -->
            <div v-if="activeFilterCount > 0" class="vd-filters__cta-wrap">
              <button
                type="button"
                class="vd-btn vd-btn--primary vd-btn--block is-active vd-filters__see-btn"
                data-see-products-desktop
                @click="scrollToResults"
              >
                {{ seeProductsLabel }}
              </button>
            </div>
          </div>

          <!-- Category Tree (query-scoped when searching, global when browsing) -->
          <div class="vd-panel vd-tree">
            <RouterLink
              v-if="!searchQuery"
              class="vd-tree__row"
              :class="{ 'is-current': !activeCategory }"
              :to="`/${app.locale}/deals`"
              @click="mobileFiltersOpen = false"
            >
              <span>{{ app.t('allDeals') }}</span>
              <span class="vd-tree__count">{{ app.stats.totalProducts || app.stats.dealsCount }}</span>
            </RouterLink>
            <button
              v-else
              type="button"
              class="vd-tree__row vd-tree__btn"
              :class="{ 'is-current': !scopedCategory }"
              @click="setScopedCategory(''); mobileFiltersOpen = false"
            >
              <span>{{ app.t('allDeals') }}</span>
              <span class="vd-tree__count">{{ totalSearchCategoriesCount }}</span>
            </button>

            <template v-for="cat in visibleSidebarCategories" :key="cat.slug">
              <RouterLink
                v-if="!searchQuery"
                class="vd-tree__row"
                :class="{ 'is-current': activeCategory === cat.slug }"
                :to="`/${app.locale}/category/${cat.slug}`"
                @click="mobileFiltersOpen = false"
              >
                <span>{{ app.locText(cat.name) }}</span>
                <span class="vd-tree__count">{{ cat.dealCount }}</span>
              </RouterLink>
              <button
                v-else
                type="button"
                class="vd-tree__row vd-tree__btn"
                :class="{ 'is-current': scopedCategory === cat.slug }"
                @click="setScopedCategory(cat.slug); mobileFiltersOpen = false"
              >
                <span>{{ app.locText(cat.name) }}</span>
                <span class="vd-tree__count">{{ cat.dealCount }}</span>
              </button>

              <template
                v-if="
                  (searchQuery ? true : activeCategory === cat.slug || cat.subcategories.some((s) => s.slug === activeCategory))
                "
              >
                <template
                  v-for="sub in cat.subcategories.filter((s) => s.dealCount > 0 || activeCategory === s.slug || scopedCategory === s.slug)"
                  :key="sub.slug"
                >
                  <RouterLink
                    v-if="!searchQuery"
                    class="vd-tree__row vd-tree__row--d1"
                    :class="{ 'is-current': activeCategory === sub.slug }"
                    :to="`/${app.locale}/category/${sub.slug}`"
                    @click="mobileFiltersOpen = false"
                  >
                    <span>{{ app.locText(sub.name) }}</span>
                    <span class="vd-tree__count">{{ sub.dealCount }}</span>
                  </RouterLink>
                  <button
                    v-else
                    type="button"
                    class="vd-tree__row vd-tree__row--d1 vd-tree__btn"
                    :class="{ 'is-current': scopedCategory === sub.slug }"
                    @click="setScopedCategory(sub.slug); mobileFiltersOpen = false"
                  >
                    <span>{{ app.locText(sub.name) }}</span>
                    <span class="vd-tree__count">{{ sub.dealCount }}</span>
                  </button>
                </template>
              </template>
            </template>
          </div>
        </div>

        <!-- Mobile Sheet Sticky Bottom CTA ("See 356 products") -->
        <div class="vd-drawer-foot">
          <button
            type="button"
            class="vd-btn vd-btn--primary vd-btn--block vd-drawer-see"
            :class="{ 'is-active': activeFilterCount > 0 }"
            data-see-products-btn
            @click="mobileFiltersOpen = false"
          >
            {{ seeProductsLabel }}
          </button>
        </div>
      </aside>

      <!-- Results Column -->
      <section class="vd-list__main" :aria-busy="isFiltering ? 'true' : undefined">
        <!-- Active Filters Pills -->
        <div v-if="hasActiveFilters" class="vd-active" data-active-filters>
          <button v-if="searchQuery" type="button" @click="clearSearch">
            “{{ searchQuery }}” ✕
          </button>
          <button v-if="scopedCategoryLabel" type="button" @click="setScopedCategory('')">
            {{ scopedCategoryLabel }} ✕
          </button>
          <button v-if="saleOnly" type="button" @click="clearSwitch('saleOnly')">
            {{ app.t('onSaleOnly') }} ✕
          </button>
          <button v-if="inStockOnly" type="button" @click="clearSwitch('inStockOnly')">
            {{ app.t('inStockOnly') }} ✕
          </button>
          <button v-if="domesticOnly" type="button" @click="clearSwitch('domesticOnly')">
            {{ app.t('domesticOnlyLabel') }} ✕
          </button>
          <button v-for="g in selectedGenders" :key="`ag-${g}`" type="button" @click="removeMulti(selectedGenders, g)">
            {{ genderLabel(g) }} ✕
          </button>
          <button v-for="sz in selectedSizes" :key="`asz-${sz}`" type="button" @click="removeMulti(selectedSizes, sz)">
            {{ sizeDisplayLabel(sz) }} ✕
          </button>
          <button v-if="selectedCountry !== 'ALL'" type="button" @click="selectCountry('ALL')">
            {{ countryLabel(selectedCountry) }} ✕
          </button>
          <button v-for="reg in selectedRegions" :key="`ar-${reg}`" type="button" @click="removeMulti(selectedRegions, reg)">
            {{ reg }} ✕
          </button>
          <button v-for="slug in selectedBrands" :key="`ab-${slug}`" type="button" @click="removeMulti(selectedBrands, slug)">
            {{ brandLabel(slug) }} ✕
          </button>
          <button v-for="slug in selectedShops" :key="`as-${slug}`" type="button" @click="removeMulti(selectedShops, slug)">
            {{ shopLabel(slug) }} ✕
          </button>
          <button v-if="hasPriceFilter" type="button" @click="clearPriceFilter">
            {{ app.market.currencySymbol }}{{ minPrice || 0 }} – {{ maxPrice !== '' ? `${app.market.currencySymbol}${maxPrice}` : '∞' }} ✕
          </button>
          <button type="button" class="vd-active__clear" @click="resetAllFilters">
            {{ app.t('clearFilters') }}
          </button>
        </div>

        <!-- Fuzzy / Synonym search hint -->
        <div v-if="searchQuery && catalog.matchMode === 'fuzzy' && catalog.items.length" class="bb-search-hint">
          {{ app.t('fuzzySearchNotice', { q: searchQuery }) }}
        </div>

        <!-- Product Grid -->
        <div v-if="catalog.items.length" class="vd-list__grid" :class="{ 'is-filtering': isFiltering }">
          <ProductCard
            v-for="item in catalog.items"
            :key="item.slug"
            :product="item"
            :meta-mode="mode === 'todays-drops' ? 'today' : sort === 'drop_dollars' ? 'week' : 'shops'"
          />
        </div>

        <div v-else-if="hasLoaded" class="vd-empty">
          <strong>{{ app.t('noResults') }}</strong>
          <button type="button" class="vd-btn vd-btn--primary" @click="resetAllFilters">
            {{ app.t('resetFilters') }}
          </button>
        </div>

        <!-- Smart Windowed Pagination -->
        <nav v-if="catalog.totalPages > 1" class="vd-pages" aria-label="Pagination">
          <button type="button" :disabled="catalog.page <= 1" @click="fetchCatalog(catalog.page - 1)">
            {{ app.t('prevPage') }}
          </button>
          <template v-for="(entry, idx) in paginationItems" :key="`pg-${idx}-${entry}`">
            <span v-if="entry === '…'" class="vd-pages__dots" aria-hidden="true">…</span>
            <button
              v-else
              type="button"
              :aria-current="entry === catalog.page ? 'page' : undefined"
              @click="fetchCatalog(entry)"
            >
              {{ entry }}
            </button>
          </template>
          <button type="button" :disabled="catalog.page >= catalog.totalPages" @click="fetchCatalog(catalog.page + 1)">
            {{ app.t('nextPage') }}
          </button>
        </nav>

        <!-- Live Multi-Shop Search Fallback Strip (for any search query) -->
        <div v-if="searchQuery && catalog.vendorSearchLinks?.length" class="bb-vendor-fallback">
          <div class="vd-stack" style="gap:4px">
            <h2 class="bb-vendor-fallback__title">{{ app.t('vendorFallbackTitle', { q: searchQuery }) }}</h2>
            <p class="vd-muted" style="font-size:13.5px;margin:0">{{ app.t('vendorFallbackSub') }}</p>
          </div>
          <div class="bb-vendor-fallback__links">
            <a
              v-for="shop in catalog.vendorSearchLinks"
              :key="shop.slug"
              :href="shop.url"
              target="_blank"
              rel="noopener noreferrer"
              class="vd-chip"
            >
              <span>{{ shop.name }}</span>
              <span class="vd-mono vd-muted" style="font-size:11px">{{ shop.province }} ↗</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { COUNTRY_LABELS, getNativeLocalesForCountries } from '../config/markets.js';
import { getCategorySeoTopic, getBrandSeoTopic } from '../config/seoTopicCopy.js';
import {
  applySeo,
  SITE_ORIGIN,
  INDEX_ROBOTS,
  NOINDEX_ROBOTS,
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  buildItemListJsonLd,
} from '../utils/seo.js';
import ProductCard from '../components/ProductCard.vue';

const props = defineProps({
  mode: { type: String, default: 'deals' }, // deals | category | search | todays-drops | brand | shop
});

const route = useRoute();
const router = useRouter();
const app = useAppStore();

const catalog = ref({
  items: [],
  total: 0,
  onSaleTotal: 0,
  page: 1,
  totalPages: 1,
  matchMode: 'all',
  vendorSearchLinks: [],
  localShops: [],
  facets: { brands: [], shops: [], countries: [], regions: [], genders: [], sizes: [], categories: [] },
});
const dropsNewsletterEmail = ref(app.user?.email || '');
const dropsNewsletterBusy = ref(false);
const dropsNewsletterDone = ref(false);
const dropsNewsletterError = ref('');

watch(
  () => app.user?.email,
  (next) => {
    if (next && !dropsNewsletterEmail.value) dropsNewsletterEmail.value = next;
  }
);

async function submitDropsNewsletter() {
  dropsNewsletterError.value = '';
  dropsNewsletterBusy.value = true;
  try {
    await api.subscribeNewsletter({
      email: dropsNewsletterEmail.value,
      locale: app.locale,
      frequency: 'daily',
      followedBrands: app.followedBrands || [],
    });
    dropsNewsletterDone.value = true;
    app.showToast(app.t('newsletterDoneTitle'));
  } catch (err) {
    dropsNewsletterError.value = err.message;
  } finally {
    dropsNewsletterBusy.value = false;
  }
}
const brandInfo = ref(null);
const shopInfo = ref(null);
const hasLoaded = ref(false);
const isFiltering = ref(false);
let fetchSeq = 0;
let priceTimer = null;

const sort = ref('discount');
const saleOnly = ref(false);
const inStockOnly = ref(false);
const domesticOnly = ref(false);
const selectedCountry = ref('ALL');
const selectedRegions = ref([]);
const selectedGenders = ref([]);
const selectedSizes = ref([]);
const minPrice = ref('');
const maxPrice = ref('');
const selectedBrands = ref([]);
const selectedShops = ref([]);
const mobileFiltersOpen = ref(false);
const desktopFiltersOpen = ref(true);
const isMobileViewport = ref(
  typeof window !== 'undefined' ? window.matchMedia('(max-width: 899px)').matches : false
);
const isFiltersPanelOpen = computed(() =>
  isMobileViewport.value ? mobileFiltersOpen.value : desktopFiltersOpen.value
);

let mobileMediaQuery = null;
function onViewportMediaChange(e) {
  isMobileViewport.value = e.matches;
}

function onDrawerKeydown(e) {
  if (e.key === 'Escape' && mobileFiltersOpen.value) {
    mobileFiltersOpen.value = false;
  }
}

watch(mobileFiltersOpen, (open) => {
  if (typeof document !== 'undefined') {
    document.body.style.overflow = open && isMobileViewport.value ? 'hidden' : '';
  }
});

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onDrawerKeydown);
    if (window.matchMedia) {
      mobileMediaQuery = window.matchMedia('(max-width: 899px)');
      isMobileViewport.value = mobileMediaQuery.matches;
      if (mobileMediaQuery.addEventListener) {
        mobileMediaQuery.addEventListener('change', onViewportMediaChange);
      } else if (mobileMediaQuery.addListener) {
        mobileMediaQuery.addListener(onViewportMediaChange);
      }
    }
  }
});

onBeforeUnmount(() => {
  if (priceTimer) {
    clearTimeout(priceTimer);
    priceTimer = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onDrawerKeydown);
  }
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
  if (mobileMediaQuery) {
    if (mobileMediaQuery.removeEventListener) {
      mobileMediaQuery.removeEventListener('change', onViewportMediaChange);
    } else if (mobileMediaQuery.removeListener) {
      mobileMediaQuery.removeListener(onViewportMediaChange);
    }
  }
});

function toggleFiltersPanel() {
  if (isMobileViewport.value) {
    mobileFiltersOpen.value = !mobileFiltersOpen.value;
  } else {
    desktopFiltersOpen.value = !desktopFiltersOpen.value;
  }
}

const knownBrandNames = new Map();
const knownShopNames = new Map();

function rememberFacetLabels(facets) {
  for (const b of facets?.brands || []) {
    if (b.slug && b.name) knownBrandNames.set(b.slug, b.name);
  }
  for (const s of facets?.shops || []) {
    if (s.slug && s.name) knownShopNames.set(s.slug, s.name);
  }
}

function brandLabel(slug) {
  return (
    catalog.value.facets.brands?.find((b) => b.slug === slug)?.name ||
    knownBrandNames.get(slug) ||
    slug
  );
}

function shopLabel(slug) {
  return (
    catalog.value.facets.shops?.find((s) => s.slug === slug)?.name ||
    knownShopNames.get(slug) ||
    slug
  );
}

const hasPriceFilter = computed(
  () => String(minPrice.value ?? '').trim() !== '' || String(maxPrice.value ?? '').trim() !== ''
);

const activeFilterCount = computed(() => {
  let c =
    selectedBrands.value.length +
    selectedShops.value.length +
    selectedRegions.value.length +
    selectedGenders.value.length +
    selectedSizes.value.length;
  if (scopedCategory.value) c += 1;
  if (saleOnly.value) c += 1;
  if (inStockOnly.value) c += 1;
  if (domesticOnly.value) c += 1;
  if (selectedCountry.value && selectedCountry.value !== 'ALL') c += 1;
  if (hasPriceFilter.value) c += 1;
  return c;
});
const brandSearch = ref('');
const shopSearch = ref('');
const sizeSearch = ref('');

const CORE_SIZES = new Set(['S', 'M', 'L', 'XL']);
const FULL_SIZE_ORDER = ['XXS', 'XS', 'XS/S', 'S', 'S/M', 'M', 'M/L', 'L', 'L/XL', 'XL', 'XL/XXL', 'XXL'];

function genderLabel(code) {
  if (code === 'male') return app.t('genderMale');
  if (code === 'female') return app.t('genderFemale');
  return app.t('genderAll');
}

function sizeDisplayLabel(code) {
  if (code === 'S') return `${app.t('sizeSmall')} (S)`;
  if (code === 'M') return `${app.t('sizeMedium')} (M)`;
  if (code === 'L') return `${app.t('sizeLarge')} (L)`;
  if (code === 'XL') return `${app.t('sizeXLarge')} (XL)`;
  return code;
}

const seeProductsLabel = computed(() => {
  const n = catalog.value.total || 0;
  return n === 1 ? app.t('seeProductOne') : app.t('seeProductsCount', { n });
});

function scrollToResults() {
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

const genderFacetOptions = computed(() => {
  const list = catalog.value.facets.genders || [];
  if (list.length) return list;
  return [
    { code: 'male', count: 0 },
    { code: 'female', count: 0 },
  ];
});

const filteredSizeFacets = computed(() => {
  const rawList = catalog.value.facets.sizes || [];
  const byCode = new Map(rawList.map((s) => [s.code, s]));
  const ordered = FULL_SIZE_ORDER.map((code) => byCode.get(code) || { code, count: 0 }).filter(
    (s) => s.count > 0 || CORE_SIZES.has(s.code) || selectedSizes.value.includes(s.code)
  );
  const q = sizeSearch.value.trim().toLowerCase();
  if (!q) return ordered;
  return ordered.filter((s) => {
    const label = sizeDisplayLabel(s.code).toLowerCase();
    return s.code.toLowerCase().includes(q) || label.includes(q);
  });
});

function countryLabel(code) {
  const entry = COUNTRY_LABELS[code];
  return entry ? app.locText(entry) : code;
}

const activeCategory = computed(() => (props.mode === 'category' ? String(route.params.slug || '') : ''));
const scopedCategory = computed(() => String(route.query.category || ''));
const effectiveCategory = computed(() => activeCategory.value || scopedCategory.value);
const fixedBrand = computed(() => (props.mode === 'brand' ? String(route.params.slug || '') : ''));
const fixedShop = computed(() => (props.mode === 'shop' ? String(route.params.slug || '') : ''));
const searchQuery = computed(() => String(route.query.q || ''));

const categorySeoTopic = computed(() => {
  if (props.mode === 'category' && activeCategory.value) {
    return getCategorySeoTopic(activeCategory.value, app.lang);
  }
  return null;
});

const categorySeoIntro = computed(() => categorySeoTopic.value?.summary || '');

const visibleSidebarCategories = computed(() => {
  const list = catalog.value.facets.categories || [];
  if (!searchQuery.value) return list;
  return list.filter((c) => c.dealCount > 0 || scopedCategory.value === c.slug || c.subcategories.some((s) => s.slug === scopedCategory.value));
});

const totalSearchCategoriesCount = computed(() =>
  (catalog.value.facets.categories || []).reduce((sum, c) => sum + (c.dealCount || 0), 0)
);

const scopedCategoryLabel = computed(() => {
  if (!scopedCategory.value) return '';
  for (const cat of catalog.value.facets.categories || app.categories) {
    if (cat.slug === scopedCategory.value) return app.locText(cat.name);
    const sub = cat.subcategories?.find((s) => s.slug === scopedCategory.value);
    if (sub) return app.locText(sub.name);
  }
  return scopedCategory.value;
});

const visibleRegionFacets = computed(() => {
  const list = catalog.value.facets.regions || [];
  const byCode = new Map(list.map((r) => [r.code, r]));
  const selected = selectedRegions.value.map((code) => byCode.get(code) || { code, count: 0 });
  const selectedSet = new Set(selectedRegions.value);
  const rest = list.filter((r) => !selectedSet.has(r.code)).slice(0, Math.max(0, 10 - selected.length));
  return [...selected, ...rest];
});

const filteredBrandFacets = computed(() => {
  const q = brandSearch.value.trim().toLowerCase();
  const list = catalog.value.facets.brands || [];
  if (q) return list.filter((b) => b.name.toLowerCase().includes(q));
  const bySlug = new Map(list.map((b) => [b.slug, b]));
  const selected = selectedBrands.value.map(
    (slug) => bySlug.get(slug) || { slug, name: brandLabel(slug), count: 0 }
  );
  const selectedSet = new Set(selectedBrands.value);
  const rest = list.filter((b) => !selectedSet.has(b.slug)).slice(0, Math.max(0, 14 - selected.length));
  return [...selected, ...rest];
});

const filteredShopFacets = computed(() => {
  const q = shopSearch.value.trim().toLowerCase();
  const list = catalog.value.facets.shops || [];
  if (q) return list.filter((s) => s.name.toLowerCase().includes(q));
  const bySlug = new Map(list.map((s) => [s.slug, s]));
  const selected = selectedShops.value.map(
    (slug) => bySlug.get(slug) || { slug, name: shopLabel(slug), count: 0 }
  );
  const selectedSet = new Set(selectedShops.value);
  const local = list.filter((s) => !selectedSet.has(s.slug) && (s.country || 'CA') === app.country);
  const remainingSlots = Math.max(0, 14 - selected.length);
  if (local.length >= remainingSlots) return [...selected, ...local];
  const localSlugs = new Set(local.map((s) => s.slug));
  const rest = list
    .filter((s) => !selectedSet.has(s.slug) && !localSlugs.has(s.slug))
    .slice(0, Math.max(0, remainingSlots - local.length));
  return [...selected, ...local, ...rest];
});

const paginationItems = computed(() => {
  const total = catalog.value.totalPages || 1;
  const current = catalog.value.page || 1;
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…');
    out.push(sorted[i]);
  }
  return out;
});

const hasActiveFilters = computed(
  () => Boolean(searchQuery.value) || activeFilterCount.value > 0
);

const pageTitle = computed(() => {
  if (props.mode === 'todays-drops') return app.t('navTodaysDrops');
  if (props.mode === 'search') {
    return searchQuery.value ? app.t('searchFor', { q: searchQuery.value }) : app.t('searchResults');
  }
  if (props.mode === 'brand' && brandInfo.value) {
    return scopedCategoryLabel.value ? `${brandInfo.value.name} — ${scopedCategoryLabel.value}` : brandInfo.value.name;
  }
  if (props.mode === 'shop' && shopInfo.value) return shopInfo.value.name;
  if (props.mode === 'category' && activeCategory.value) {
    for (const cat of catalog.value.facets.categories || app.categories) {
      if (cat.slug === activeCategory.value) return app.locText(cat.name);
      const sub = cat.subcategories?.find((s) => s.slug === activeCategory.value);
      if (sub) return app.locText(sub.name);
    }
  }
  return app.t('allDeals');
});

async function fetchCatalog(page = 1) {
  const seq = ++fetchSeq;
  isFiltering.value = true;
  const minStr = String(minPrice.value ?? '').trim();
  const maxStr = String(maxPrice.value ?? '').trim();
  const params = {
    page,
    limit: 16,
    sort: sort.value,
    locale: app.locale,
    lang: app.lang,
    q: searchQuery.value || undefined,
    category: effectiveCategory.value || undefined,
    country: selectedCountry.value !== 'ALL' ? selectedCountry.value : undefined,
    region: selectedRegions.value.length ? selectedRegions.value.join(',') : undefined,
    gender: selectedGenders.value.length ? selectedGenders.value.join(',') : undefined,
    size: selectedSizes.value.length ? selectedSizes.value.join(',') : undefined,
    domesticOnly: domesticOnly.value ? '1' : undefined,
    brand: fixedBrand.value || (selectedBrands.value.length ? selectedBrands.value.join(',') : undefined),
    shop: fixedShop.value || (selectedShops.value.length ? selectedShops.value.join(',') : undefined),
    sale: saleOnly.value ? '1' : undefined,
    inStock: inStockOnly.value ? '1' : undefined,
    todaysDrops: props.mode === 'todays-drops' ? '1' : undefined,
    minPrice: minStr !== '' ? minStr : undefined,
    maxPrice: maxStr !== '' ? maxStr : undefined,
  };
  try {
    const data = await api.getProducts(params);
    if (seq !== fetchSeq) return;
    rememberFacetLabels(data.facets);
    catalog.value = data;
    hasLoaded.value = true;
  } finally {
    if (seq === fetchSeq) {
      isFiltering.value = false;
    }
  }
}

async function loadMetaAndData() {
  hasLoaded.value = false;
  brandInfo.value = null;
  shopInfo.value = null;
  const defaultSort =
    props.mode === 'search'
      ? 'relevance'
      : props.mode === 'todays-drops'
        ? 'drop_pct'
        : 'discount';
  sort.value = String(route.query.sort || defaultSort);
  saleOnly.value = route.query.sale === '1';

  await app.runPageLoad(async () => {
    const tasks = [fetchCatalog(1).catch(() => {})];
    if (fixedBrand.value) {
      const slug = fixedBrand.value;
      tasks.push(
        api
          .getBrand(slug)
          .then((info) => {
            if (fixedBrand.value === slug) brandInfo.value = info;
          })
          .catch(() => {})
      );
    }
    if (fixedShop.value) {
      const slug = fixedShop.value;
      tasks.push(
        api
          .getShop(slug)
          .then((info) => {
            if (fixedShop.value === slug) shopInfo.value = info;
          })
          .catch(() => {})
      );
    }
    try {
      await Promise.all(tasks);
    } finally {
      hasLoaded.value = true;
    }
  });
}

watch(
  () => [
    props.mode,
    route.params.slug,
    route.query.q,
    route.query.category,
    route.query.country,
    route.query.gender,
    route.query.size,
    route.query.sort,
    route.query.sale,
    app.locale,
  ],
  () => {
    if (priceTimer) {
      clearTimeout(priceTimer);
      priceTimer = null;
    }
    selectedBrands.value = [];
    selectedShops.value = [];
    selectedRegions.value = [];
    selectedGenders.value = String(route.query.gender || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s === 'male' || s === 'female');
    selectedSizes.value = String(route.query.size || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => FULL_SIZE_ORDER.includes(s));
    inStockOnly.value = route.query.inStock === '1';
    domesticOnly.value = route.query.domesticOnly === '1';
    minPrice.value = route.query.minPrice ? String(route.query.minPrice) : '';
    maxPrice.value = route.query.maxPrice ? String(route.query.maxPrice) : '';
    brandSearch.value = '';
    shopSearch.value = '';
    sizeSearch.value = '';
    selectedCountry.value = String(route.query.country || 'ALL').toUpperCase();
    loadMetaAndData();
  },
  { immediate: true }
);

const parentCrumb = computed(() => {
  if (props.mode === 'brand' && fixedBrand.value) {
    return { name: app.t('navBrands'), url: `/${app.locale}/brands` };
  }
  if (props.mode === 'shop' && fixedShop.value) {
    return { name: app.t('navShops'), url: `/${app.locale}/shops` };
  }
  if (props.mode === 'category' && activeCategory.value) {
    for (const cat of catalog.value.facets.categories || app.categories) {
      if (cat.subcategories?.some((s) => s.slug === activeCategory.value)) {
        return { name: app.locText(cat.name), url: `/${app.locale}/category/${cat.slug}` };
      }
    }
  }
  return null;
});

watch(
  () => [pageTitle.value, parentCrumb.value, catalog.value.total, catalog.value.items, app.locale, route.path, brandInfo.value, shopInfo.value],
  () => {
    const count = catalog.value.total || 0;
    const title = `${pageTitle.value} — ${app.t('seoCatalogSuffix')} | Best Clothing Deals`;
    const shopLocation = shopInfo.value ? ` (${shopInfo.value.city}, ${shopInfo.value.province})` : '';
    const brandTopic =
      props.mode === 'brand' && brandInfo.value
        ? getBrandSeoTopic(brandInfo.value.name, {
            lang: app.lang,
            count,
            curr: app.currency,
          })
        : null;
    const description =
      categorySeoTopic.value?.summary ||
      brandTopic?.summary ||
      app.t('seoCatalogDesc', {
        title: pageTitle.value,
        loc: shopLocation,
        count,
        curr: app.currency,
      });
    const aboutTopics =
      categorySeoTopic.value?.about ||
      brandTopic?.about ||
      (shopInfo.value
        ? [shopInfo.value.name, `${shopInfo.value.city} clothing boutique`, `${pageTitle.value} deals`]
        : null);
    const robots = props.mode === 'search' ? NOINDEX_ROBOTS : INDEX_ROBOTS;
    const cleanRoutePath = route.path.replace(/\/+$/, '');
    const shopNativeLocales =
      props.mode === 'shop' && shopInfo.value
        ? getNativeLocalesForCountries([shopInfo.value.country || 'CA'])
        : null;
    const canonicalLocale =
      shopNativeLocales && !shopNativeLocales.includes(app.locale)
        ? shopNativeLocales[0]
        : app.locale;
    const canonicalPath =
      props.mode === 'shop' && shopInfo.value
        ? `/${canonicalLocale}/shops/${shopInfo.value.slug}`
        : cleanRoutePath;
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;

    const crumbTrail = [{ name: 'Best Clothing Deals', url: `/${app.locale}` }];
    if (parentCrumb.value) crumbTrail.push(parentCrumb.value);
    crumbTrail.push({ name: pageTitle.value, url: route.path });
    const crumbs = buildBreadcrumbJsonLd(crumbTrail, canonicalUrl);

    const listedProducts = (catalog.value.items || []).slice(0, 16).map((item) => {
      const rawName = app.locText(item.name);
      const name =
        item.brandName && !rawName.toLowerCase().startsWith(item.brandName.toLowerCase())
          ? `${item.brandName} ${rawName}`
          : rawName;
      return {
        name,
        url: `/${app.locale}/product/${item.slug}`,
      };
    });
    const itemList = listedProducts.length
      ? buildItemListJsonLd({
          id: `${canonicalUrl}#itemlist`,
          name: pageTitle.value,
          items: listedProducts,
        })
      : null;

    const firstImg = catalog.value.items?.[0]?.image;
    const graph = [
      buildCollectionJsonLd({
        name: pageTitle.value,
        description,
        path: route.path,
        locale: app.locale,
        breadcrumbId: crumbs['@id'],
        mainEntityId: itemList ? itemList['@id'] : null,
        about: aboutTopics,
      }),
    ];
    if (itemList) graph.push(itemList);
    graph.push(crumbs);

    applySeo({
      title,
      description,
      path: route.path,
      canonicalPath,
      alternateLocales: shopNativeLocales,
      locale: app.locale,
      robots,
      image: firstImg || undefined,
      imageAlt: pageTitle.value,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': graph,
      },
    });
  },
  { immediate: true, flush: 'post' }
);

function setScopedCategory(slug) {
  const nextQuery = { ...route.query };
  if (slug) nextQuery.category = slug;
  else delete nextQuery.category;
  router.push({ path: route.path, query: nextQuery });
}

function onSortChange() {
  fetchCatalog(1);
}

function selectCountry(code) {
  selectedCountry.value = code;
  selectedRegions.value = [];
  fetchCatalog(1);
}

function onCountryChange(event) {
  selectCountry(String(event?.target?.value || 'ALL').toUpperCase());
}

function onSwitchChange(key, event) {
  const checked = Boolean(event?.target?.checked);
  if (key === 'saleOnly') saleOnly.value = checked;
  if (key === 'inStockOnly') inStockOnly.value = checked;
  if (key === 'domesticOnly') domesticOnly.value = checked;
  fetchCatalog(1);
}

function clearSwitch(key) {
  if (key === 'saleOnly') saleOnly.value = false;
  if (key === 'inStockOnly') inStockOnly.value = false;
  if (key === 'domesticOnly') domesticOnly.value = false;
  fetchCatalog(1);
}

function onMultiChange(list, slug, event) {
  const checked = Boolean(event?.target?.checked);
  const idx = list.indexOf(slug);
  if (checked && idx < 0) list.push(slug);
  else if (!checked && idx >= 0) list.splice(idx, 1);
  fetchCatalog(1);
}

function removeMulti(list, slug) {
  const idx = list.indexOf(slug);
  if (idx >= 0) {
    list.splice(idx, 1);
    fetchCatalog(1);
  }
}

function onPriceInput() {
  if (priceTimer) clearTimeout(priceTimer);
  priceTimer = setTimeout(() => {
    priceTimer = null;
    fetchCatalog(1);
  }, 200);
}

function onPriceChange() {
  applyPriceNow();
}

function applyPriceNow() {
  if (priceTimer) {
    clearTimeout(priceTimer);
    priceTimer = null;
  }
  fetchCatalog(1);
}

function clearPriceFilter() {
  if (priceTimer) {
    clearTimeout(priceTimer);
    priceTimer = null;
  }
  minPrice.value = '';
  maxPrice.value = '';
  fetchCatalog(1);
}

function clearSearch() {
  router.push(`/${app.locale}/deals`);
}

function resetAllFilters() {
  if (priceTimer) {
    clearTimeout(priceTimer);
    priceTimer = null;
  }
  saleOnly.value = false;
  inStockOnly.value = false;
  domesticOnly.value = false;
  selectedCountry.value = 'ALL';
  selectedRegions.value = [];
  selectedGenders.value = [];
  selectedSizes.value = [];
  minPrice.value = '';
  maxPrice.value = '';
  selectedBrands.value = [];
  selectedShops.value = [];
  brandSearch.value = '';
  shopSearch.value = '';
  sizeSearch.value = '';
  if (searchQuery.value || scopedCategory.value) {
    router.push(`/${app.locale}/deals`);
  } else {
    fetchCatalog(1);
  }
}

async function toggleBrandFollow() {
  if (!brandInfo.value) return;
  const res = await api.toggleFollowBrand(brandInfo.value.slug);
  brandInfo.value.following = res.following;
  app.followedBrands = res.followedBrands;
  app.showToast(
    res.following
      ? app.t('followingBrand', { brand: brandInfo.value.name })
      : brandInfo.value.name
  );
}
</script>
