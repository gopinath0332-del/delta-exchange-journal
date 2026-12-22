<template>
  <section class="counter" aria-label="Trade counter">
    <div class="counter-head">
      <span class="small">Trade counter</span>
      <button
        type="button"
        class="link-btn"
        :disabled="loading || disabled"
        :aria-expanded="showReset"
        @click="showReset = !showReset"
      >
        {{ showReset ? 'Cancel' : 'Reset' }}
      </button>
    </div>
    <span v-if="loading || disabled" class="small">Loading…</span>
    <template v-else>
      <p class="remaining" role="status">
        <span class="count">{{ remainingCount }}</span> <span class="small">trades left</span>
      </p>
      <template v-if="targetCount > 0">
        <progress :value="usedCount" :max="targetCount" aria-label="Trades used of target"></progress>
        <span class="small">{{ usedCount }} of {{ targetCount }} used</span>
      </template>
    </template>

    <form v-if="showReset" class="reset" @submit.prevent="handleReset">
      <label class="field">
        New target, counted from now
        <input v-model.number="resetValue" type="number" min="0" required class="input" />
      </label>
      <button type="submit" class="btn" :disabled="disabled">Set target</button>
    </form>
  </section>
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
    // Resetting before the trades have loaded would save a start count of 0
    disabled: {
      type: Boolean,
      default: false,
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
.counter {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
  border: solid var(--color-border);
  border-width: 1px 0;
}

.counter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.count {
  font-size: var(--font-size-3xl);
  font-weight: 600;
  font-stretch: 112%;
  line-height: 1;
}

progress {
  width: 100%;
  height: 6px;
  appearance: none;
  border: 0;
  border-radius: 3px;
  overflow: hidden;
  background: var(--color-high);
}

progress::-webkit-progress-bar {
  background: var(--color-high);
}

progress::-webkit-progress-value {
  background: var(--color-primary);
}

progress::-moz-progress-bar {
  background: var(--color-primary);
}

.reset {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}
</style>
