<template>
  <div class="analytics fade-in">
    <!-- Header -->
    <div class="page-header">
      <div>
        <h1>Analytics</h1>
        <p>{{ profileMode === 'PAPER' ? 'Paper' : 'Live' }} account · {{ selectedYear }}</p>
      </div>

      <div class="page-actions">
        <div class="segmented" role="tablist">
          <button 
            v-for="tab in subTabs" 
            :key="tab.id"
            @click="activeSubTab = tab.id"
            :class="{ active: activeSubTab === tab.id }"
            role="tab"
            :aria-selected="activeSubTab === tab.id"
          >
            {{ tab.label }}
          </button>
        </div>
        <label class="field-inline" for="analyticsYearFilter">
          Year
          <select v-model="selectedYear" id="analyticsYearFilter" class="select">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </label>
      </div>
    </div>

    <!-- Tab Content -->
    <div class="tab-content">
      <!-- PERFORMANCE TAB -->
      <div v-if="activeSubTab === 'performance'" class="fade-in">
        <div class="grid grid-cols-3 gap-sm mb-lg">
          <StatsCard
            label="Win Rate"
            :value="formatPercentage(winRate)"
            subtitle="Percentage of profitable trades"
          />
          <StatsCard
            label="Expectancy"
            :value="formatCurrency(expectancy, '$', 2)"
            :valueClass="expectancy >= 0 ? 'profit' : 'loss'"
            subtitle="Average net PnL per trade"
          />
          <StatsCard
            label="Profit Factor"
            :value="formatRatio(profitFactor)"
            :valueClass="profitFactor >= 1.5 ? 'profit' : profitFactor >= 1 ? 'neutral' : 'loss'"
            subtitle="Gross Profit / Gross Loss"
          />
          <StatsCard
            label="Risk/Reward"
            :value="formatRatio(riskRewardRatio)"
            :valueClass="riskRewardRatio >= 1.5 ? 'profit' : riskRewardRatio >= 1 ? 'neutral' : 'loss'"
            subtitle="Avg Win / Avg Loss"
          />
          <StatsCard
            label="Sharpe Ratio"
            :value="sharpeRatio.toFixed(2)"
            :valueClass="sharpeRatio >= 1.0 ? 'profit' : sharpeRatio >= 0.5 ? 'neutral' : 'loss'"
            subtitle="Risk-adjusted return"
          />
          <StatsCard
            label="Max Drawdown"
            :value="formatCurrency(-Math.abs(maxDrawdown), '$', 2)"
            valueClass="loss"
            subtitle="Largest drop from a peak"
          />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Cumulative PnL</h3>
          <PnLChart :trades="yearTrades" :showMonthFilter="false" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Long vs Short</h3>
          <div class="table-scroll">
            <table class="table">
              <thead>
                <tr>
                  <th>Side</th>
                  <th>Trades</th>
                  <th>Win Rate</th>
                  <th>Expectancy</th>
                  <th>Profit Factor</th>
                  <th>Net PnL</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in sideStats" :key="row.side">
                  <td>{{ row.side }}</td>
                  <td>{{ row.count }}</td>
                  <td>{{ formatPercentage(row.winRate) }}</td>
                  <td :class="row.expectancy >= 0 ? 'profit' : 'loss'">{{ formatCurrency(row.expectancy, '$', 2) }}</td>
                  <td>{{ formatRatio(row.profitFactor) }}</td>
                  <td :class="row.pnl >= 0 ? 'profit' : 'loss'">{{ formatCurrency(row.pnl, '$', 2) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Monthly Returns (all years)</h3>
          <MonthlyReturnsHeatmap :trades="trades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Return per Trade Distribution</h3>
          <PnLDistributionChart :trades="yearTrades" />
        </div>
      </div>

      <!-- SYMBOLS TAB -->
      <div v-if="activeSubTab === 'symbols'" class="fade-in">
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Symbol Analysis</h3>
          <SymbolPerformanceTable :trades="yearTrades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">PnL Equity Curve by Symbol</h3>
          <SymbolEquityCurve :trades="yearTrades" />
        </div>
      </div>

      <!-- BEHAVIOUR & COSTS TAB -->
      <div v-if="activeSubTab === 'behaviour'" class="fade-in">
        <div class="glass-card p-lg mb-lg">
          <div class="flex-between mb-md">
            <h3>Streak Distribution</h3>
            <span class="text-xs text-muted">Frequency of consecutive wins vs. losses</span>
          </div>
          <StreakChart :trades="yearTrades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <div class="flex-between mb-md">
            <h3>Time-Based Performance</h3>
            <span class="text-xs text-muted">By when trades closed</span>
          </div>
          <TimeAnalysis :trades="yearTrades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">MAE / MFE</h3>
          <MaeMfeChart :trades="yearTrades" />
        </div>

        <div class="grid grid-cols-3 gap-sm mb-lg">
          <StatsCard
            label="Total Fees"
            :value="formatCurrency(totalFees, '$', 2)"
            valueClass="loss"
            subtitle="Total cost of trading"
          />
          <StatsCard
            label="Avg Fee / Trade"
            :value="formatCurrency(avgFeePerTrade, '$', 2)"
            valueClass="neutral"
            subtitle="Mean fee per execution"
          />
          <StatsCard
            label="Fee / Gross PnL"
            :value="feeToPnLRatio !== null ? formatPercentage(feeToPnLRatio) : 'N/A'"
            :valueClass="feeToPnLRatio !== null && feeToPnLRatio > 10 ? 'loss' : 'profit'"
            subtitle="Cost of doing business"
          />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Fees by Date</h3>
          <FeesChart :trades="closedTrades" />
        </div>

        <div class="grid grid-cols-2 gap-lg mb-lg">
          <div class="glass-card p-lg">
            <h3 class="mb-md">Best trade</h3>
            <TradeCard v-if="bestTrade" :trade="bestTrade" compact />
            <p v-else class="text-muted">No closed trades yet</p>
          </div>

          <div class="glass-card p-lg">
            <h3 class="mb-md">Worst trade</h3>
            <TradeCard v-if="worstTrade" :trade="worstTrade" compact />
            <p v-else class="text-muted">No closed trades yet</p>
          </div>
        </div>
      </div>
    </div>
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
const SymbolPerformanceTable = defineAsyncComponent(() => import('./SymbolPerformanceTable.vue'));
const SymbolEquityCurve = defineAsyncComponent(() => import('./SymbolEquityCurve.vue'));
const MonthlyReturnsHeatmap = defineAsyncComponent(() => import('./MonthlyReturnsHeatmap.vue'));
const TimeAnalysis = defineAsyncComponent(() => import('./TimeAnalysis.vue'));
const FeesChart = defineAsyncComponent(() => import('./FeesChart.vue'));
import {
  getBestTrade,
  getWorstTrade,
  calculateMaxDrawdown,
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

import { formatCurrency, formatPercentage, formatRatio } from '../utils/formatters';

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
      { id: 'behaviour', label: 'Behaviour & Costs' },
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
    const maxDrawdown = computed(() => calculateMaxDrawdown(closedTrades.value));
    const expectancy = computed(() => calculateExpectancy(closedTrades.value));
    const sideStats = computed(() => calculateSideStats(closedTrades.value));

    // Performance Ratios
    const winRate = computed(() => calculateWinRate(closedTrades.value));
    const riskRewardRatio = computed(() => calculateRiskRewardRatio(closedTrades.value));
    const profitFactor = computed(() => calculateProfitFactor(closedTrades.value));
    const sharpeRatio = computed(() => calculateSharpeRatio(closedTrades.value));

    const totalFees = computed(() => calculateTotalFees(closedTrades.value));
    const avgFeePerTrade = computed(() => calculateAverageFeePerTrade(closedTrades.value));
    const feeToPnLRatio = computed(() => calculateFeeToPnLRatio(closedTrades.value));

    return {
      activeSubTab,
      subTabs,
      selectedYear,
      years,
      yearTrades,
      closedTrades,
      bestTrade,
      worstTrade,
      maxDrawdown,
      expectancy,
      sideStats,
      winRate,
      riskRewardRatio,
      profitFactor,
      sharpeRatio,
      totalFees,
      avgFeePerTrade,
      feeToPnLRatio,
      formatCurrency,
      formatPercentage,
      formatRatio,
    };
  },
};
</script>

<style scoped>
.analytics {
  padding: var(--spacing-md) 0;
}

.tab-content {
  animation: fadeIn 150ms ease-out;
}

.table-scroll {
  overflow-x: auto;
}

p.text-muted {
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--spacing-xl);
}
</style>
