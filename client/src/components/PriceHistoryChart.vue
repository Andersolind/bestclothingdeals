<template>
  <section class="vd-panel vd-chart" aria-labelledby="price-history-title">
    <div class="vd-section-head">
      <div class="vd-stack" style="gap:4px">
        <h2 id="price-history-title" class="vd-heading">{{ app.t('historyTitle') }}</h2>
        <span class="vd-muted" style="font-size:14px">{{ app.t('historySub') }}</span>
      </div>
      <div class="vd-toggle" role="group" aria-label="Timeframe">
        <button
          v-for="tf in timeframes"
          :key="tf.days"
          type="button"
          :aria-pressed="selectedDays === tf.days"
          @click="selectedDays = tf.days"
        >
          {{ tf.label }}
        </button>
      </div>
    </div>

    <div class="vd-chart__plot" @mouseleave="hoverIndex = null">
      <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="app.t('historyTitle')">
        <!-- Horizontal grid lines + Y labels -->
        <g v-for="tick in yTicks" :key="tick.val">
          <line class="grid" :x1="PAD.left" :x2="W - PAD.right" :y1="tick.y" :y2="tick.y" />
          <text :x="PAD.left - 10" :y="tick.y + 4" text-anchor="end">
            {{ formatShortCAD(tick.val) }}
          </text>
        </g>

        <!-- X axis date labels -->
        <text
          v-for="lbl in xLabels"
          :key="lbl.label"
          :x="lbl.x"
          :y="H - 8"
          text-anchor="middle"
        >
          {{ lbl.label }}
        </text>

        <!-- Step curves per active shop -->
        <path
          v-for="(serie, idx) in visibleSeries"
          :key="serie.shopSlug"
          :class="`s${(idx % 4) + 1}`"
          :d="buildStepPath(serie.points)"
        />

        <!-- All-time low marker -->
        <g v-if="lowPoint">
          <circle
            :cx="lowPoint.x"
            :cy="lowPoint.y"
            r="6"
            fill="var(--go)"
            stroke="var(--surface)"
            stroke-width="2.5"
          />
          <text
            :x="lowPoint.x > W * 0.62 ? lowPoint.x - 10 : lowPoint.x + 10"
            :y="Math.max(lowPoint.y - 10, 18)"
            :text-anchor="lowPoint.x > W * 0.62 ? 'end' : 'start'"
            fill="var(--go)"
            font-weight="700"
          >
            {{ app.t('allTimeLowMarker') }}: {{ formatShortCAD(lowPoint.price) }}
          </text>
        </g>

        <!-- Hover crosshair & dots -->
        <g v-if="hoverIndex !== null && hoveredDateX !== null">
          <line class="crosshair" :x1="hoveredDateX" :x2="hoveredDateX" :y1="PAD.top" :y2="H - PAD.bottom" />
          <circle
            v-for="(serie, idx) in visibleSeries"
            :key="`dot-${serie.shopSlug}`"
            :cx="hoveredDateX"
            :cy="yScale(serie.points[hoverIndex]?.price ?? minPrice)"
            r="5"
            :fill="`var(--chart-${(idx % 4) + 1})`"
            stroke="var(--surface)"
            stroke-width="2"
          />
        </g>

        <!-- Interactive overlay columns -->
        <rect
          v-for="(_, i) in dates"
          :key="`hit-${i}`"
          :x="colX(i)"
          :y="PAD.top"
          :width="colW"
          :height="H - PAD.top - PAD.bottom"
          fill="transparent"
          style="cursor:crosshair"
          @mouseenter="hoverIndex = i"
          @touchstart.passive="hoverIndex = i"
        />
      </svg>

      <!-- Floating Tooltip -->
      <div
        v-if="hoverIndex !== null && dates[hoverIndex]"
        class="vd-chart__tip"
        :style="tooltipStyle"
      >
        <strong style="font-size:12px;color:var(--ink-muted)">{{ dates[hoverIndex] }}</strong>
        <div
          v-for="(serie, idx) in visibleSeries"
          :key="`tip-${serie.shopSlug}`"
          style="display:flex;align-items:center;justify-content:space-between;gap:12px"
        >
          <span style="display:inline-flex;align-items:center;gap:6px">
            <i
              :style="{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: `var(--chart-${(idx % 4) + 1})`,
                display: 'inline-block',
              }"
            />
            {{ serie.shopName }}
          </span>
          <b>{{ formatCAD(serie.points[hoverIndex]?.price, app.locale) }}</b>
        </div>
      </div>
    </div>

    <!-- Shop curve toggles -->
    <div class="vd-shop-toggles">
      <button
        v-for="(serie, idx) in series"
        :key="serie.shopSlug"
        type="button"
        class="vd-shop-toggle"
        :class="{ 'is-on': enabledShops.has(serie.shopSlug), 'is-lead': idx === 0 }"
        :aria-pressed="enabledShops.has(serie.shopSlug)"
        @click="toggleShop(serie.shopSlug)"
      >
        <svg width="24" height="10" aria-hidden="true">
          <line
            x1="0"
            y1="5"
            x2="24"
            y2="5"
            :stroke="`var(--chart-${(idx % 4) + 1})`"
            stroke-width="3"
            :stroke-dasharray="idx === 0 ? '' : idx === 1 ? '6 4' : idx === 2 ? '2 4' : '8 3 2 3'"
          />
        </svg>
        <span class="vd-shop-toggle__name">{{ serie.shopName }}</span>
        <span class="vd-shop-toggle__price">{{ formatCAD(serie.currentPrice, app.locale) }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import { formatCAD } from '../i18n/messages.js';
import { convertFromCad } from '../config/markets.js';

const props = defineProps({
  series: { type: Array, default: () => [] },
});

const app = useAppStore();

const W = 820;
const H = 270;
const PAD = { top: 24, right: 20, bottom: 32, left: 72 };

const timeframes = [
  { days: 30, label: '30d' },
  { days: 90, label: '90d' },
  { days: 180, label: '180d' },
];
const selectedDays = ref(180);
const hoverIndex = ref(null);
const enabledShops = ref(new Set());

watch(
  () => props.series,
  (list) => {
    enabledShops.value = new Set(list.slice(0, 4).map((s) => s.shopSlug));
  },
  { immediate: true }
);

function toggleShop(slug) {
  const next = new Set(enabledShops.value);
  if (next.has(slug) && next.size > 1) {
    next.delete(slug);
  } else {
    next.add(slug);
  }
  enabledShops.value = next;
}

const visibleSeries = computed(() => {
  const maxPoints = Math.max(4, Math.round(selectedDays.value / 5) + 1);
  return props.series
    .filter((s) => enabledShops.value.has(s.shopSlug))
    .map((s) => ({
      ...s,
      points: (s.points || []).slice(-maxPoints),
    }));
});

const dates = computed(() => visibleSeries.value[0]?.points?.map((p) => p.date) || []);

const priceBounds = computed(() => {
  const prices = visibleSeries.value.flatMap((s) => s.points.map((p) => p.price));
  if (!prices.length) return { min: 0, max: 100 };
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const pad = Math.max(5, (rawMax - rawMin) * 0.14);
  return {
    min: Math.max(0, Math.floor(rawMin - pad)),
    max: Math.ceil(rawMax + pad),
  };
});

const minPrice = computed(() => priceBounds.value.min);

function xScale(idx) {
  const n = Math.max(1, dates.value.length - 1);
  return PAD.left + (idx / n) * (W - PAD.left - PAD.right);
}

function yScale(val) {
  const { min, max } = priceBounds.value;
  const span = Math.max(1, max - min);
  return PAD.top + ((max - val) / span) * (H - PAD.top - PAD.bottom);
}

const yTicks = computed(() => {
  const { min, max } = priceBounds.value;
  const steps = 4;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const val = min + ((max - min) * i) / steps;
    return { val, y: yScale(val) };
  });
});

