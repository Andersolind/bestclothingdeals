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
      v-if="activeSrc && status !== 'error'"
      ref="imgRef"
      :src="activeSrc"
      :alt="alt"
      :class="['bb-async-photo__img', imgClass, { 'is-loaded': status === 'loaded' }]"
      :style="imgStyle"
      :loading="loading"
      decoding="async"
      referrerpolicy="no-referrer"
      @load="onImgLoad"
      @error="onImgError"
    />
  </span>
</template>

<script setup>
import { ref, watch, nextTick, onMounted } from 'vue';

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, default: '' },
  imgClass: { type: String, default: '' },
  imgStyle: { type: [Object, String, Array], default: undefined },
  loading: { type: String, default: 'lazy' },
  compact: { type: Boolean, default: false },
});

const status = ref('loading');
const activeSrc = ref('');
const imgRef = ref(null);
let loadSeq = 0;
let resolveCurrent = null;
let rejectCurrent = null;
let retriedRaw = false;

function stripWidthParam(url = '') {
  if (!url || !/[?&]width=\d+/i.test(url)) return '';
  return url
    .replace(/([?&])width=\d+&?/i, '$1')
    .replace(/[?&]$/, '');
}

function checkAlreadyComplete(seq) {
  if (seq !== loadSeq) return;
  const el = imgRef.value;
  if (!el) return;
  if (el.complete && el.naturalWidth > 0) {
    resolveCurrent?.();
  }
}

function trackImagePromise(nextSrc, { isRetry = false } = {}) {
  const seq = ++loadSeq;
  resolveCurrent = null;
  rejectCurrent = null;
  if (!isRetry) retriedRaw = false;

  const clean = String(nextSrc || '').trim();
  activeSrc.value = clean;

  if (!clean) {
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
          await Promise.race([
            el.decode().catch(() => {}),
            new Promise((r) => setTimeout(r, 350)),
          ]);
        } catch (_e) {
          // decode() may reject on valid SVGs/cached frames; image load already succeeded
        }
      }
      if (seq !== loadSeq) return;
      status.value = 'loaded';
    })
    .catch(() => {
      if (seq !== loadSeq) return;
      if (!retriedRaw) {
        const fallbackRaw = stripWidthParam(activeSrc.value);
        if (fallbackRaw && fallbackRaw !== activeSrc.value) {
          retriedRaw = true;
          trackImagePromise(fallbackRaw, { isRetry: true });
          return;
        }
      }
      status.value = 'error';
    });

  nextTick(() => checkAlreadyComplete(seq));
}

function onImgLoad() {
  resolveCurrent?.();
}

function onImgError() {
  rejectCurrent?.(new Error('Image HTTP request failed'));
}

watch(() => props.src, (val) => trackImagePromise(val), { immediate: true });
onMounted(() => checkAlreadyComplete(loadSeq));
</script>
