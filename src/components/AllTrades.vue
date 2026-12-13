<template>
  <div class="all-trades fade-in">
    <div class="page-header">
      <div>
        <h1>Trades</h1>
        <p>{{ trades.length }} total</p>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="loading-container">
      <div class="spinner"></div>
      <p>Loading trades...</p>
    </div>

    <!-- Trades List -->
    <div v-else>
      <div class="tabs" role="tablist">
        <button
          v-for="t in [['all', 'All', trades.length], ['open', 'Open', openTrades.length], ['partial', 'Partial', partialTrades.length], ['closed', 'Closed', closedTrades.length]]"
          :key="t[0]"
          role="tab"
          :aria-selected="activeTab === t[0]"
          :class="['tab', { active: activeTab === t[0] }]"
          @click="activeTab = t[0]"
        >
          {{ t[1] }}<span class="count">{{ t[2] }}</span>
        </button>
      </div>

      <TradeList :trades="filteredTrades" />
    </div>
  </div>
</template>

<script>
import { ref, computed } from 'vue';
import TradeList from './TradeList.vue';

export default {
  name: 'AllTrades',
  components: {
    TradeList,
  },
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const activeTab = ref('all');

    const openTrades = computed(() => props.trades.filter(t => t.status === 'OPEN'));
    const partialTrades = computed(() => props.trades.filter(t => t.status === 'PARTIAL_CLOSED'));
    const closedTrades = computed(() => props.trades.filter(t => t.status === 'CLOSED'));

    const filteredTrades = computed(() => {
      if (activeTab.value === 'open') return openTrades.value;
      if (activeTab.value === 'partial') return partialTrades.value;
      if (activeTab.value === 'closed') return closedTrades.value;
      return props.trades;
    });

    const loading = computed(() => !props.trades);

    return {
      trades: computed(() => props.trades),
      loading,
      activeTab,
      openTrades,
      partialTrades,
      closedTrades,
      filteredTrades,
    };
  },
};
</script>

<style scoped>
.all-trades {
  min-height: 60vh;
  padding: var(--spacing-md) 0;
}

.loading-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  gap: var(--spacing-lg);
}
</style>
