<template>
  <section class="vd-baro" :class="`is-${barometer.verdict}`" aria-label="Price barometer">
    <div class="vd-baro__verdict">
      <span class="vd-eyebrow">{{ app.t('barometerQuestion') }}</span>
      <div class="vd-baro__line">
        <span class="vd-baro__pill">
          <svg
            v-if="barometer.verdict === 'record'"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="#ff5a1f"
            stroke="#140a05"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 2c.5 3.5-2 5.5-2 8a4 4 0 0 0 8 0c0-3-2-5.5-2-8 2.5 2 5 5.5 5 10a9 9 0 0 1-18 0c0-4.5 3-8 6-10 .5 2 1.5 3 3 0z" />
          </svg>
          {{ verdictLabel }}
        </span>
        <strong class="vd-baro__headline">{{ headlineText }}</strong>
      </div>
      <p class="vd-baro__detail">
        {{ app.t('goodDealInsight', { amt: formatInt(barometer.savingsDollars, app.locale), pct: discountPct }) }}
      </p>
    </div>

    <div class="vd-baro__gauge">
      <div class="vd-baro__track-box">
        <div
          class="vd-baro__tip"
          :style="{ left: `${clampedPct}%` }"
        >
          <span>{{ formatCAD(barometer.currentPrice, app.locale) }}</span>
        </div>
        <div class="vd-baro__track">
          <span></span>
          <span></span>
          <span></span>
        </div>
        <span
          class="vd-baro__dot"
          :style="{ left: `${clampedPct}%` }"
        />
      </div>
      <div class="vd-baro__ends">
        <span>
          {{ app.t('barometerLowLabel') }}:
          <strong>{{ formatCAD(barometer.allTimeLow, app.locale) }}</strong>
        </span>
        <span>
          {{ app.t('barometerHighLabel') }}:
          <strong>{{ formatCAD(barometer.allTimeHigh, app.locale) }}</strong>
        </span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useAppStore } from '../stores/app.js';
import { formatCAD, formatInt } from '../i18n/messages.js';

const props = defineProps({
  barometer: { type: Object, required: true },
  discountPct: { type: Number, default: 0 },
});

const app = useAppStore();

const clampedPct = computed(() => Math.max(8, Math.min(92, props.barometer.positionPct ?? 10)));

const verdictLabel = computed(() => {
  switch (props.barometer.verdict) {
    case 'record': return app.t('verdictRecord');
    case 'good': return app.t('verdictGood');
    case 'high': return app.t('verdictHigh');
    default: return app.t('verdictAverage');
  }
});

const headlineText = computed(() => {
  switch (props.barometer.verdict) {
    case 'record': return app.t('barometerRecordHeadline');
    case 'good': return app.t('barometerGoodHeadline');
    case 'high': return app.t('barometerHighHeadline');
    default: return app.t('barometerAverageHeadline');
  }
});
</script>
