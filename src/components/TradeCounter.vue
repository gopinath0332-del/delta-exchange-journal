<template>
  <div class="trade-counter-card glass-card">
    <div class="counter-row">
      <h3>Trade Counter</h3>
      <span v-if="loading" class="text-muted">Loading counter...</span>
      <template v-else>
        <p class="remaining" role="status">
          <span class="count-value">{{ remainingCount }}</span> trades remaining
        </p>
        <template v-if="targetCount > 0">
          <progress
            class="counter-progress"
            :value="usedCount"
            :max="targetCount"
            aria-label="Trades used of target"
          ></progress>
          <span class="used-label">{{ usedCount }} / {{ targetCount }} used</span>
        </template>
      </template>
      <button
        @click="showReset = !showReset"
        class="btn btn-secondary btn-sm reset-toggle"
        :disabled="loading"
        :aria-expanded="showReset"
      >
        {{ showReset ? 'Cancel' : 'Reset' }}
      </button>
    </div>

    <div v-if="showReset" class="reset-form">
      <div class="flex gap-sm">
        <input
          v-model.number="resetValue"
          type="number"
          class="input"
          aria-label="Target trades"
          placeholder="Target trades (e.g. 20)"
        />
        <button @click="handleReset" class="btn btn-primary">Apply</button>
      </div>
      <p class="text-xs text-muted mt-sm">
        Sets a new target. The count will reduce with each new trade added.
      </p>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { subscribeToTradeCounter, updateTradeCounter } from '../firebase/settings';

export default {
  name: 'TradeCounter',
  props: {
    totalTrades: {
      type: Number,
      required: true,
    },
    profileMode: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    const showReset = ref(false);
    const resetValue = ref(20);
    const loading = ref(true);
    
    // Remote state from Firestore
    const targetCount = ref(0);
    const startTradeCount = ref(0);
    let unsubscribe = null;

    const loadCounter = () => {
      loading.value = true;
      if (unsubscribe) {
        unsubscribe();
      }
      unsubscribe = subscribeToTradeCounter(props.profileMode, (settings) => {
        targetCount.value = settings.targetCount || 0;
        startTradeCount.value = settings.startTradeCount || 0;
        loading.value = false;
      });
    };

    onMounted(() => {
      loadCounter();
    });

    watch(() => props.profileMode, () => {
      loadCounter();
    });

    onUnmounted(() => {
      if (unsubscribe) unsubscribe();
    });

    const remainingCount = computed(() => {
      const tradesSinceReset = props.totalTrades - startTradeCount.value;
      const remaining = targetCount.value - tradesSinceReset;
      return Math.max(0, remaining);
    });

    // Clamped: deleted trades or overshooting the target must not push the bar out of range.
    const usedCount = computed(() =>
      Math.min(targetCount.value, Math.max(0, targetCount.value - remainingCount.value))
    );

    const handleReset = async () => {
      try {
        await updateTradeCounter(props.profileMode, resetValue.value, props.totalTrades);
        showReset.value = false;
      } catch (error) {
        alert('Failed to update counter. Please check your connection.');
      }
    };

    return {
      showReset,
      resetValue,
      loading,
      remainingCount,
      targetCount,
      usedCount,
      handleReset,
    };
  },
};
</script>

<style scoped>
.trade-counter-card {
  padding: var(--spacing-sm) var(--spacing-md);
}

.counter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-sm) var(--spacing-md);
}

.counter-row h3 {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.remaining {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-tertiary);
}

.count-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--font-size-xl);
  font-weight: 500;
  color: var(--color-text-primary);
}

.counter-progress {
  flex: 1;
  min-width: 120px;
  height: 6px;
  appearance: none;
  border: 0;
  border-radius: var(--radius-full);
  overflow: hidden;
  background: var(--color-bg-tertiary);
}

.counter-progress::-webkit-progress-bar {
  background: var(--color-bg-tertiary);
}

.counter-progress::-webkit-progress-value {
  background: var(--color-primary);
}

.counter-progress::-moz-progress-bar {
  background: var(--color-primary);
}

.used-label {
  font-size: var(--font-size-xs);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-tertiary);
}

.reset-toggle {
  margin-left: auto;
}

.btn-sm {
  padding: var(--spacing-xs) var(--spacing-sm);
  font-size: var(--font-size-xs);
}

.reset-form {
  margin-top: var(--spacing-sm);
  animation: fadeIn 0.2s ease-out;
}

.text-xs {
  font-size: 0.75rem;
}
</style>
