<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.t('navAlerts') }}</span>
    </nav>

    <section class="vd-section" style="padding-top:8px">
      <div class="vd-section-head" style="flex-wrap:wrap">
        <div class="vd-stack" style="gap:8px">
          <h1 class="vd-display-l">{{ app.t('alertsPageTitle') }}</h1>
          <p class="vd-lead">{{ app.t('alertsPageSub') }}</p>
        </div>

        <button
          type="button"
          class="vd-btn vd-btn--primary"
          :disabled="scanning"
          @click="runScan"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
          {{ scanning ? app.t('scanning') : app.t('simulateScanBtn') }}
        </button>
      </div>

      <!-- Status Filter Tabs -->
      <div class="vd-tabs" role="group" :aria-label="app.t('alertsPageTitle')">
        <button type="button" class="vd-tab" :aria-pressed="activeTab === 'all'" @click="activeTab = 'all'">
          {{ app.t('tabAll') }} <span>{{ counts.all }}</span>
        </button>
        <button type="button" class="vd-tab" :aria-pressed="activeTab === 'triggered'" @click="activeTab = 'triggered'">
          {{ app.t('tabTriggered') }} <span>{{ counts.triggered }}</span>
        </button>
        <button type="button" class="vd-tab" :aria-pressed="activeTab === 'armed'" @click="activeTab = 'armed'">
          {{ app.t('tabArmed') }} <span>{{ counts.armed }}</span>
        </button>
        <button type="button" class="vd-tab" :aria-pressed="activeTab === 'paused'" @click="activeTab = 'paused'">
          {{ app.t('tabPaused') }} <span>{{ counts.paused }}</span>
        </button>
      </div>

      <!-- Alerts List -->
      <div v-if="filteredAlerts.length" class="vd-alert-list">
        <article
          v-for="alert in filteredAlerts"
          :key="alert.id"
          class="vd-alert"
          :class="{ 'vd-alert--hit': alert.status === 'triggered' }"
        >
          <RouterLink
            v-if="alert.product"
            :to="`/${app.locale}/product/${alert.product.slug}`"
            class="vd-alert__media"
            :aria-label="app.locText(alert.product.name)"
          >
            <AsyncPhoto :src="alert.product.image" :alt="app.locText(alert.product.name)" compact />
          </RouterLink>

          <div class="vd-stack" style="gap:6px;min-width:0">
            <div class="vd-row" style="gap:8px">
              <span class="vd-state" :class="`vd-state--${alert.status}`">
                {{
                  alert.status === 'triggered'
                    ? app.t('statusTriggered')
                    : alert.status === 'paused'
                      ? app.t('statusPaused')
                      : app.t('statusArmed')
                }}
              </span>
              <span v-if="alert.product" class="vd-card__brand">{{ alert.product.brandName }}</span>
            </div>

            <RouterLink
              v-if="alert.product"
              :to="`/${app.locale}/product/${alert.product.slug}`"
              style="font:700 17px/24px var(--font-sans);text-decoration:none;display:inline-block"
            >
              {{ app.locText(alert.product.name) }}
            </RouterLink>

            <span class="vd-card__meta">
              {{ alert.variantLabel }} · {{ alert.email }}
            </span>

            <!-- Inline edit target price -->
            <form
              v-if="editingId === alert.id"
              class="vd-row"
              style="margin-top:6px"
              @submit.prevent="saveTarget(alert)"
            >
              <input
                v-model.number="editPrice"
                type="number"
                step="0.01"
                min="1"
                class="vd-facet-search"
                :aria-label="app.t('targetPriceLabel')"
                style="width:130px;height:38px"
              />
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--sm">{{ app.t('saveTarget') }}</button>
              <button type="button" class="vd-btn vd-btn--ghost vd-btn--sm" :aria-label="app.t('cancelLabel')" @click="editingId = null">✕</button>
            </form>
          </div>

          <!-- Target vs Current Price -->
          <div class="vd-alert__prices" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div class="vd-stack" style="gap:2px">
              <span class="vd-eyebrow">{{ app.t('targetLabel') }}</span>
              <strong style="font:700 22px/1 var(--font-display)">
                {{ formatCAD(alert.targetPrice, app.locale) }}
              </strong>
            </div>
            <div v-if="alert.product" class="vd-stack" style="gap:2px">
              <span class="vd-eyebrow">{{ app.t('nowLabel') }}</span>
              <strong
                style="font:700 22px/1 var(--font-display)"
                :style="alert.status === 'triggered' ? 'color:var(--deal-ink)' : ''"
              >
                {{ formatCAD(alert.product.bestPrice, app.locale) }}
              </strong>
            </div>
          </div>

          <!-- Controls -->
          <div class="vd-stack vd-alert__controls" style="align-items:flex-end;gap:10px">
            <div class="vd-row" style="gap:8px">
              <span class="vd-card__meta">{{ app.t('pauseLabel') }}</span>
              <button
                type="button"
                role="switch"
                class="vd-switch-track"
                :aria-label="alert.paused ? app.t('resumeAlertAria') : app.t('pauseAlertAria')"
                :aria-checked="!alert.paused"
                @click="togglePause(alert)"
              />
            </div>

            <div class="vd-row" style="gap:6px">
              <button
                type="button"
                class="vd-btn vd-btn--secondary vd-btn--sm"
                @click="startEdit(alert)"
              >
                {{ app.t('editTarget') }}
              </button>
              <button
                type="button"
                class="vd-btn vd-btn--ghost vd-btn--sm"
                style="color:var(--stop)"
                @click="removeAlert(alert.id)"
              >
                {{ app.t('deleteAlert') }}
              </button>
            </div>
          </div>
        </article>
      </div>

      <div v-else-if="hasLoaded" class="vd-empty">
        <p>{{ app.t('emptyAlerts') }}</p>
        <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--primary">
          {{ app.t('footerBandCta') }}
        </RouterLink>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import { formatCAD } from '../i18n/messages.js';
