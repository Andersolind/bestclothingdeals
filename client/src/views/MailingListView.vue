<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.t('mailingListNavLabel') }}</span>
    </nav>

    <section class="vd-section bb-mailing-section" data-mailing-list-page>
      <!-- One-Click Unsubscribe Confirmation Banner -->
      <div v-if="unsubscribedDone" class="vd-panel bb-mailing-unsub" data-mailing-unsubscribed>
        <span class="vd-eyebrow">MAILING LIST UPDATED</span>
        <h1 class="vd-display-l" style="margin:0">You have been unsubscribed</h1>
        <p class="vd-muted" style="font-size:15px;max-width:600px">
          <strong class="vd-mono">{{ email }}</strong> will no longer receive weekly deals &amp; drops emails.
          Changed your mind? You can re-activate your customized digest anytime below.
        </p>
        <div class="vd-row" style="gap:10px;flex-wrap:wrap">
          <button
            type="button"
            class="vd-btn vd-btn--primary"
            :disabled="saving"
            data-mailing-resubscribe
            @click="handleResubscribe"
          >
            Re-subscribe to Weekly Deals
          </button>
          <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--secondary">
            Browse Deals
          </RouterLink>
        </div>
      </div>

      <div v-else class="bb-mailing-grid">
        <!-- Left Column: Follow & Digest Preferences -->
        <form class="vd-panel bb-mailing-card" @submit.prevent="handleSave">
          <div class="vd-stack" style="gap:6px">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">WEEKLY DEALS &amp; DROPS MAILING LIST · RESEND</span>
              <span
                class="vd-badge"
                :class="subscribed ? 'vd-badge--top' : 'vd-badge--cyan'"
                data-mailing-status-badge
              >
                {{ subscribed ? '✓ Subscribed' : 'Not subscribed yet' }}
              </span>
            </div>
            <h1 class="vd-display-l" style="margin:0">Follow What Matters to You</h1>
            <p class="vd-muted" style="font-size:14.5px;margin:0">
              Choose the clothing categories, brands, boutiques, and discount floor you want tracked. Every Monday we send a personalized digest via Resend with only the drops that match.
            </p>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status" data-mailing-status-msg>
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <!-- Email & Delivery Cadence -->
          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="ml-email">Delivery email</label>
              <input
                id="ml-email"
                v-model="email"
                type="email"
                required
                :readonly="Boolean(app.user?.email || manageToken)"
                placeholder="shopper@example.com"
              />
            </div>
            <div class="vd-form__field">
              <label for="ml-locale">Market &amp; currency</label>
              <select id="ml-locale" v-model="prefLocale" @change="refreshPreview">
                <option value="en-ca">Canada (English · CAD)</option>
                <option value="fr-ca">Canada (Français · CAD)</option>
                <option value="en-us">United States (USD)</option>
                <option value="en-gb">United Kingdom (GBP)</option>
                <option value="pt-pt">Portugal (EUR)</option>
                <option value="it-it">Italy (EUR)</option>
              </select>
            </div>
          </div>

          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="ml-frequency">Email cadence</label>
              <select id="ml-frequency" v-model="frequency" @change="refreshPreview">
                <option value="weekly">Weekly Deals &amp; Drops Digest (Mondays)</option>
                <option value="drops_only">Fresh Price Drops &amp; Record Lows Only</option>
              </select>
            </div>
            <div class="vd-form__field">
              <label for="ml-min-discount">Minimum discount</label>
              <select id="ml-min-discount" v-model.number="minDiscountPct" @change="refreshPreview">
                <option :value="0">Any price / all drops</option>
                <option :value="10">At least 10% off</option>
                <option :value="20">At least 20% off (Recommended)</option>
                <option :value="30">At least 30% off</option>
                <option :value="40">At least 40% off (Deep discounts)</option>
              </select>
            </div>
          </div>

          <label class="bb-auth-check" for="ml-record-lows">
            <input
              id="ml-record-lows"
              v-model="includeRecordLows"
              type="checkbox"
              @change="refreshPreview"
            />
            <span>Always highlight 180-day record lows matching my follows</span>
          </label>

          <!-- 1. Categories Picker -->
          <div class="bb-follow-group">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">1. CATEGORIES TO FOLLOW ({{ followedCategories.length || 'ALL' }})</span>
              <button
                v-if="followedCategories.length"
                type="button"
                class="vd-btn vd-btn--ghost vd-btn--sm"
                @click="followedCategories = []; refreshPreview()"
              >
                Clear
              </button>
            </div>
            <div class="bb-follow-chips" role="group" aria-label="Categories to follow">
              <button
                v-for="cat in options.categories"
                :key="cat.slug"
                type="button"
                class="bb-follow-chip"
                :aria-pressed="followedCategories.includes(cat.slug)"
                :data-ml-cat="cat.slug"
                @click="toggleList(followedCategories, cat.slug)"
              >
                {{ app.locText(cat.name) }}
                <span class="bb-follow-chip__count">{{ cat.dealCount }}</span>
              </button>
            </div>
          </div>

          <!-- 2. Brands Picker -->
          <div class="bb-follow-group">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">2. BRANDS TO FOLLOW ({{ followedBrands.length }})</span>
              <div class="vd-row" style="gap:6px">
                <button
                  v-if="userFollowedBrands.length"
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  data-ml-sync-brands
                  @click="syncFollowedBrands"
                >
                  Sync my {{ userFollowedBrands.length }} followed brands
                </button>
                <button
                  v-if="followedBrands.length"
                  type="button"
                  class="vd-btn vd-btn--ghost vd-btn--sm"
                  @click="followedBrands = []; refreshPreview()"
                >
                  Clear
                </button>
              </div>
            </div>
            <label class="vd-sr" for="ml-brand-search">Filter brands</label>
            <input
              id="ml-brand-search"
              v-model="brandQuery"
              type="search"
              class="vd-facet-search"
              placeholder="Search brands (e.g. Nike, Reigning Champ, ASICS, Kotn…)"
            />
            <div class="bb-follow-chips bb-follow-chips--scroll" role="group" aria-label="Brands to follow">
              <button
                v-for="b in filteredBrands"
                :key="b.slug"
                type="button"
                class="bb-follow-chip"
                :aria-pressed="followedBrands.includes(b.slug)"
                :data-ml-brand="b.slug"
                @click="toggleList(followedBrands, b.slug)"
              >
                {{ b.name }}
                <span class="bb-follow-chip__count">{{ b.dealCount }}</span>
              </button>
            </div>
          </div>

          <!-- 3. Boutiques / Shops Picker -->
          <div class="bb-follow-group">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">3. BOUTIQUES TO FOLLOW ({{ followedShops.length }})</span>
              <button
                v-if="followedShops.length"
                type="button"
                class="vd-btn vd-btn--ghost vd-btn--sm"
                @click="followedShops = []; refreshPreview()"
              >
                Clear
              </button>
            </div>
            <div class="bb-follow-chips bb-follow-chips--scroll" role="group" aria-label="Boutiques to follow">
              <button
                v-for="s in options.shops"
                :key="s.slug"
                type="button"
                class="bb-follow-chip"
                :aria-pressed="followedShops.includes(s.slug)"
                :data-ml-shop="s.slug"
                @click="toggleList(followedShops, s.slug)"
              >
                {{ s.name }}
                <span class="bb-follow-chip__count">{{ s.country }}</span>
              </button>
            </div>
          </div>

          <!-- Actions -->
          <div class="vd-row" style="justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line)">
            <button
              type="submit"
              class="vd-btn vd-btn--primary"
              :disabled="saving"
              data-mailing-save
            >
              {{ saving ? 'Saving…' : subscribed ? 'Save Mailing Preferences' : 'Join Weekly Deals Mailing List' }}
            </button>
            <button
              v-if="subscribed"
              type="button"
              class="vd-btn vd-btn--ghost vd-btn--sm"
              style="color:var(--stop)"
              :disabled="saving"
              data-mailing-unsubscribe-btn
              @click="handleUnsubscribe"
            >
              Unsubscribe
            </button>
          </div>
        </form>

        <!-- Right Column: Live Personalized Digest Preview -->
        <aside class="vd-panel bb-mailing-preview" data-mailing-preview>
          <div class="vd-stack" style="gap:4px">
            <span class="vd-eyebrow">LIVE WEEKLY DIGEST PREVIEW</span>
            <h2 class="vd-heading" style="margin:0">What Your Next Email Looks Like</h2>
            <p class="vd-muted" style="font-size:13.5px;margin:0">
              <template v-if="preview?.hasExplicitFollows && !preview?.usedMarketFallback">
                Showing <strong>{{ preview.deals.length }}</strong> live deals matched directly to your selected follows ({{ preview.strictMatchCount }} total in stock).
              </template>
              <template v-else-if="preview?.usedMarketFallback">
                No deals match every filter right now — your digest will include top market drops until your followed items drop below -{{ minDiscountPct }}%.
              </template>
              <template v-else>
                Following all categories — showing top-scored deals &amp; record lows in {{ preview?.currency || 'CAD' }}.
              </template>
            </p>
          </div>

          <div v-if="preview?.deals?.length" class="bb-mailing-preview__list">
            <RouterLink
              v-for="deal in preview.deals"
              :key="deal.slug"
              :to="`/${app.locale}/product/${deal.slug}`"
              class="bb-mailing-deal"
              data-mailing-preview-item
            >
              <div class="vd-stack" style="gap:4px;min-width:0;flex:1">
                <div class="vd-row" style="gap:6px;flex-wrap:wrap">
                  <span v-if="deal.discountPct > 0" class="bb-status-pill bb-status-pill--warn">
                    -{{ deal.discountPct }}%
                  </span>
                  <span v-if="deal.isRecordLow" class="bb-status-pill bb-status-pill--ok">
                    Record low
                  </span>
                  <span
                    v-for="r in (deal.matchReasons || []).slice(0, 1)"
                    :key="r"
                    class="bb-status-pill bb-status-pill--muted"
                  >
                    {{ r }}
                  </span>
                </div>
                <strong style="font-size:14.5px;color:var(--ink)">
                  {{ deal.brandName }} — {{ app.locText(deal.name) }}
                </strong>
                <span class="vd-mono vd-muted" style="font-size:12.5px">
                  <strong style="color:var(--brand)">{{ deal.formattedPrice }}</strong>
                  <template v-if="deal.regularPrice > deal.bestPrice">
                    · <s>{{ deal.formattedRegularPrice }}</s>
                  </template>
                  · {{ deal.bestShopName }}
                </span>
              </div>
            </RouterLink>
          </div>
          <p v-else class="vd-muted" style="font-size:13.5px">
            Lower the minimum discount or select more categories/brands to see matching deals.
          </p>
        </aside>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { trackEvent } from '../utils/analytics.js';

