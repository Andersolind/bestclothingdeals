<template>
  <span
    class="bb-async-photo"
    :class="[
      `bb-async-photo--${status}`,
      { 'bb-async-photo--compact': compact },
    ]"
    :data-photo-status="status"
  >
    <span
      v-if="status === 'loading'"
      class="bb-photo-loader"
      data-photo-loader="loading"
      aria-hidden="true"
    >
      <span class="bb-photo-loader__shimmer" />
      <span class="bb-photo-loader__ring" />
    </span>

    <span
      v-if="status === 'error'"
      class="bb-photo-fallback"
      data-photo-fallback="true"
      aria-hidden="true"
    >
      <svg
        :width="compact ? 16 : 28"
        :height="compact ? 16 : 28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M12 7a2 2 0 1 0-2-2" />
        <path d="M12 7v2l8 5.2a1.4 1.4 0 0 1-.76 2.55H4.76A1.4 1.4 0 0 1 4 14.2L12 9" />
      </svg>
    </span>

    <img
      v-if="src && status !== 'error'"
      ref="imgRef"
      :src="src"
      :alt="alt"
      :class="['bb-async-photo__img', imgClass, { 'is-loaded': status === 'loaded' }]"
      :style="imgStyle"
      :loading="loading"
      decoding="async"
      @load="onImgLoad"
      @error="onImgError"
    />
  </span>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue';

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, default: '' },
  imgClass: { type: String, default: '' },
  imgStyle: { type: [Object, String, Array], default: undefined },
  loading: { type: String, default: 'lazy' },
  compact: { type: Boolean, default: false },
});

const status = ref('loading');
const imgRef = ref(null);
let loadSeq = 0;
let resolveCurrent = null;
let rejectCurrent = null;

function trackImagePromise(nextSrc) {
  const seq = ++loadSeq;
  resolveCurrent = null;
  rejectCurrent = null;

  if (!nextSrc) {
    status.value = 'error';
    return;
  }

  status.value = 'loading';

  const httpImagePromise = new Promise((resolve, reject) => {
    resolveCurrent = resolve;
    rejectCurrent = reject;
  });

  httpImagePromise
    .then(async () => {
      if (seq !== loadSeq) return;
      const el = imgRef.value;
      if (el && typeof el.decode === 'function') {
        try {
          await el.decode();
        } catch (_e) {
          // decode() may reject on valid SVGs/cached frames; image load already succeeded
        }
      }
      if (seq !== loadSeq) return;
      status.value = 'loaded';
    })
    .catch(() => {
      if (seq !== loadSeq) return;
      status.value = 'error';
    });

  nextTick(() => {
    if (seq !== loadSeq) return;
    const el = imgRef.value;
    if (!el) return;
    if (el.complete && el.naturalWidth > 0) {
      resolveCurrent?.();
    }
  });
}

function onImgLoad() {
  resolveCurrent?.();
}

function onImgError() {
  rejectCurrent?.(new Error('Image HTTP request failed'));
}

watch(() => props.src, trackImagePromise, { immediate: true });
</script>
