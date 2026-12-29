<template>
  <section class="panel">
    <div class="panel-head">
      <h2>{{ stats ? stats[field] + (symbols.length > 1 ? ' against the rest' : '') : field === 'symbol' ? 'Symbols' : 'Strategies' }}</h2>
      <span v-if="symbols.length > 1" class="small">Pick a {{ noun }} to bring its line forward</span>
    </div>
    <p v-if="!stats" class="empty-state">No closed trades this year</p>
    <template v-else>
      <div class="picks" role="group" :aria-label="noun">
        <button
          v-for="symbol in symbols"
          :key="symbol[field]"
          type="button"
          class="btn"
          :aria-pressed="symbol[field] === stats[field]"
          @click="picked = symbol[field]"
        >
          <span class="key-line" aria-hidden="true"></span>{{ symbol[field] }}
        </button>
      </div>
      <div class="stat-grid">
        <StatsCard compact label="Net PnL" :value="formatCurrency(stats.pnl)" :valueClass="pnlClass(stats.pnl)" />
        <StatsCard compact label="Trades" :value="stats.tradeCount" />
        <StatsCard compact label="Win rate" :value="formatPercentage(stats.winRate, 1)" />
        <StatsCard compact label="Average win" :value="formatCurrency(stats.avgWin)" />
        <StatsCard compact label="Average loss" :value="formatCurrency(stats.avgLoss)" />
      </div>
    </template>
    <div v-show="stats" class="chart lines">
      <canvas ref="canvas" role="img" :aria-label="`Running net PnL by ${noun}, ${stats?.[field]} highlighted`"></canvas>
    </div>
  </section>
</template>

<script>
import { computed, ref } from 'vue';
import StatsCard from './StatsCard.vue';
import { moneyAxis, timeAxis, tooltip, useChart } from '../utils/chartKit';
import { calculateCumulativePnL, calculatePnLBySymbol, istDate, istParts } from '../utils/calculations';
import { formatCurrency, formatPercentage, formatShortDate, pnlClass } from '../utils/formatters';

export default {
  name: 'SymbolEquityCurve',
  components: { StatsCard },
  props: {
    trades: { type: Array, required: true },
    field: { type: String, default: 'symbol' }, // or 'strategy_name'
  },
  setup(props) {
    const canvas = ref(null);
    const noun = props.field === 'symbol' ? 'symbol' : 'strategy';
    const picked = ref('');
    const symbols = computed(() => calculatePnLBySymbol(props.trades, props.field).sort((a, b) => b.pnl - a.pnl));
    const stats = computed(() => symbols.value.find((s) => s[props.field] === picked.value) ?? symbols.value[0]);

    useChart(canvas, () => [props.trades, stats.value?.[props.field]], (t) => {
      const all = calculateCumulativePnL(props.trades);
      if (!all.length) return null;
      const first = istParts(all[0].date);
      const last = istParts(all.at(-1).date);
      const end = istDate(last.year, last.month, last.date + 1).getTime();

      const datasets = symbols.value.map(({ [props.field]: symbol }) => {
        const active = symbol === stats.value[props.field];
        const points = calculateCumulativePnL(props.trades.filter((trade) => (trade[props.field] || 'Unknown') === symbol));
        const data = points.map((p) => ({ x: p.date.getTime(), y: p.cumulativePnL, date: p.date }));
        return {
          label: symbol,
          data: [...data, { ...data.at(-1), x: end }], // hold the last value to the end of the chart
          borderColor: active ? t.accent : t.grid,
          borderWidth: active ? 2.5 : 1.5,
          order: active ? 0 : 1,
          pointRadius: 0,
          pointHoverRadius: active ? 4 : 0,
          pointBackgroundColor: t.accent,
        };
      });

      return {
        type: 'line',
        data: { datasets },
        options: {
          interaction: { mode: 'nearest', intersect: false },
          plugins: {
            tooltip: tooltip(t, {
              callbacks: {
                title: ([item]) => (item ? formatShortDate(item.raw.date) : ''),
                label: ({ dataset, parsed }) => `${dataset.label}: ${formatCurrency(parsed.y)}`,
              },
            }),
          },
          scales: { x: timeAxis(t, istDate(first.year, first.month, first.date).getTime(), end), y: moneyAxis(t) },
        },
      };
    });

    return { canvas, noun, picked, symbols, stats, formatCurrency, formatPercentage, pnlClass };
  },
};
</script>

<style scoped>
.picks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
}

.picks .btn {
  padding: 0 12px;
  color: var(--color-text-muted);
}

.picks [aria-pressed='true'] {
  color: var(--color-text-primary);
}

.key-line {
  width: 14px;
  height: 3px;
  border-radius: 2px;
  background: var(--color-border);
}

[aria-pressed='true'] .key-line {
  background: var(--color-accent);
}

.lines {
  height: 320px;
}
</style>