const app = useAppStore();
const route = useRoute();

const email = ref('');
const prefLocale = ref('en-ca');
const frequency = ref('weekly');
const minDiscountPct = ref(20);
const includeRecordLows = ref(true);
const followedCategories = ref([]);
const followedBrands = ref([]);
const followedShops = ref([]);
const subscribed = ref(false);
const unsubscribedDone = ref(false);

const options = ref({ categories: [], brands: [], shops: [] });
const userFollowedBrands = ref([]);
const preview = ref(null);
const brandQuery = ref('');

const saving = ref(false);
const statusMsg = ref('');
const errorMsg = ref('');

const manageToken = computed(() => String(route.query.token || '').trim());
const unsubscribeToken = computed(() => String(route.query.unsubscribe || '').trim());

const filteredBrands = computed(() => {
  const q = brandQuery.value.trim().toLowerCase();
  const list = options.value.brands || [];
  if (!q) return list.slice(0, 30);
  return list.filter((b) => b.name.toLowerCase().includes(q) || b.slug.includes(q)).slice(0, 30);
});

function toggleList(arr, slug) {
  const idx = arr.indexOf(slug);
  if (idx >= 0) arr.splice(idx, 1);
  else arr.push(slug);
  refreshPreview();
}

function syncFollowedBrands() {
  const merged = new Set([...followedBrands.value, ...userFollowedBrands.value]);
  followedBrands.value = [...merged];
  refreshPreview();
}