const xLabels = computed(() => {
  const d = dates.value;
  if (!d.length) return [];
  const count = Math.min(5, d.length);
  const labels = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.round((i / Math.max(1, count - 1)) * (d.length - 1));
    labels.push({ x: xScale(idx), label: d[idx].slice(5) });
  }
  return labels;
});

function buildStepPath(points) {
  if (!points.length) return '';
  let d = `M ${xScale(0).toFixed(1)} ${yScale(points[0].price).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const x = xScale(i).toFixed(1);
    const prevY = yScale(points[i - 1].price).toFixed(1);
    const y = yScale(points[i].price).toFixed(1);
    d += ` L ${x} ${prevY} L ${x} ${y}`;
  }
  return d;
}

const lowPoint = computed(() => {
  let best = null;
  visibleSeries.value.forEach((s) => {
    s.points.forEach((p, idx) => {
      if (!best || p.price < best.price) {
        best = { price: p.price, x: xScale(idx), y: yScale(p.price) };
      }
    });
  });
  return best;
});

const colW = computed(() => (W - PAD.left - PAD.right) / Math.max(1, dates.value.length));
function colX(i) {
  return xScale(i) - colW.value / 2;
}

const hoveredDateX = computed(() =>
  hoverIndex.value !== null ? xScale(hoverIndex.value) : null
);

const tooltipStyle = computed(() => {
  if (hoverIndex.value === null) return {};
  const ratio = hoverIndex.value / Math.max(1, dates.value.length - 1);
  return ratio > 0.55 ? { left: '16px' } : { right: '16px' };
});

function formatShortCAD(val) {
  const converted = Math.round(convertFromCad(val, app.locale));
  const num = converted.toLocaleString(app.market.hreflang || 'en-CA');
  if (app.locale === 'fr-ca') return `${num} $`;
  if (app.market.currency === 'EUR') return `${num} €`;
  return `${app.market.currencySymbol || '$'}${num}`;
}
</script>
