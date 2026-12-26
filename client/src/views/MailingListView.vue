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
        <span class="vd-eyebrow">NEWSLETTER UPDATED</span>
        <h1 class="vd-display-l" style="margin:0">You have been unsubscribed</h1>
        <p class="vd-muted" style="font-size:15px;max-width:600px">
          <strong class="vd-mono">{{ email }}</strong> will no longer receive Daily Drops Newsletter emails.
          You can still browse every page on Best Clothing Deals freely — or re-activate your daily drops email anytime below.
        </p>
        <div class="vd-row" style="gap:10px;flex-wrap:wrap">
          <button
            type="button"
            class="vd-btn vd-btn--primary"
            :disabled="saving"
            data-mailing-resubscribe
            @click="handleResubscribe"
          >
            Re-subscribe to Daily Drops
          </button>
          <RouterLink :to="`/${app.locale}/todays-drops`" class="vd-btn vd-btn--secondary">
            Browse Today’s Drops
          </RouterLink>
          <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--secondary">
            Browse All Deals
          </RouterLink>
        </div>
      </div>

      <div v-else class="bb-mailing-grid">
        <!-- Left Column: Daily Drops Newsletter Signup & Follow Preferences -->
        <form class="vd-panel bb-mailing-card" @submit.prevent="handleSave">
          <div class="vd-stack" style="gap:6px">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">DAILY DROPS NEWSLETTER · OPTIONAL SIGN-UP</span>
              <span
                class="vd-badge"
                :class="subscribed ? 'vd-badge--top' : 'vd-badge--cyan'"
                data-mailing-status-badge
              >
                {{ subscribed ? '✓ Subscribed' : 'Free daily email' }}
              </span>
            </div>
            <h1 class="vd-display-l" style="margin:0">Daily Drops &amp; Deal Details in Your Inbox</h1>
            <p class="vd-muted" style="font-size:14.5px;margin:0">
              Every page on Best Clothing Deals is completely open to browse without signing up. Join here only if you want our daily email showing verified price drops, exact dollar savings, 180-day record lows, sizes in stock, and boutique shipping details.
            </p>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status" data-mailing-status-msg>
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <!-- Email & Market -->
          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="ml-email">Delivery email</label>
              <input
                id="ml-email"
                v-model="email"
                type="email"
                required
                :readonly="Boolean(app.user?.email || manageToken)"
                placeholder="info@bestclothingdeals.ca"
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

          <!-- Cadence & Discount Threshold -->
          <div class="vd-form__row">
            <div class="vd-form__field">
              <label for="ml-frequency">Newsletter cadence</label>
              <select id="ml-frequency" v-model="frequency" data-ml-frequency @change="refreshPreview">
                <option value="daily">Daily Drops Newsletter (Every morning)</option>
                <option value="drops_only">Daily Fresh Drops &amp; 180d Record Lows Only</option>
                <option value="weekly">Weekly Roundup (Mondays)</option>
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
            <span>Always include 180-day record lows matching my follows</span>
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
              {{ saving ? 'Saving…' : subscribed ? 'Save Daily Newsletter Preferences' : 'Join Daily Drops Newsletter' }}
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

        <!-- Right Column: Live Detailed Daily Email Preview -->
        <aside class="vd-panel bb-mailing-preview" data-mailing-preview>
          <div class="vd-stack" style="gap:8px">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">LIVE DAILY EMAIL PREVIEW</span>
              <div class="vd-toggle" role="group" aria-label="Email preview mode">
                <button
                  type="button"
                  :aria-pressed="previewView === 'details'"
                  data-preview-mode="details"
                  @click="previewView = 'details'"
                >
                  Drop Details
                </button>
                <button
                  type="button"
                  :aria-pressed="previewView === 'email'"
                  data-preview-mode="email"
                  @click="previewView = 'email'"
                >
                  Exact Email
                </button>
              </div>
            </div>

            <h2 class="vd-heading" style="margin:0">What Shows Up in Your Email</h2>

            <!-- Email Subject & Edition Metadata Bar -->
            <div v-if="emailPreview?.subject" class="bb-email-meta" data-email-preview-meta>
              <div class="bb-email-meta__row">
                <span class="bb-email-meta__label">Subject:</span>
                <strong data-email-preview-subject>{{ emailPreview.subject }}</strong>
              </div>
              <div v-if="emailPreview.editionDateFormatted" class="bb-email-meta__row">
                <span class="bb-email-meta__label">Edition:</span>
                <span class="vd-mono">{{ emailPreview.editionDateFormatted }} · {{ preview?.currency || 'CAD' }}</span>
              </div>
            </div>

            <!-- Live Market Briefing Telemetry -->
            <div v-if="preview?.marketBriefing" class="bb-briefing-grid" data-email-briefing>
              <div class="bb-briefing-stat">
                <strong>{{ preview.marketBriefing.freshDropsCount }}</strong>
                <span>Today’s drops</span>
              </div>
              <div class="bb-briefing-stat">
                <strong>{{ preview.marketBriefing.recordLowsCount }}</strong>
                <span>180d lows</span>
              </div>
              <div class="bb-briefing-stat">
                <strong>−{{ preview.marketBriefing.avgDiscountPct }}%</strong>
                <span>Avg off</span>
              </div>
              <div class="bb-briefing-stat">
                <strong>{{ preview.marketBriefing.trackedShopsCount }}</strong>
                <span>Boutiques</span>
              </div>
            </div>

            <p class="vd-muted" style="font-size:13.5px;margin:0">
              <template v-if="preview?.hasExplicitFollows && !preview?.usedMarketFallback">
                Showing <strong>{{ preview.deals.length }}</strong> detailed drops matched directly to your follows ({{ preview.strictMatchCount }} total in stock).
              </template>
              <template v-else-if="preview?.usedMarketFallback">
                No deals match every filter right now — your daily email will feature top market drops until your follows drop below -{{ minDiscountPct }}%.
              </template>
              <template v-else>
                Following all categories — showing top-scored daily drops &amp; 180-day record lows in {{ preview?.currency || 'CAD' }}.
              </template>
            </p>
          </div>

          <!-- Exact HTML Email Iframe Preview -->
          <div v-if="previewView === 'email' && emailPreview?.html" class="bb-email-frame-wrap" data-email-html-preview>
            <iframe
              :srcdoc="emailPreview.html"
              title="Exact Daily Drops Newsletter HTML email preview"
              class="bb-email-iframe"
              sandbox=""
            />
          </div>

          <!-- Structured Detailed Drop Cards Preview -->
          <div v-else-if="preview?.deals?.length" class="bb-mailing-preview__list">
            <RouterLink
              v-for="deal in preview.deals"
              :key="deal.slug"
              :to="`/${app.locale}/product/${deal.slug}`"
              class="bb-mailing-deal bb-mailing-deal--detailed"
              data-mailing-preview-item
            >
              <div class="vd-stack" style="gap:6px;min-width:0;flex:1">
                <div class="vd-row" style="gap:5px;flex-wrap:wrap">
                  <span v-if="deal.discountPct > 0" class="bb-status-pill bb-status-pill--warn">
                    -{{ deal.discountPct }}%
                  </span>
                  <span v-if="deal.dailyDropDollars > 0" class="bb-status-pill bb-status-pill--ok">
                    Dropped -{{ deal.formattedDailyDrop }} today
                  </span>
                  <span v-if="deal.isRecordLow" class="bb-status-pill bb-status-pill--ok">
                    180d Record Low
                  </span>
                  <span class="bb-status-pill bb-status-pill--muted">
                    Score {{ deal.dealScore }}/100
                  </span>
                  <span
                    v-for="r in (deal.matchReasons || []).slice(0, 1)"
                    :key="r"
                    class="bb-status-pill bb-status-pill--muted"
                  >
                    {{ r }}
                  </span>
                </div>

                <div class="vd-stack" style="gap:2px">
                  <span class="vd-mono vd-muted" style="font-size:11px;text-transform:uppercase">
                    {{ deal.brandName }}<template v-if="deal.categoryName"> · {{ deal.categoryName }}</template>
                  </span>
                  <strong style="font-size:14.5px;color:var(--ink)">
                    {{ app.locText(deal.name) }}
                  </strong>
                  <span v-if="deal.summary" class="vd-muted" style="font-size:12.5px;line-height:1.4">
                    {{ deal.summary.slice(0, 110) }}
                  </span>
                </div>

                <!-- Price, Savings & 180-Day Range -->
                <div class="bb-mailing-deal__price vd-mono">
                  <strong style="color:var(--brand);font-size:15px">{{ deal.formattedPrice }}</strong>
                  <template v-if="deal.regularPrice > deal.bestPrice">
                    <span class="vd-muted"> · <s>{{ deal.formattedRegularPrice }}</s></span>
                    <span class="bb-mailing-deal__save"> · Save {{ deal.formattedSavings }}</span>
                  </template>
                </div>

                <div class="bb-mailing-deal__specs">
                  <span>
                    <strong>180d range:</strong> {{ deal.formattedAllTimeLow }}–{{ deal.formattedAllTimeHigh }}
                  </span>
                  <span>
                    <strong>Boutique:</strong> {{ deal.bestShopName }}<template v-if="deal.bestShopCity"> ({{ deal.bestShopCity }})</template> · {{ deal.inStockShopCount }} in stock
                  </span>
                  <span>
                    <strong>Shipping:</strong> {{ deal.bestShopShippingNote || `Free over ${deal.formattedFreeShipMin}` }}
                  </span>
                  <span v-if="deal.availableSizes?.length">
                    <strong>Sizes:</strong> {{ deal.availableSizes.join(', ') }}
                  </span>
                  <span v-if="deal.colors?.length">
                    <strong>Colors:</strong> {{ deal.colors.join(', ') }}
                  </span>
                </div>
              </div>
            </RouterLink>
          </div>
          <p v-else class="vd-muted" style="font-size:13.5px">
            Lower the minimum discount or select more categories/brands to see matching drops.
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
const frequency = ref('daily');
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
const emailPreview = ref(null);
const previewView = ref('details'); // details | email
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
      email: email.value,
      locale: prefLocale.value,
      frequency: frequency.value,
      minDiscountPct: minDiscountPct.value,
      includeRecordLows: includeRecordLows.value,
      followedCategories: followedCategories.value,
      followedBrands: followedBrands.value,
      followedShops: followedShops.value,
    });
    preview.value = res.matchedDealsPreview;
    emailPreview.value = res.emailPreview || emailPreview.value;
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
    frequency.value = sub.frequency || 'daily';
    minDiscountPct.value = sub.minDiscountPct ?? 20;
    includeRecordLows.value = sub.includeRecordLows !== false;
    followedCategories.value = [...(sub.followedCategories || [])];
    followedBrands.value = [...(sub.followedBrands || [])];
    followedShops.value = [...(sub.followedShops || [])];
    subscribed.value = Boolean(res.subscribed);
    options.value = res.options || options.value;
    userFollowedBrands.value = res.userFollowedBrands || [];
    preview.value = res.matchedDealsPreview || null;
    emailPreview.value = res.emailPreview || null;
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
    emailPreview.value = res.emailPreview || emailPreview.value;
    statusMsg.value = res.alreadySubscribed
      ? 'Your Daily Drops Newsletter preferences have been saved!'
      : 'Subscribed! Check your inbox for today’s detailed Daily Drops welcome email.';
    trackEvent('newsletter_signup', {
      locale: prefLocale.value,
      frequency: frequency.value,
      followed_categories: followedCategories.value.length,
      followed_brands: followedBrands.value.length,
      followed_shops: followedShops.value.length,
    });
    app.showToast('Daily Drops Newsletter saved!');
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
    app.showToast('Unsubscribed from Daily Drops Newsletter.');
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