async function refreshPreview() {
  try {
    const res = await api.previewNewsletterMatches({
      locale: prefLocale.value,
      frequency: frequency.value,
      minDiscountPct: minDiscountPct.value,
      includeRecordLows: includeRecordLows.value,
      followedCategories: followedCategories.value,
      followedBrands: followedBrands.value,
      followedShops: followedShops.value,
    });
    preview.value = res.matchedDealsPreview;
  } catch {}
}

async function loadPreferences() {
  errorMsg.value = '';
  try {
    if (unsubscribeToken.value) {
      const res = await api.unsubscribeNewsletter({ token: unsubscribeToken.value });
      email.value = res.email || '';
      subscribed.value = false;
      unsubscribedDone.value = true;
      return;
    }

    const res = await api.getNewsletterPreferences({
      locale: app.locale,
      ...(manageToken.value ? { token: manageToken.value } : {}),
    });
    const sub = res.subscriber || {};
    email.value = sub.email || app.user?.email || '';
    prefLocale.value = sub.locale || app.locale || 'en-ca';
    frequency.value = sub.frequency || 'weekly';
    minDiscountPct.value = sub.minDiscountPct ?? 20;
    includeRecordLows.value = sub.includeRecordLows !== false;
    followedCategories.value = [...(sub.followedCategories || [])];
    followedBrands.value = [...(sub.followedBrands || [])];
    followedShops.value = [...(sub.followedShops || [])];
    subscribed.value = Boolean(res.subscribed);
    options.value = res.options || options.value;
    userFollowedBrands.value = res.userFollowedBrands || [];
    preview.value = res.matchedDealsPreview || null;
  } catch (err) {
    errorMsg.value = err.message;
  }
}

