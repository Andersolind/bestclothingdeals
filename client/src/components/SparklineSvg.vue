<template>
  <svg
    v-if="points.length >= 2"
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
    aria-hidden="true"
  >
    <polyline
      fill="none"
      :stroke="color"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      :points="polylinePoints"
    />
    <circle
      :cx="lastPoint.x"
      :cy="lastPoint.y"
      r="2.8"
      :fill="color"
    />
  </svg>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  points: { type: Array, default: () => [] },
  width: { type: Number, default: 84 },
  height: { type: Number, default: 24 },
  color: { type: String, default: 'var(--brand)' },
});

const coords = computed(() => {
  const pts = props.points || [];
  if (pts.length < 2) return [];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const padY = 4;
  const padX = 3;
  return pts.map((val, idx) => ({
    x: padX + (idx / (pts.length - 1)) * (props.width - padX * 2),
    y: padY + ((max - val) / span) * (props.height - padY * 2),
  }));
});

const polylinePoints = computed(() =>
  coords.value.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
);

const lastPoint = computed(() => coords.value[coords.value.length - 1] || { x: 0, y: 0 });
</script>
