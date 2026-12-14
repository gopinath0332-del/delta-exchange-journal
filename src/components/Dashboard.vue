<template>
  <div class="dashboard fade-in">
    <div class="page-header">
      <div>
        <h1>Overview</h1>
        <p>{{ profileMode === 'PAPER' ? 'Paper' : 'Live' }} account · {{ selectedYear }}</p>
      </div>
      <div class="page-actions">
        <label class="field-inline" for="globalYearFilter">
          Year
          <select v-model="selectedYear" id="globalYearFilter" class="select">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </label>
      </div>
    </div>

    <div class="mb-lg">
      <TradeCounter :totalTrades="trades.length" :profileMode="profileMode" />
    </div>

    <!-- Key Stats Grid -->
      <div class="mb-lg">
        <!-- Hero Row: Always Visible -->
        <div class="grid grid-cols-3 gap-sm mb-lg">
          <StatsCard
            label="Net PnL"
            :value="formatCurrency(totalPnL)"
            :valueClass="totalPnL >= 0 ? 'profit' : 'loss'"
          />
          <StatsCard
            label="Win Rate"
            :value="formatPercentage(winRate)"
          />
          <StatsCard
            label="Total Trades"
            :value="totalTrades"
            :subtitle="totalClosedTrades + ' closed'"
          />
          <StatsCard
            label="Avg Daily PnL"
            :value="formatCurrency(dailyStats.avgDailyPnL)"
            :valueClass="dailyStats.avgDailyPnL >= 0 ? 'profit' : 'loss'"
          />
          <StatsCard
            label="Total Fees"
            :value="formatCurrency(totalFees)"
            valueClass="loss"
          />
          <StatsCard
            label="Total Funding Charge"
            :value="formatCurrency(totalFunding)"
            :valueClass="totalFunding >= 0 ? 'profit' : 'loss'"
          />
        </div>

        <!-- Detailed Metrics Tabs -->
        <div class="glass-card p-lg">
          <div class="tabs" role="tablist">
            <button
              v-for="t in [['daily', 'Daily'], ['consistency', 'Consistency'], ['financials', 'Financials']]"
              :key="t[0]"
              role="tab"
              :aria-selected="activeTab === t[0]"
              :class="['tab', { active: activeTab === t[0] }]"
              @click="activeTab = t[0]"
            >
              {{ t[1] }}
            </button>
          </div>

          <div v-if="activeTab === 'daily'" class="grid grid-cols-4 gap-sm kpi-grid">
            <StatsCard label="Total Trading Days" :value="dailyStats.tradingDays" />
            <StatsCard label="Winning Days" :value="dailyStats.winningDays" valueClass="profit" />
            <StatsCard label="Loss Days" :value="dailyStats.lossDays" valueClass="loss" />
            <StatsCard label="Max Profit Day" :value="formatCurrency(dailyStats.maxProfitDay)" valueClass="profit" />
            <StatsCard label="Max Loss Day" :value="formatCurrency(dailyStats.maxLossDay)" valueClass="loss" />
          </div>

          <div v-else-if="activeTab === 'consistency'" class="grid grid-cols-4 gap-sm kpi-grid">
            <StatsCard label="Max Win Streak" :value="streaks.longestWinStreak" valueClass="profit" />
            <StatsCard label="Max Loss Streak" :value="streaks.longestLossStreak" valueClass="loss" />
            <StatsCard label="Avg Profit/Day" :value="formatCurrency(dailyAverages.avgProfitDay)" valueClass="profit" />
            <StatsCard label="Avg Loss/Day" :value="formatCurrency(dailyAverages.avgLossDay)" valueClass="loss" />
          </div>

          <div v-else-if="activeTab === 'financials'" class="grid grid-cols-4 gap-sm kpi-grid">
            <StatsCard label="Total Profit" :value="formatCurrency(grossTotals.totalProfit)" valueClass="profit" />
            <StatsCard label="Total Loss" :value="formatCurrency(grossTotals.totalLoss)" valueClass="loss" />
            <StatsCard label="Total Fees" :value="formatCurrency(totalFees)" valueClass="loss" />
            <StatsCard label="Total Funding" :value="formatCurrency(totalFunding)" :valueClass="totalFunding >= 0 ? 'profit' : 'loss'" />
            <StatsCard
              label="Sharpe Ratio"
              :value="sharpeRatio.toFixed(2)"
              :valueClass="sharpeRatio >= 1.0 ? 'profit' : sharpeRatio >= 0.5 ? 'neutral' : 'loss'"
            />
            <StatsCard
              label="Ending Account Equity"
              :value="formatCurrency(endingAccountEquity)"
              :valueClass="endingAccountEquity >= 0 ? 'profit' : 'loss'"
            />
            <StatsCard
              label="Max Drawdown"
              :value="formatCurrency(-drawdown.maxDrawdown)"
              valueClass="loss"
              :subtitle="drawdown.maxDrawdownPct === null ? '' : `Worst in %: ${formatDrawdownPct(drawdown.maxDrawdownPct)}`"
            />
            <StatsCard
              label="Current Drawdown"
              :value="formatCurrency(-drawdown.currentDrawdown)"
              :valueClass="drawdown.currentDrawdown > 0 ? 'loss' : 'profit'"
              :subtitle="drawdown.currentDrawdownPct === null ? '' : `${formatDrawdownPct(drawdown.currentDrawdownPct)} of balance`"
            />
          </div>
        </div>
      </div>

      <!-- Performance Charts -->
      <div class="glass-card p-lg mb-lg flex flex-col">
        <div class="flex justify-between items-center mb-lg">
          <h3>Yearly PnL Curve</h3>
          <div class="text-muted text-sm">Cumulative growth for {{ selectedYear }}</div>
        </div>
        <div class="flex-grow">
          <PnLChart :trades="pnlTrades" :showMonthFilter="false" />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-lg mb-lg">
        <div class="glass-card p-lg flex flex-col">
          <div class="flex justify-between items-center mb-lg">
            <h3>Monthly PnL Curve</h3>
            <div class="text-muted text-sm">Cumulative growth by month</div>
          </div>
          <div class="flex-grow">
            <PnLChart :trades="pnlTrades" />
          </div>
        </div>

        <div class="glass-card p-lg flex flex-col">
          <div class="flex justify-between items-center mb-lg">
            <h3>PnL by Symbol</h3>
            <div class="text-muted text-sm">PnL distribution per symbol</div>
          </div>
          <div class="flex-grow">
            <PnLBreakdown :trades="closedTrades" />
          </div>
        </div>
      </div>

      <!-- Monthly Breakdown -->
      <div class="glass-card p-lg mb-lg">
        <div class="flex justify-between items-center mb-lg">
          <h3>Monthly Performance Breakdown</h3>
          <div class="text-muted text-sm">Detailed metrics by month for {{ selectedYear }}</div>
        </div>
        <MonthlyBreakdownCard :data="monthlyBreakdown" />
      </div>

      <!-- Open Trades -->
      <div class="glass-card p-lg">
        <div class="flex justify-between items-center mb-lg">
          <h3>Open Trades</h3>
        </div>
        <TradeList :trades="openTrades" :limit="5" />
      </div>
    </div>
  </template>

