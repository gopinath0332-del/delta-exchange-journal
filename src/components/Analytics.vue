<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1>Analytics</h1>
        <p>{{ profileMode === 'PAPER' ? 'Paper' : 'Live' }} account, {{ selectedYear }}</p>
      </div>
      <label class="field">
        Year
        <select v-model="selectedYear" class="select">
          <option v-for="year in years" :key="year" :value="year">{{ year }}</option>
        </select>
      </label>
    </header>

    <div class="tabs" role="group" aria-label="Analytics sections">
      <button
        v-for="tab in subTabs"
        :key="tab.id"
        type="button"
        class="tab"
        :aria-pressed="activeSubTab === tab.id"
        @click="activeSubTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <template v-if="activeSubTab === 'performance'">
      <section class="panel stat-grid" aria-label="Summary">
        <StatsCard v-for="item in summary" :key="item.label" v-bind="item" />
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h2>Growth and drawdown</h2>
            <span class="small">Same dates, so you can see what each fall cost. The % follows trade returns, so deposits don't count.</span>
          </div>
          <div v-if="drawdown.maxDrawdownPct !== null" class="segmented" role="group" aria-label="Drawdown unit">
            <button type="button" :aria-pressed="!showPercent" @click="showPercent = false">{{ currencySymbol() }}</button>
            <button type="button" :aria-pressed="showPercent" @click="showPercent = true">%</button>
          </div>
        </div>
        <PnLChart :trades="closedTrades" below="drawdown" :percent="showPercent && drawdown.maxDrawdownPct !== null" />
        <div class="stat-grid divided">
          <StatsCard v-for="item in drawdownStats" :key="item.label" compact v-bind="item" />
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>Monthly returns</h2>
          <span class="small">PnL as a share of the most margin in use that month, all years</span>
        </div>
        <MonthlyReturnsHeatmap :trades="trades" />
      </section>

      <div class="panel-row">
        <section class="panel returns">
          <div class="panel-head">
            <h2>Return per trade</h2>
            <span class="small">Share of margin gained or lost</span>
          </div>
          <PnLDistributionChart :trades="yearTrades" />
        </section>

        <section class="panel">
          <h2>Long and short</h2>
          <div class="table-scroll">
            <table class="table">
              <thead>
                <tr>
                  <th scope="col">Side</th>
                  <th v-for="heading in ['Trades', 'Win rate', 'Expectancy', 'Factor', 'Net PnL']" :key="heading" scope="col" class="num">{{ heading }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in sideStats" :key="row.side">
                  <th scope="row">{{ row.side }}</th>
                  <td class="num">{{ row.count }}</td>
                  <td class="num">{{ formatPercentage(row.winRate, 1) }}</td>
                  <td class="num" :class="pnlClass(row.expectancy)">{{ formatCurrency(row.expectancy) }}</td>
                  <td class="num">{{ formatRatio(row.profitFactor) }}</td>
                  <td class="num" :class="pnlClass(row.pnl)">{{ formatCurrency(row.pnl) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>

    <template v-else-if="activeSubTab === 'symbols'">
      <SymbolEquityCurve :trades="closedTrades" />
      <SymbolPerformanceTable :trades="closedTrades" />
    </template>

    <template v-else-if="activeSubTab === 'strategies'">
      <SymbolEquityCurve :trades="closedTrades" field="strategy_name" />
      <SymbolPerformanceTable :trades="closedTrades" field="strategy_name" />
    </template>

    <template v-else>
      <TimeAnalysis :trades="closedTrades" />

      <div class="panel-row">
        <StreakChart :trades="closedTrades" />
        <MaeMfeChart :trades="closedTrades" />
      </div>

      <section class="panel">
        <h2>Fees</h2>
        <div class="fees">
          <div class="fee-stats">
            <StatsCard v-for="item in feeStats" :key="item.label" v-bind="item" />
          </div>
          <FeesChart :trades="closedTrades" />
        </div>
      </section>

      <div v-if="bestTrade" class="panel-row">
        <section class="panel"><TradeCard :trade="bestTrade" title="Best trade" compact /></section>
        <section class="panel"><TradeCard :trade="worstTrade" title="Worst trade" compact /></section>
      </div>
    </template>
  </div>
</template>

<script>
import { computed, defineAsyncComponent, ref } from 'vue';
import StatsCard from './StatsCard.vue';
import TradeCard from './TradeCard.vue';
const PnLChart = defineAsyncComponent(() => import('./PnLChart.vue'));
const PnLDistributionChart = defineAsyncComponent(() => import('./PnLDistributionChart.vue'));
const MaeMfeChart = defineAsyncComponent(() => import('./MaeMfeChart.vue'));
const StreakChart = defineAsyncComponent(() => import('./StreakChart.vue'));
import SymbolPerformanceTable from './SymbolPerformanceTable.vue';
const SymbolEquityCurve = defineAsyncComponent(() => import('./SymbolEquityCurve.vue'));
import MonthlyReturnsHeatmap from './MonthlyReturnsHeatmap.vue';
const TimeAnalysis = defineAsyncComponent(() => import('./TimeAnalysis.vue'));
const FeesChart = defineAsyncComponent(() => import('./FeesChart.vue'));
import {
  getBestTrade,
  getWorstTrade,
  calculateDrawdown,
  calculateTotalPnL,
  calculateWinRate,
  calculateRiskRewardRatio,
  calculateProfitFactor,
  calculateSharpeRatio,
  calculateTotalFees,
  calculateAverageFeePerTrade,
  calculateFeeToPnLRatio,
  getTradeDate,
  istParts,
  getTradeYears,
  calculateExpectancy,
  calculateSideStats,
} from '../utils/calculations';

import { currencySymbol, formatCurrency, formatPercentage, formatRatio, formatShortDate, formatDrawdownPct, pnlClass } from '../utils/formatters';

export default {
  name: 'Analytics',
  components: {
    StatsCard,
    TradeCard,
    PnLChart,
    PnLDistributionChart,
    MaeMfeChart,
    StreakChart,
    SymbolPerformanceTable,
    SymbolEquityCurve,
    MonthlyReturnsHeatmap,
    TimeAnalysis,
    FeesChart,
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
    const activeSubTab = ref('performance');
    const subTabs = [
      { id: 'performance', label: 'Performance' },
      { id: 'symbols', label: 'Symbols' },
      { id: 'strategies', label: 'Strategies' },
      { id: 'behaviour', label: 'Behaviour and costs' },
    ];

    // Follows the newest year with trades until the user picks one
    const years = computed(() => getTradeYears(props.trades));
    const pickedYear = ref(null);
    const selectedYear = computed({
      get: () => (years.value.includes(pickedYear.value) ? pickedYear.value : years.value[0]),
      set: (year) => { pickedYear.value = year; },
    });

    const yearTrades = computed(() =>
      props.trades.filter((t) => istParts(getTradeDate(t))?.year === selectedYear.value)
    );

    // Filter closed trades for analytics
    const closedTrades = computed(() =>
      yearTrades.value.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'))
    );

    // Best and worst trades
    const bestTrade = computed(() => getBestTrade(closedTrades.value));
    const worstTrade = computed(() => getWorstTrade(closedTrades.value));

    // Risk metrics
    const drawdown = computed(() => calculateDrawdown(closedTrades.value));
    const day = (date) => formatShortDate(date).slice(0, 6);
    const drawdownStats = computed(() => {
      const d = drawdown.value;
      const share = d.maxDrawdownAmountPct === null ? '' : `${formatDrawdownPct(d.maxDrawdownAmountPct)}, `;
      return [
        {
          label: 'Max drawdown',
          value: formatCurrency(-d.maxDrawdown),
          valueClass: pnlClass(-d.maxDrawdown),
          subtitle: d.peakDate
            ? `${share}${day(d.peakDate)} to ${day(d.troughDate)}, ${d.recoveryDate ? `recovered ${day(d.recoveryDate)}` : 'not recovered'}`
            : 'No drawdown yet',
        },
        {
          label: 'Worst in %',
          value: formatDrawdownPct(d.maxDrawdownPct),
          valueClass: d.maxDrawdownPct ? 'loss' : '',
          subtitle: d.maxDrawdownPct === null
            ? 'No account balance recorded'
            : d.maxPctPeakDate ? `${day(d.maxPctPeakDate)} to ${day(d.maxPctTroughDate)}` : 'No drawdown yet',
        },
        {
          label: 'Current drawdown',
          value: formatCurrency(-d.currentDrawdown),
          valueClass: pnlClass(-d.currentDrawdown),
          subtitle: d.currentDrawdown === 0
            ? 'At a new high'
            : d.currentDrawdownPct === null ? 'Below the last high' : `${formatDrawdownPct(d.currentDrawdownPct)} of balance`,
        },
        { label: 'Longest drawdown', value: `${d.longestDays} days`, subtitle: 'Wait for a new high' },
        { label: 'Recovery factor', value: formatRatio(d.recoveryFactor), subtitle: 'Net PnL / max drawdown' },
      ];
    });
    const showPercent = ref(false);
    const sideStats = computed(() => calculateSideStats(closedTrades.value));

    const summary = computed(() => {
      const closed = closedTrades.value;
      const net = calculateTotalPnL(closed);
      return [
        { label: 'Net PnL', value: formatCurrency(net), valueClass: pnlClass(net) },
        { label: 'Win rate', value: formatPercentage(calculateWinRate(closed), 1) },
        { label: 'Expectancy', value: formatCurrency(calculateExpectancy(closed)), subtitle: 'Average per trade' },
        { label: 'Profit factor', value: formatRatio(calculateProfitFactor(closed)), subtitle: 'Profit / loss' },
        { label: 'Risk / reward', value: formatRatio(calculateRiskRewardRatio(closed)), subtitle: 'Average win / loss' },
        { label: 'Sharpe ratio', value: calculateSharpeRatio(closed).toFixed(2) },
      ];
    });
    const feeStats = computed(() => {
      const share = calculateFeeToPnLRatio(closedTrades.value);
      return [
        { label: 'Total', value: formatCurrency(-calculateTotalFees(closedTrades.value)) },
        { label: 'Average per trade', value: formatCurrency(-calculateAverageFeePerTrade(closedTrades.value)) },
        { label: 'Share of gross PnL', value: share === null ? '—' : formatPercentage(share, 1) },
      ];
    });

    return {
      activeSubTab,
      subTabs,
      selectedYear,
      years,
      yearTrades,
      closedTrades,
      bestTrade,
      worstTrade,
      drawdown,
      drawdownStats,
      summary,
      feeStats,
      showPercent,
      sideStats,
      formatCurrency,
      currencySymbol,
      formatPercentage,
      formatRatio,
      pnlClass,
    };
  },
};
</script>

<style scoped>
.stat-grid.panel {
  display: grid;
}

.divided {
  padding-top: var(--spacing-lg);
  border-top: 1px solid var(--color-border);
}

.returns {
  flex: 3 1 min(460px, 100%);
}

.fees {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-xl);
}

.fees > :last-child {
  flex: 4 1 min(460px, 100%);
  width: auto;
}

.fee-stats {
  display: flex;
  flex: 1 1 180px;
  flex-direction: column;
  gap: 18px;
}

@media (max-width: 640px) {
  .stat-grid {
    grid-template-columns: 1fr 1fr;
  }

  .fee-stats {
    flex: 1 1 100%;
  }
}
</style>
