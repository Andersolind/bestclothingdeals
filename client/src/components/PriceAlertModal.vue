<template>
  <div class="vd-alert-layer" role="dialog" aria-modal="true" :aria-label="app.t('alertModalTitle')" @click.self="$emit('close')">
    <div class="vd-alert-panel">
      <div class="vd-alert-panel__head">
        <div>
          <h2 class="vd-alert-panel__title">{{ app.t('alertModalTitle') }}</h2>
          <p class="vd-card__meta" style="margin-top:4px">{{ app.t('alertModalSub') }}</p>
        </div>
        <button type="button" class="vd-icon-btn" style="margin-left:auto" :aria-label="app.t('closeLabel')" @click="$emit('close')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <form class="vd-alert-panel__body" @submit.prevent="submitAlert">
        <div class="vd-mini">
          <span class="vd-mini__media">
            <AsyncPhoto :src="product.image" :alt="app.locText(product.name)" compact />
          </span>
          <div class="vd-stack" style="gap:2px">
            <span class="vd-card__brand">{{ product.brandName }}</span>
            <strong style="font-size:15px">{{ app.locText(product.name) }}</strong>
            <span v-if="variantLabel" class="vd-card__meta">{{ variantLabel }}</span>
          </div>
        </div>

        <div class="vd-now">
          <div>
            <span class="vd-eyebrow">{{ app.t('currentBestPrice') }}</span>
            <span class="vd-card__meta">{{ product.offers?.[0]?.shopName || 'Best Clothing Deals' }}</span>
          </div>
          <span class="vd-now__price">{{ formatCAD(product.bestPrice, app.locale) }}</span>
        </div>

        <div class="vd-stack" style="gap:8px">
          <label class="vd-eyebrow" for="alert-target">{{ app.t('targetPriceLabel') }}</label>
          <div class="vd-alert-input">
            <span style="font:700 20px/1 var(--font-display);color:var(--ink-muted)">$</span>
            <input
              id="alert-target"
              ref="targetInputEl"
              v-model.number="targetPrice"
              type="number"
              step="0.01"
              min="1"
              required
            />
            <span style="font:600 13px/1 var(--font-mono);color:var(--ink-muted)">CAD</span>
          </div>
          <div class="vd-row" style="gap:8px">
            <button type="button" class="vd-chip" @click="setPreset(0.9)">
              {{ app.t('presetMinus10') }}
            </button>
            <button type="button" class="vd-chip" @click="setPreset(0.8)">
              {{ app.t('presetMinus20') }}
            </button>
            <button type="button" class="vd-chip" @click="targetPrice = Math.max(1, Math.round((product.allTimeLow - 1) * 100) / 100)">
              {{ app.t('presetAllTimeLow') }}
            </button>
          </div>
        </div>

        <div class="vd-stack" style="gap:8px">
          <label class="vd-eyebrow" for="alert-email">{{ app.t('emailLabel') }}</label>
          <div class="vd-alert-input vd-alert-input--text">
            <input
              id="alert-email"
              v-model="email"
              type="email"
              required
              placeholder="info@bestclothingdeals.ca"
            />
          </div>
        </div>

        <p v-if="error" style="color:var(--deal-ink);font-weight:700">{{ error }}</p>

        <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="saving" style="min-height:52px">
          {{ app.t('createAlertBtn') }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from './AsyncPhoto.vue';

const props = defineProps({
  product: { type: Object, required: true },
  variantLabel: { type: String, default: '' },
});

const emit = defineEmits(['close', 'created']);
const app = useAppStore();

const targetInputEl = ref(null);
const targetPrice = ref(Math.max(1, Math.round(props.product.bestPrice * 0.9)));
const email = ref(app.user?.email || 'info@bestclothingdeals.ca');
const saving = ref(false);
const error = ref('');

function onKeydown(e) {
  if (e.key === 'Escape') emit('close');
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
  targetInputEl.value?.focus();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
});

function setPreset(mult) {
  targetPrice.value = Math.max(1, Math.round(props.product.bestPrice * mult));
}

async function submitAlert() {
  error.value = '';
  saving.value = true;
  try {
    const res = await api.createAlert({
      productSlug: props.product.slug,
      variantLabel: props.variantLabel,
      targetPrice: targetPrice.value,
      email: email.value,
    });
    await app.refreshBootstrap();
    app.showToast(app.t('alertCreatedMsg', { price: targetPrice.value }));
    emit('created', res.alert);
    emit('close');
  } catch (err) {
    error.value = err.message;
  } finally {
    saving.value = false;
  }
}
</script>
