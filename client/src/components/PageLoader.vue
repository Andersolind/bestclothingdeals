<template>
  <Transition name="bb-loader-fade">
    <div
      v-if="app.pageLoading && !app.bootLoaderActive"
      class="bb-page-loader bb-page-loader--route"
      data-page-loader="route"
      role="status"
      aria-live="polite"
      :aria-label="app.t('loadingPage')"
    >
      <div class="bb-page-loader__box">
        <div class="bb-page-loader__spinner" aria-hidden="true">
          <span class="bb-page-loader__ring"></span>
          <span class="bb-page-loader__ring bb-page-loader__ring--inner"></span>
          <span class="bb-page-loader__emblem">B</span>
        </div>
        <span class="bb-page-loader__label">{{ app.t('loadingPage') }}</span>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';

const app = useAppStore();
</script>
