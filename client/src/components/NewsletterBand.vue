<template>
  <section class="vd-news" aria-labelledby="news-title">
    <div class="vd-news__inner">
      <span class="vd-news__icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </span>
      <h2 id="news-title" class="vd-news__title">{{ app.t('newsletterTitle') }}</h2>
      <p class="vd-news__text">{{ app.t('newsletterText') }}</p>

      <div v-if="done" class="vd-news__done">
        <strong>{{ app.t('newsletterDoneTitle') }}</strong>
        {{ app.t('newsletterDoneText') }}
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
          <button type="submit" class="vd-btn vd-btn--primary" :disabled="submitting">
            {{ app.t('newsletterBtn') }}
          </button>
        </div>
        <p v-if="error" style="color:var(--deal-ink);font-weight:700;margin-top:8px">{{ error }}</p>
      </form>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';

const app = useAppStore();
const email = ref('');
const submitting = ref(false);
const done = ref(false);
const error = ref('');

async function submit() {
  error.value = '';
  submitting.value = true;
  try {
    await api.subscribeNewsletter(email.value, app.locale);
    done.value = true;
    app.showToast(app.t('newsletterDoneTitle'));
  } catch (err) {
    error.value = err.message;
  } finally {
    submitting.value = false;
  }
}
</script>