<script>
import { defineAsyncComponent } from 'vue';
import MonthlyBreakdownCard from './MonthlyBreakdownCard.vue';
import { ref, computed } from 'vue';
import StatsCard from './StatsCard.vue';
import TradeList from './TradeList.vue';
const PnLChart = defineAsyncComponent(() => import('./PnLChart.vue'));
const PnLBreakdown = defineAsyncComponent(() => import('./PnLBreakdown.vue'));
import TradeCounter from './TradeCounter.vue';
import {
  calculateTotalPnL,
  calculateWinRate,
  calculateAverageProfit,
  calculateAverageLoss,
  calculateMonthlyBreakdown,
  calculateDailyPnLMap,
  calculateDailyStats,
  calculateGrossTotals,
  calculateDailyAverages,
  calculateTotalFees,
  calculateTotalFunding,
  calculateStreaks,
  getTradePnL,
  calculateSharpeRatio,
  calculateEndingAccountEquity,
  getTradeDate,
  istParts,
  getTradeYears,
  calculateDrawdown,
} from '../utils/calculations';
import { formatCurrency, formatPercentage, formatDrawdownPct } from '../utils/formatters';

export default {
  name: 'Dashboard',
  components: {
    StatsCard,
    TradeList,
    PnLChart,
    PnLBreakdown,
    MonthlyBreakdownCard,
    TradeCounter,
  },
  props: {
    trades: {
      type: Array,
      required: true,
    },
    profileMode: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    // Follows the newest year with trades until the user picks one
    const years = computed(() => getTradeYears(props.trades));
    const pickedYear = ref(null);
    const selectedYear = computed({
      get: () => (years.value.includes(pickedYear.value) ? pickedYear.value : years.value[0]),
      set: (year) => { pickedYear.value = year; },
    });
    const activeTab = ref('daily');


    // Computed statistics
    const closedTrades = computed(() =>
      props.trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED') &&
        istParts(getTradeDate(t))?.year === selectedYear.value)
    );

    const openTrades = computed(() =>
      props.trades.filter((t) => t.status === 'OPEN' &&
        istParts(getTradeDate(t))?.year === selectedYear.value)
    );

    // All trades with realized PnL (CLOSED + PARTIAL_CLOSED) for the selected year
    const pnlTrades = computed(() =>
      props.trades.filter((t) =>
        (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED') &&
        istParts(getTradeDate(t))?.year === selectedYear.value
      )
    );

    const totalClosedTrades = computed(() => closedTrades.value.length);

    const totalTrades = computed(() =>
      props.trades.filter((t) =>
        istParts(getTradeDate(t))?.year === selectedYear.value
      ).length
    );

    const totalPnL = computed(() => calculateTotalPnL(closedTrades.value));

    const winRate = computed(() => calculateWinRate(closedTrades.value));

    const winningTrades = computed(() =>
      closedTrades.value.filter((t) => getTradePnL(t) > 0).length
    );

    const avgProfit = computed(() =>
      calculateAverageProfit(closedTrades.value)
    );

    const avgLoss = computed(() => calculateAverageLoss(closedTrades.value));

    const recentTrades = computed(() =>
      props.trades
        .filter(t => istParts(getTradeDate(t))?.year === selectedYear.value)
        .slice(0, 5)
    );

    const overallPnLPercent = computed(() => {
      // Calculate overall PnL percentage based on total margin used
      const totalMargin = closedTrades.value.reduce(
        (sum, t) => sum + (t.margin_used || 0),
        0
      );
      if (totalMargin === 0) return 0;
      return (totalPnL.value / totalMargin) * 100;
    });

    const monthlyBreakdown = computed(() => calculateMonthlyBreakdown(closedTrades.value));

    const dailyPnLMap = computed(() => calculateDailyPnLMap(closedTrades.value));
    const dailyStats = computed(() => calculateDailyStats(dailyPnLMap.value));
    const dailyAverages = computed(() => calculateDailyAverages(dailyPnLMap.value));
    const grossTotals = computed(() => calculateGrossTotals(closedTrades.value));
    const streaks = computed(() => calculateStreaks(closedTrades.value));
    const totalFees = computed(() => calculateTotalFees(closedTrades.value));
    const totalFunding = computed(() => calculateTotalFunding(closedTrades.value));
    const sharpeRatio = computed(() => calculateSharpeRatio(closedTrades.value));
    const drawdown = computed(() => calculateDrawdown(closedTrades.value));
    const endingAccountEquity = computed(() =>
      calculateEndingAccountEquity(closedTrades.value)
    );

    return {
      selectedYear,
      activeTab,
      years,
      closedTrades,
      openTrades,
      pnlTrades,
      totalClosedTrades,
      totalTrades,
      totalPnL,
      winRate,
      winningTrades,
      avgProfit,
      avgLoss,
      recentTrades,
      overallPnLPercent,
      monthlyBreakdown,
      dailyPnLMap,
      dailyStats,
      dailyAverages,
      grossTotals,
      streaks,
      totalFees,
      totalFunding,
      sharpeRatio,
      endingAccountEquity,
      drawdown,
      formatDrawdownPct,
      formatCurrency,
      formatPercentage,
    };
  },
};
</script>

<style scoped>
.dashboard {
  padding: var(--spacing-md) 0;
}

.text-muted {
  color: var(--color-text-muted);
}

.text-sm {
  font-size: var(--font-size-xs);
}

.dashboard h3 {
  margin: 0;
}

/* Tiles inside a panel: drop their own border, use hairline dividers */
.kpi-grid :deep(.stats-card) {
  background: var(--color-bg-primary);
}
</style>
