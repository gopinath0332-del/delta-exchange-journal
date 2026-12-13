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
      <!-- OVERVIEW TAB -->
      <div v-if="activeSubTab === 'overview'" class="fade-in">
        <!-- Performance Ratio Metrics -->
        <div class="grid grid-cols-4 gap-sm mb-lg">
          <StatsCard
            label="Win Rate"
            :value="formatPercentage(winRate)"
            :valueClass="winRate >= 50 ? 'profit' : 'loss'"
            subtitle="Percentage of profitable trades"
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
        </div>

        <!-- Behavioral & Risk Analysis Group -->
        <div class="section-group mb-xl">
          <div class="flex-between mb-md px-sm">
            <h3 class="text-sm uppercase tracking-wider text-tertiary">Psychology & Risk Momentum</h3>
            <span class="text-xs text-muted">Behavioral health indicators</span>
          </div>
          <div class="grid grid-cols-5 gap-sm">
            <StatsCard
              label="Current Streak"
              :value="currentStreakInfo.count"
              :valueClass="currentStreakInfo.type === 'win' ? 'profit' : currentStreakInfo.type === 'loss' ? 'loss' : 'neutral'"
              :subtitle="currentStreakInfo.message"
            />
            <StatsCard
              label="Longest Win"
              :value="streakStats.longestWinStreak"
              valueClass="profit"
              subtitle="Best run"
            />
            <StatsCard
              label="Longest Loss"
              :value="streakStats.longestLossStreak"
              valueClass="loss"
              subtitle="Worst run"
            />
            <StatsCard
              label="Max Drawdown"
              :value="formatCurrency(-Math.abs(maxDrawdown))"
              valueClass="loss"
              subtitle="Peak drop"
            />
            <StatsCard
              label="Discipline"
              :value="avgDisciplineScore !== null ? avgDisciplineScore.toFixed(0) : 'N/A'"
              :valueClass="avgDisciplineScore === null ? 'neutral' : (avgDisciplineScore >= 80 ? 'profit' : avgDisciplineScore >= 60 ? 'neutral' : 'loss')"
              subtitle="Plan adherence"
              tooltip="Measures adherence to your 1R risk plan. Penalties apply for losing >1R (moving stops) or capturing <2R on winners (early exits)."
            />
          </div>
        </div>

        <!-- PnL Chart -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Cumulative PnL Performance</h3>
          <PnLChart :trades="yearTrades" :showMonthFilter="false" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <PnLDistributionChart :trades="yearTrades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">MAE / MFE Chart</h3>
          <MaeMfeChart :trades="yearTrades" />
        </div>

        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Equity Curve / Weekly Candlestick</h3>
          <WeeklyEquityCandlestick :trades="trades" />
        </div>
      </div>

      <!-- ASSETS TAB -->
      <div v-if="activeSubTab === 'assets'" class="fade-in">
        <!-- Strategy Performance -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Strategy Performance</h3>
          <StrategyPerformance :trades="yearTrades" />
        </div>

        <!-- Symbol Performance Chart -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Symbol Performance (PnL Distribution)</h3>
          <PnLBreakdown :trades="yearTrades" :showMonthFilter="false" />
        </div>

        <!-- Funding Fees by Symbol -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Funding Fees by Symbol</h3>
          <FundingBySymbol :trades="yearTrades" />
        </div>

        <!-- Per-Symbol Equity Curve -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">PnL Equity Curve by Symbol</h3>
          <SymbolEquityCurve :trades="yearTrades" />
        </div>

        <!-- Detailed Symbol Performance Table -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Detailed Symbol Analysis</h3>
          <SymbolPerformanceTable :trades="yearTrades" />
        </div>
      </div>

      <!-- INSIGHTS TAB -->
      <div v-if="activeSubTab === 'insights'" class="fade-in">
        <!-- Win/Loss Streak Distribution -->
        <div class="glass-card p-lg mb-lg">
          <div class="flex-between mb-md">
            <h3>Streak Distribution</h3>
            <span class="text-xs text-muted">Frequency of consecutive wins vs. losses</span>
          </div>
          <StreakChart :trades="yearTrades" />
        </div>

        <!-- Time Analysis -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Time-Based Performance</h3>
          <TimeAnalysis :trades="yearTrades" />
        </div>
      </div>

      <!-- ACTIVITY TAB -->
      <div v-if="activeSubTab === 'activity'" class="fade-in">
        <div class="grid grid-cols-3 gap-sm mb-lg">
          <StatsCard
            label="Total Fees"
            :value="formatCurrency(totalFees)"
            valueClass="loss"
            subtitle="Total cost of trading"
          />
          <StatsCard
            label="Avg Fee / Trade"
            :value="formatCurrency(avgFeePerTrade)"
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
          <FeesChart :trades="yearTrades" />
        </div>
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Monthly Returns Heatmap</h3>
          <MonthlyReturnsHeatmap :trades="trades" />
        </div>

        <!-- Calendar Heatmap -->
        <div class="glass-card p-lg mb-lg">
          <h3 class="mb-md">Trading Activity Calendar</h3>
          <CalendarHeatmap :trades="yearTrades" />
        </div>

        <!-- Best & Worst Trades -->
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
const WeeklyEquityCandlestick = defineAsyncComponent(() => import('./WeeklyEquityCandlestick.vue'));
const StreakChart = defineAsyncComponent(() => import('./StreakChart.vue'));
const StrategyPerformance = defineAsyncComponent(() => import('./StrategyPerformance.vue'));
const PnLBreakdown = defineAsyncComponent(() => import('./PnLBreakdown.vue'));
const SymbolPerformanceTable = defineAsyncComponent(() => import('./SymbolPerformanceTable.vue'));
const SymbolEquityCurve = defineAsyncComponent(() => import('./SymbolEquityCurve.vue'));
const FundingBySymbol = defineAsyncComponent(() => import('./FundingBySymbol.vue'));
const CalendarHeatmap = defineAsyncComponent(() => import('./CalendarHeatmap.vue'));
const MonthlyReturnsHeatmap = defineAsyncComponent(() => import('./MonthlyReturnsHeatmap.vue'));
const TimeAnalysis = defineAsyncComponent(() => import('./TimeAnalysis.vue'));
const FeesChart = defineAsyncComponent(() => import('./FeesChart.vue'));
import {
  getBestTrade,
  getWorstTrade,
  calculateStreaks,
  getCurrentStreak,
  calculateMaxDrawdown,
  calculateWinRate,
  calculateRiskRewardRatio,
  calculateProfitFactor,
  calculateDisciplineScore,
  calculateSharpeRatio,
  calculateTotalFees,
  calculateAverageFeePerTrade,
  calculateFeeToPnLRatio,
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
    WeeklyEquityCandlestick,
    StreakChart,
    StrategyPerformance,
    PnLBreakdown,
    SymbolPerformanceTable,
    SymbolEquityCurve,
    FundingBySymbol,
    CalendarHeatmap,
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
    const activeSubTab = ref('overview');
    const subTabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'assets', label: 'Assets & Strategies' },
      { id: 'insights', label: 'Insights' },
      { id: 'activity', label: 'Activity' },
    ];

    const selectedYear = ref(new Date().getFullYear());

    const years = computed(() => {
      const yearSet = new Set();
      props.trades.forEach((t) => {
        const d = t.entry_timestamp?.toDate?.() || new Date(t.entry_timestamp);
        if (d && !isNaN(d)) yearSet.add(d.getFullYear());
      });
      const currentYear = new Date().getFullYear();
      yearSet.add(currentYear);
      return Array.from(yearSet).sort((a, b) => b - a);
    });

    const yearTrades = computed(() =>
      props.trades.filter((t) => {
        const d = t.entry_timestamp?.toDate?.() || new Date(t.entry_timestamp);
        return d.getFullYear() === selectedYear.value;
      })
    );

    // Filter closed trades for analytics
    const closedTrades = computed(() =>
      yearTrades.value.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'))
    );

    // Best and worst trades
    const bestTrade = computed(() => getBestTrade(closedTrades.value));
    const worstTrade = computed(() => getWorstTrade(closedTrades.value));

    // Streak statistics
    const streakStats = computed(() => calculateStreaks(closedTrades.value));
    const currentStreakInfo = computed(() => getCurrentStreak(closedTrades.value));
    
    // Risk metrics
    const maxDrawdown = computed(() => calculateMaxDrawdown(closedTrades.value));

    // Performance Ratios
    const winRate = computed(() => calculateWinRate(closedTrades.value));
    const riskRewardRatio = computed(() => calculateRiskRewardRatio(closedTrades.value));
    const profitFactor = computed(() => calculateProfitFactor(closedTrades.value));
    const sharpeRatio = computed(() => calculateSharpeRatio(closedTrades.value));

    const avgDisciplineScore = computed(() => {
      const scores = closedTrades.value
        .map(t => calculateDisciplineScore(t))
        .filter(s => s !== null);
      if (scores.length === 0) return null;
      return scores.reduce((sum, s) => sum + s, 0) / scores.length;
    });

    const totalFees = computed(() => calculateTotalFees(yearTrades.value));
    const avgFeePerTrade = computed(() => calculateAverageFeePerTrade(yearTrades.value));
    const feeToPnLRatio = computed(() => calculateFeeToPnLRatio(yearTrades.value));

    return {
      activeSubTab,
      subTabs,
      selectedYear,
      years,
      yearTrades,
      bestTrade,
      worstTrade,
      streakStats,
      currentStreakInfo,
      maxDrawdown,
      winRate,
      riskRewardRatio,
      profitFactor,
      sharpeRatio,
      avgDisciplineScore,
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

.text-muted {
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--spacing-xl);
}
</style>
