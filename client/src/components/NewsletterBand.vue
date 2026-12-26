<template>
  <section class="vd-news" aria-labelledby="news-title" data-newsletter-band>
    <div class="vd-news__inner">
      <span class="vd-news__icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </span>
      <span class="vd-eyebrow" style="margin-bottom:4px">DAILY DROPS NEWSLETTER · OPTIONAL SIGN-UP</span>
      <h2 id="news-title" class="vd-news__title">{{ app.t('newsletterTitle') }}</h2>
      <p class="vd-news__text">{{ app.t('newsletterText') }}</p>

      <ul class="bb-news-highlights" aria-label="Included in every daily email">
        <li>Verified prices &amp; dollar savings</li>
        <li>180-day low/high &amp; Deal Score</li>
        <li>In-stock sizes &amp; boutique shipping</li>
      </ul>

      <div v-if="done" class="vd-news__done" data-newsletter-done>
        <strong>{{ app.t('newsletterDoneTitle') }}</strong>
        <p style="margin:4px 0 10px">{{ app.t('newsletterDoneText') }}</p>
        <RouterLink :to="`/${app.locale}/mailing-list`" rel="nofollow" class="vd-btn vd-btn--secondary vd-btn--sm">
          {{ app.t('mailingCustomizeBtn') }} →
        </RouterLink>
      </div>

      <form v-else class="vd-news__form" @submit.prevent="submit">
        <div class="vd-news__row">
          <input
            v-model="email"
            type="email"
            required
            class="vd-news__input"
            :placeholder="app.t('newsletterPlaceholder')"
            :aria-label="app.t('emailLabel')"
          />
          <button type="submit" class="vd-btn vd-btn--primary" :disabled="submitting" data-newsletter-submit>
            {{ app.t('newsletterBtn') }}
          </button>
        </div>

        <!-- Quick Category Follow Chips -->
        <div
          v-if="quickCategories.length"
          class="bb-news-chips"
          role="group"
          :aria-label="app.t('mailingQuickPickLabel')"
        >
          <span class="bb-news-chips__label">{{ app.t('mailingQuickPickLabel') }}:</span>
          <button
            v-for="cat in quickCategories"
            :key="cat.slug"
            type="button"
            class="bb-follow-chip"
            :aria-pressed="selectedCategories.includes(cat.slug)"
            :data-news-cat="cat.slug"
            @click="toggleCat(cat.slug)"
          >
            {{ app.locText(cat.name) }}
          </button>
        </div>

        <div style="margin-top:12px">
          <RouterLink
            :to="`/${app.locale}/mailing-list`"
            rel="nofollow"
            class="vd-link"
            style="font-size:13px;white-space:normal;text-align:center"
          >
            {{ app.t('mailingCustomizeLink') }} →
          </RouterLink>
        </div>

        <p v-if="error" style="color:var(--deal-ink);font-weight:700;margin-top:8px">{{ error }}</p>
      </form>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { trackEvent } from '../utils/analytics.js';

const app = useAppStore();
const email = ref(app.user?.email || '');
const selectedCategories = ref([]);
const submitting = ref(false);
const done = ref(false);
const error = ref('');

watch(
  () => app.user?.email,
  (next) => {
    if (next && !email.value) email.value = next;
  }
);

const quickCategories = computed(() => (app.categories || []).slice(0, 6));

function toggleCat(slug) {
  const idx = selectedCategories.value.indexOf(slug);
  if (idx >= 0) {
    selectedCategories.value.splice(idx, 1);
  } else {
    selectedCategories.value.push(slug);
  }
}

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    await api.subscribeNewsletter({
      email: email.value,
      locale: app.locale,
      frequency: 'daily',
      followedCategories: selectedCategories.value,
      followedBrands: app.followedBrands || [],
    });
    trackEvent('newsletter_signup', {
      locale: app.locale,
      frequency: 'daily',
      followed_categories: selectedCategories.value.length,
    });
    done.value = true;
    app.showToast(app.t('newsletterDoneTitle'));
  } catch (err) {
    error.value = err.message;
  } finally {
    submitting.value = false;
  }
}
</script>
