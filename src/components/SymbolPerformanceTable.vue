<template>
  <section class="panel">
    <div class="panel-head">
      <h2>{{ field === 'symbol' ? 'All symbols' : 'All strategies' }}</h2>
      <span class="small">Select a heading to sort</span>
    </div>
    <p v-if="!sortedStats.length" class="empty-state">No closed trades this year</p>
    <div v-else class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th
              v-for="col in [{ key: field, label: field === 'symbol' ? 'Symbol' : 'Strategy' }, ...columns]"
              :key="col.key"
              scope="col"
              :class="{ num: col.key !== field }"
              :aria-sort="sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined"
            >
              <button type="button" class="sort-btn" @click="toggleSort(col.key)">
                {{ col.label }}<span v-if="sortKey === col.key" class="sort-arrow">{{ sortDir === 'asc' ? '↑' : '↓' }}</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="stat in sortedStats" :key="stat[field]">
            <th scope="row">{{ stat[field] }}</th>
            <td v-for="col in columns" :key="col.key" class="num" :class="col.colored && pnlClass(stat[col.key])">
              {{ col.format(stat[col.key]) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script>
import { computed, ref } from 'vue';
import { calculatePnLBySymbol } from '../utils/calculations';
import { formatCurrency, formatPercentage, formatRatio, formatSignedCurrency, pnlClass } from '../utils/formatters';

export default {
  name: 'SymbolPerformanceTable',
  props: {
    trades: {
      type: Array,
      required: true,
    },
    field: { type: String, default: 'symbol' }, // or 'strategy_name'
  },
  setup(props) {
    const sortKey = ref('pnl');
    const sortDir = ref('desc');

    const money = (value) => formatCurrency(value);
    const columns = [
      { key: 'tradeCount', label: 'Trades', format: String },
      { key: 'winRate', label: 'Win rate', format: (v) => formatPercentage(v, 1) },
      { key: 'pnl', label: 'Net PnL', format: money, colored: true },
      { key: 'avgPnL', label: 'Average', format: money, colored: true },
      { key: 'profitFactor', label: 'Profit factor', format: formatRatio },
      { key: 'bestTrade', label: 'Best', format: money, colored: true },
      { key: 'worstTrade', label: 'Worst', format: money, colored: true },
      { key: 'maxDrawdown', label: 'Max drawdown', format: (v) => formatCurrency(-v) },
      { key: 'fees', label: 'Fees', format: (v) => formatCurrency(-v) },
      { key: 'funding', label: 'Funding', format: (v) => formatSignedCurrency(v) },
    ];

    const toggleSort = (key) => {
      if (sortKey.value === key) {
        sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
      } else {
        sortKey.value = key;
        // Default to descending for numeric columns, ascending for names
        sortDir.value = key === props.field ? 'asc' : 'desc';
      }
    };

    const sortedStats = computed(() => {
      const stats = calculatePnLBySymbol(props.trades, props.field);
      const key = sortKey.value;
      const dir = sortDir.value === 'asc' ? 1 : -1;

      return stats.sort((a, b) => {
        let valA = a[key];
        let valB = b[key];

        // Handle Infinity for profitFactor (treat as very large number)
        if (valA === Infinity) valA = Number.MAX_VALUE;
        if (valB === Infinity) valB = Number.MAX_VALUE;
        if (valA === null || valA === undefined) valA = -Number.MAX_VALUE;
        if (valB === null || valB === undefined) valB = -Number.MAX_VALUE;

        // String comparison for names
        if (key === props.field) {
          return dir * String(valA).localeCompare(String(valB));
        }

        return dir * (valA - valB);
      });
    });

    return {
      columns,
      sortKey,
      sortDir,
      toggleSort,
      sortedStats,
      pnlClass,
    };
  },
};
</script>
