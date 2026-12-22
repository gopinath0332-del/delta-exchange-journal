<template>
  <div class="stat">
    <span class="small">{{ label }}</span>
    <span class="stat-value" :class="[valueClass, { 'stat-sm': compact }]">{{ value }}</span>
    <span v-if="subtitle" class="small">{{ subtitle }}</span>
  </div>
</template>

<script>
// One figure: label, value and an optional note. Sits straight on a panel, no box of its own.
export default {
  name: 'StatsCard',
  props: {
    label: { type: String, required: true },
    value: { type: [String, Number], required: true },
    subtitle: { type: String, default: '' },
    valueClass: { type: String, default: '' },
    compact: { type: Boolean, default: false },
  },
};
</script>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.stat-value {
  font-size: var(--font-size-2xl);
  font-weight: 600;
  font-stretch: 112%;
  line-height: 1.2;
  white-space: nowrap;
}

.stat-sm {
  font-size: var(--font-size-xl);
}

@media (max-width: 640px) {
  .stat-value {
    font-size: var(--font-size-xl);
  }
}
</style>
