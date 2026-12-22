<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1>Trades</h1>
        <p>{{ profileMode === 'PAPER' ? 'Paper' : 'Live' }} account</p>
      </div>
    </header>

    <div class="tabs" role="group" aria-label="Status">
      <button
        v-for="tab in tabs"
        :key="tab.status"
        type="button"
        class="tab"
        :aria-pressed="filters.status === tab.status"
        @click="filters.status = tab.status"
      >
        {{ tab.label }}<span class="count">{{ tab.count }}</span>
      </button>
    </div>

    <TradeList :trades="trades" />
  </div>
</template>

<script>
import { computed } from 'vue';
import TradeList from './TradeList.vue';
import { useTradeFiltersStore } from '../stores/filters';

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
    profileMode: {
      type: String,
      default: 'LIVE',
    },
  },
  setup(props) {
    // The tab is the store's status filter, so ?status= links open on the right tab
    const filters = useTradeFiltersStore();
    const tabs = computed(() =>
      [['', 'All'], ['OPEN', 'Open'], ['PARTIAL_CLOSED', 'Partial'], ['CLOSED', 'Closed']].map(([status, label]) => ({
        status,
        label,
        count: status ? props.trades.filter((t) => t.status === status).length : props.trades.length,
      }))
    );

    return { filters, tabs };
  },
};
</script>