async function handleSave() {
  saving.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  try {
    const payload = {
      email: email.value,
      locale: prefLocale.value,
      frequency: frequency.value,
      minDiscountPct: minDiscountPct.value,
      includeRecordLows: includeRecordLows.value,
      followedCategories: followedCategories.value,
      followedBrands: followedBrands.value,
      followedShops: followedShops.value,
      ...(manageToken.value ? { token: manageToken.value } : {}),
    };

    const res = subscribed.value
      ? await api.updateNewsletterPreferences(payload)
      : await api.subscribeNewsletter(payload);

    subscribed.value = true;
    unsubscribedDone.value = false;
    preview.value = res.matchedDealsPreview || preview.value;
    statusMsg.value = res.alreadySubscribed
      ? 'Your weekly deals & drops preferences have been saved!'
      : 'Subscribed! Check your inbox for your personalized weekly drops welcome email.';
    trackEvent('newsletter_signup', {
      locale: prefLocale.value,
      frequency: frequency.value,
      followed_categories: followedCategories.value.length,
      followed_brands: followedBrands.value.length,
      followed_shops: followedShops.value.length,
    });
    app.showToast('Mailing list preferences saved!');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    saving.value = false;
  }
}

async function handleUnsubscribe() {
  saving.value = true;
  errorMsg.value = '';
  try {
    await api.unsubscribeNewsletter(manageToken.value ? { token: manageToken.value } : {});
    subscribed.value = false;
    unsubscribedDone.value = true;
    app.showToast('Unsubscribed from weekly emails.');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    saving.value = false;
  }
}

async function handleResubscribe() {
  unsubscribedDone.value = false;
  await loadPreferences();
  await handleSave();
}

watch(() => [route.query.token, route.query.unsubscribe], () => loadPreferences());

onMounted(() => {
  app.runPageLoad(async () => {
    await app.fetchCurrentUser();
    await loadPreferences();
  });
});
</script>