import AsyncPhoto from '../components/AsyncPhoto.vue';

const app = useAppStore();
const alerts = ref([]);
const counts = ref({ all: 0, triggered: 0, armed: 0, paused: 0 });
const activeTab = ref('all');
const scanning = ref(false);
const editingId = ref(null);
const editPrice = ref(0);
const hasLoaded = ref(false);

const filteredAlerts = computed(() => {
  if (activeTab.value === 'all') return alerts.value;
  return alerts.value.filter((a) => a.status === activeTab.value);
});

async function loadAlerts({ silent = false } = {}) {
  const task = async () => {
    try {
      const res = await api.getAlerts();
      alerts.value = res.alerts || [];
      counts.value = res.counts || counts.value;
      await app.refreshBootstrap();
    } catch (_e) {
    } finally {
      hasLoaded.value = true;
    }
  };
  if (silent) {
    await task();
  } else {
    await app.runPageLoad(task);
  }
}

function startEdit(alert) {
  editingId.value = alert.id;
  editPrice.value = alert.targetPrice;
}

async function saveTarget(alert) {
  await api.updateAlert(alert.id, { targetPrice: editPrice.value });
  editingId.value = null;
  await loadAlerts({ silent: true });
  app.showToast(app.t('targetUpdatedToast'));
}

async function togglePause(alert) {
  await api.updateAlert(alert.id, { paused: !alert.paused });
  await loadAlerts({ silent: true });
}

async function removeAlert(id) {
  await api.deleteAlert(id);
  await loadAlerts({ silent: true });
  app.showToast(app.t('alertRemovedToast'));
}

async function runScan() {
  scanning.value = true;
  try {
    const res = await api.runNightlyScan();
    await loadAlerts({ silent: true });
    const count = res.dropped?.length || 0;
    app.showToast(app.t('scanCompleteToast', { count }));
  } finally {
    scanning.value = false;
  }
}

onMounted(() => loadAlerts());
</script>
