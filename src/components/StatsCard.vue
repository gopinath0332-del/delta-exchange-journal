<template>
  <div class="stats-card glass-card">
    <div class="stats-label">
      {{ label }}
      <span v-if="tooltip" class="tooltip-container" tabindex="0" :aria-label="tooltip">
        <svg class="info-icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.3" />
          <path d="M8 7v4M8 5h.01" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <span class="tooltip-text" role="tooltip">{{ tooltip }}</span>
      </span>
    </div>
    <div class="stats-value" :class="valueClass">{{ value }}</div>
    <div v-if="subtitle" class="stats-subtitle">{{ subtitle }}</div>
  </div>
</template>

<script>
// KPI tile: label, monospaced value, optional subtitle. icon/iconBg/animate are
// still accepted so old call sites don't break, but they render nothing.
export default {
  name: 'StatsCard',
  props: {
    label: { type: String, required: true },
    value: { type: [String, Number], required: true },
    subtitle: { type: String, default: '' },
    icon: { type: String, default: '' },
    iconBg: { type: String, default: '' },
    valueClass: { type: String, default: '' },
    animate: { type: Boolean, default: false },
    tooltip: { type: String, default: '' },
  },
  setup() {
    return {};
  },
};
</script>

<style scoped>
.stats-card {
  position: relative;
  padding: var(--spacing-md) var(--spacing-lg);
  min-width: 0;
}

.stats-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 6px;
}

.stats-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--font-size-2xl);
  font-weight: 500;
  color: var(--color-text-primary);
  line-height: 1.15;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

/* scoped rule above outranks the global .profit/.loss, so restate them here */
.stats-value.profit {
  color: var(--color-profit);
}

.stats-value.loss {
  color: var(--color-loss);
}

.stats-value.neutral {
  color: var(--color-text-secondary);
}

.stats-subtitle {
  margin-top: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

@media (max-width: 640px) {
  .stats-value {
    font-size: var(--font-size-xl);
  }
}

.tooltip-container {
  position: relative;
  display: inline-flex;
  cursor: help;
  color: var(--color-text-muted);
}

.tooltip-container:hover,
.tooltip-container:focus {
  color: var(--color-text-secondary);
  outline: none;
}

.tooltip-text {
  visibility: hidden;
  opacity: 0;
  position: absolute;
  z-index: 100;
  bottom: calc(100% + 6px);
  left: 0;
  width: 240px;
  padding: var(--spacing-sm) var(--spacing-md);
  background: var(--color-bg-secondary);
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  font-size: var(--font-size-xs);
  font-weight: 400;
  line-height: 1.45;
  text-transform: none;
  letter-spacing: normal;
  transition: opacity var(--transition-fast);
}

.tooltip-container:hover .tooltip-text,
.tooltip-container:focus .tooltip-text {
  visibility: visible;
  opacity: 1;
}
</style>
