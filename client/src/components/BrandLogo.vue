<template>
  <component
    :is="disabled ? 'span' : 'RouterLink'"
    :to="disabled ? undefined : `/${app.locale}`"
    class="bb-logo"
  >
    <span class="bb-logo__badge" aria-hidden="true">B</span>
    <span class="bb-logo__text">
      <span class="bb-logo__main">BEST CLOTHING DEALS</span>
      <span class="bb-logo__sub">{{ app.market.radarSub }}</span>
    </span>
  </component>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';

defineProps({
  disabled: { type: Boolean, default: false },
});

const app = useAppStore();
</script>
