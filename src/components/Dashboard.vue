<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1>Overview</h1>
        <p>{{ profileMode === 'PAPER' ? 'Paper' : 'Live' }} account, {{ selectedYear }}</p>
      </div>
      <label class="field">
        Year
        <select v-model="selectedYear" class="select">
          <option v-for="year in years" :key="year" :value="year">{{ year }}</option>
        </select>
      </label>
    </header>

    <section class="panel" aria-label="Net PnL">
      <div class="hero">
        <div>
          <p class="hero-label">Net PnL, after fees and funding</p>
          <p class="hero-value" :class="pnlClass(totalPnL)">{{ formatCurrency(totalPnL) }}</p>
          <p v-if="thisMonth" class="hero-label">
            {{ formatSignedCurrency(thisMonth.pnl) }} in {{ thisMonth.month }} so far
          </p>
        </div>
        <div class="stat-row">
          <StatsCard v-for="item in headline" :key="item.label" v-bind="item" />
        </div>
      </div>

      <div class="panel-head">
        <span class="small">
          Running total, with each {{ period === 'year' ? 'week' : 'trading day' }} below it
          <template v-if="period === 'month'">
            · <strong :class="pnlClass(chartPnL)">{{ formatSignedCurrency(chartPnL) }}</strong>
          </template>
        </span>
        <div class="page-actions">
          <select v-if="period === 'month'" v-model="month" class="select month" aria-label="Month">
            <option v-for="m in months" :key="m.value" :value="m.value">{{ m.label }}</option>
          </select>
          <div class="segmented" role="group" aria-label="Chart period">
            <button type="button" :aria-pressed="period === 'year'" @click="period = 'year'">Year</button>
            <button type="button" :aria-pressed="period === 'month'" @click="period = 'month'">Month</button>
          </div>
        </div>
      </div>
      <PnLChart :trades="chartTrades" :below="period === 'year' ? 'weeks' : 'days'" />
    </section>

    <div class="panel-row">
      <MonthlyBreakdownCard class="months" :data="monthlyBreakdown" />
      <PnLBreakdown class="symbols" :trades="closedTrades" />
    </div>

    <section class="panel">
      <div class="panel-head">
        <h2>Recently closed</h2>
        <RouterLink v-if="recentlyClosed.length" :to="{ path: '/trades', query: { status: 'CLOSED' } }">See all</RouterLink>
      </div>
      <TradeList :trades="recentlyClosed" view="closed" />
    </section>

    <div class="panel-row">
      <section class="panel symbols">
        <div class="panel-head">
          <h2>Open trades</h2>
          <RouterLink v-if="openTrades.length" :to="{ path: '/trades', query: { status: 'OPEN' } }">
            See all {{ openTrades.length }}
          </RouterLink>
        </div>
        <TradeList :trades="openTrades" view="open" :limit="5" />
      </section>

      <section class="panel key-numbers">
        <h2>Key numbers</h2>
        <div class="key-groups">
          <div v-for="group in keyNumbers" :key="group.title">
            <h3>{{ group.title }}</h3>
            <dl class="kv">
              <div v-for="row in group.rows" :key="row.label">
                <dt>{{ row.label }}</dt>
                <dd :class="row.className">{{ row.value }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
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
import PnLBreakdown from './PnLBreakdown.vue';
import {
  calculateTotalPnL,
  calculateWinRate,
  calculateMonthlyBreakdown,
  calculateDailyPnLMap,
  calculateDailyStats,
  calculateGrossTotals,
  calculateDailyAverages,
  calculateTotalFees,
  calculateTotalFunding,
  calculateFeeToPnLRatio,
  calculateStreaks,
  getTradePnL,
  calculateSharpeRatio,
  calculateEndingAccountEquity,
  getTradeDate,
  istParts,
  getTradeYears,
  calculateDrawdown,
} from '../utils/calculations';
import { formatCurrency, formatSignedCurrency, formatPercentage, formatDrawdownPct, pnlClass } from '../utils/formatters';
import { useMonthFilter } from '../utils/useMonthFilter';
import { useJournalStore } from '../stores/journal';

export default {
  name: 'Dashboard',
  components: {
    StatsCard,
    TradeList,
    PnLChart,
    PnLBreakdown,
    MonthlyBreakdownCard,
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
    const journal = useJournalStore();
    // Follows the newest year with trades until the user picks one
    const years = computed(() => getTradeYears(props.trades));
    const pickedYear = ref(null);
    const selectedYear = computed({
      get: () => (years.value.includes(pickedYear.value) ? pickedYear.value : years.value[0]),
      set: (year) => { pickedYear.value = year; },
    });

    const inYear = computed(() =>
      props.trades.filter((t) => istParts(getTradeDate(t))?.year === selectedYear.value)
    );
    const closedTrades = computed(() =>
      inYear.value.filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    );
    // Cut to five here, not with TradeList's limit, so sorting a column keeps the same trades
    const recentlyClosed = computed(() =>
      closedTrades.value
        .filter((t) => t.status === 'CLOSED')
        .sort((a, b) => getTradeDate(b) - getTradeDate(a))
        .slice(0, 5)
    );
    const openTrades = computed(() => inYear.value.filter((t) => t.status === 'OPEN'));

    const period = ref('year');
    const { month, months, monthTrades } = useMonthFilter(() => closedTrades.value, 'latest');
    const chartTrades = computed(() => (period.value === 'month' ? monthTrades.value : closedTrades.value));
    const chartPnL = computed(() => calculateTotalPnL(chartTrades.value));

    const totalPnL = computed(() => calculateTotalPnL(closedTrades.value));
    const monthlyBreakdown = computed(() => calculateMonthlyBreakdown(closedTrades.value));
    const thisMonth = computed(() => {
      const now = istParts(new Date());
      return now.year === selectedYear.value ? monthlyBreakdown.value[now.month] : null;
    });

    const dailyPnLMap = computed(() => calculateDailyPnLMap(closedTrades.value));
    const days = computed(() => calculateDailyStats(dailyPnLMap.value));

    const headline = computed(() => {
      const closed = closedTrades.value;
      const won = closed.filter((t) => getTradePnL(t) > 0).length;
      const lost = closed.filter((t) => getTradePnL(t) < 0).length;
      const feeShare = calculateFeeToPnLRatio(closed);
      const funding = calculateTotalFunding(closed);
      return [
        { label: 'Win rate', value: formatPercentage(calculateWinRate(closed), 1), subtitle: `${won} won, ${lost} lost` },
        { label: 'Trades', value: inYear.value.length, subtitle: `${openTrades.value.length} still open` },
        { label: 'Average day', value: formatCurrency(days.value.avgDailyPnL), subtitle: `${days.value.tradingDays} trading days` },
        { label: 'Fees', value: formatCurrency(-calculateTotalFees(closed)), subtitle: feeShare === null ? '' : `${formatPercentage(feeShare, 1)} of gross` },
        { label: 'Funding', value: formatSignedCurrency(funding), subtitle: funding < 0 ? 'Paid' : 'Received' },
      ];
    });

    const keyNumbers = computed(() => {
      const closed = closedTrades.value;
      const streaks = calculateStreaks(closed);
      const averages = calculateDailyAverages(dailyPnLMap.value);
      const gross = calculateGrossTotals(closed);
      const fall = calculateDrawdown(closed);
      const share = (pct) => (pct === null ? '' : ` (${formatDrawdownPct(pct)})`);
      const amount = (label, value, signed = false) => ({
        label,
        value: signed ? formatSignedCurrency(value) : formatCurrency(value),
        className: pnlClass(value),
      });
      return [
        {
          title: 'Days',
          rows: [
            { label: 'Trading days', value: days.value.tradingDays },
            { label: 'Winning days', value: days.value.winningDays },
            { label: 'Losing days', value: days.value.lossDays },
            amount('Best day', days.value.maxProfitDay, true),
            amount('Worst day', days.value.maxLossDay, true),
          ],
        },
        {
          title: 'Consistency',
          rows: [
            { label: 'Longest win streak', value: streaks.longestWinStreak },
            { label: 'Longest loss streak', value: streaks.longestLossStreak },
            amount('Average winning day', averages.avgProfitDay, true),
            amount('Average losing day', averages.avgLossDay, true),
            { label: 'Sharpe ratio', value: calculateSharpeRatio(closed).toFixed(2) },
          ],
        },
        {
          title: 'Money',
          rows: [
            amount('Gross profit', gross.totalProfit),
            amount('Gross loss', gross.totalLoss),
            // the balance is shared, so it has no per-strategy value
            ...(journal.strategy ? [] : [{ label: 'Account equity', value: formatCurrency(calculateEndingAccountEquity(closed)) }]),
            amount('Max drawdown', -fall.maxDrawdown),
            { label: 'Worst drawdown in %', value: formatDrawdownPct(fall.maxDrawdownPct) },
            {
              ...amount('Current drawdown', -fall.currentDrawdown),
              value: formatCurrency(-fall.currentDrawdown) + share(fall.currentDrawdownPct),
            },
          ],
        },
      ];
    });

    return {
      selectedYear,
      years,
      closedTrades,
      openTrades,
      recentlyClosed,
      period,
      month,
      months,
      chartTrades,
      chartPnL,
      totalPnL,
      monthlyBreakdown,
      thisMonth,
      headline,
      keyNumbers,
      formatCurrency,
      formatSignedCurrency,
      pnlClass,
    };
  },
};
</script>

<style scoped>
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--spacing-xl) var(--spacing-2xl);
}

.hero-label {
  font-size: var(--font-size-md);
  color: var(--color-text-muted);
}

.hero-value {
  margin: 6px 0;
  font-size: clamp(2.5rem, 5vw, 3.75rem);
  font-weight: 600;
  font-stretch: 120%;
  line-height: 1.05;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.month {
  width: auto;
}

.months {
  flex: 999 1 min(620px, 100%);
}

.symbols {
  flex: 1 1 min(360px, 100%);
}

.key-numbers {
  flex: 2 1 min(560px, 100%);
}

.key-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: var(--spacing-xl) var(--spacing-2xl);
}

@media (max-width: 640px) {
  .stat-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
  }
}
</style>
