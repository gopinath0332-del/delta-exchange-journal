<template>
  <section class="panel">
    <div class="panel-head">
      <h2>PnL by symbol</h2>
      <select v-model="month" class="select month" aria-label="Month">
        <option value="all">Whole year</option>
        <option v-for="m in months" :key="m.value" :value="m.value">{{ m.label }}</option>
      </select>
    </div>
    <p v-if="!stats.length" class="empty-state">No closed trades in this period</p>
    <ul v-else class="bars">
      <li v-for="stat in stats" :key="stat.symbol">
        <span class="name">
          <strong>{{ stat.symbol }}</strong>
          <span class="small">{{ stat.tradeCount }} trade{{ stat.tradeCount === 1 ? '' : 's' }}</span>
        </span>
        <span class="track" aria-hidden="true">
          <span
            :class="stat.pnl < 0 ? 'bar-loss' : 'bar-profit'"
            :style="{ width: `${(Math.abs(stat.pnl) / largest) * 50}%` }"
          ></span>
        </span>
        <strong class="amount" :class="pnlClass(stat.pnl)">{{ formatCurrency(stat.pnl) }}</strong>
      </li>
    </ul>
  </section>
</template>

<script>
import { computed } from 'vue';
import { calculatePnLBySymbol } from '../utils/calculations';
import { formatCurrency, pnlClass } from '../utils/formatters';
import { useMonthFilter } from '../utils/useMonthFilter';

export default {
  name: 'PnLBreakdown',
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const { month, months, monthTrades } = useMonthFilter(() => props.trades);
    const stats = computed(() => calculatePnLBySymbol(monthTrades.value).sort((a, b) => b.pnl - a.pnl));
    const largest = computed(() => Math.max(...stats.value.map((s) => Math.abs(s.pnl))) || 1);

    return { month, months, stats, largest, formatCurrency, pnlClass };
  },
};
</script>

<style scoped>
.month {
  width: auto;
}

.bars {
  max-height: 520px;
  padding-right: 12px;
  overflow-y: auto;
  list-style: none;
}

.bars li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  font-size: var(--font-size-md);
}

.name {
  display: flex;
  flex-direction: column;
  flex: 0 0 92px;
  overflow-wrap: anywhere;
}

.track {
  position: relative;
  flex: 1;
  min-width: 48px;
  height: 14px;
  background: linear-gradient(var(--color-border), var(--color-border)) center / 1px 100% no-repeat;
}

.track > span {
  position: absolute;
  inset-block: 0;
  border-radius: 2px;
}

.bar-profit {
  left: 50%;
  background: var(--color-profit);
}

.bar-loss {
  right: 50%;
  background: var(--color-loss);
}

.amount {
  flex: 0 0 auto;
  min-width: 86px;
  font-weight: 600;
  text-align: right;
}
</style>
