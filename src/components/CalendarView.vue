<template>
  <div class="calendar-page">
    <div class="calendar-toolbar">
      <div class="toolbar-left">
        <div class="account-select-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="6" width="18" height="13" rx="2"></rect>
            <path d="M8 6V4m8 2V4M3 11h18"></path>
          </svg>
          <select v-model="selectedAccount" class="account-select" aria-label="Account">
            <option value="ALL">All accounts</option>
            <option value="LIVE">Live account</option>
            <option value="PAPER">Paper account</option>
          </select>
          <svg class="select-chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m8 10 4 4 4-4"></path>
          </svg>
        </div>
      </div>

      <div class="toolbar-right">
        <div class="range-tabs" aria-label="Date range">
          <button
            v-for="range in ranges"
            :key="range"
            :class="{ active: selectedRange === range }"
            @click="selectedRange = range"
          >
            {{ range }}
          </button>
        </div>

        <div class="filter-wrap">
          <button class="filter-button" :class="{ active: filterOpen || activeFilterCount }" @click="filterOpen = !filterOpen">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h4m4 0h8M14 5v4M8 15v4"></path>
            </svg>
            Filters
          </button>

          <div v-if="filterOpen" class="filter-popover">
            <label>
              Trade status
              <select v-model="statusFilter">
                <option value="ALL">All statuses</option>
                <option value="CLOSED">Closed</option>
                <option value="OPEN">Open</option>
              </select>
            </label>
            <label>
              Day outcome
              <select v-model="outcomeFilter">
                <option value="ALL">All days</option>
                <option value="WIN">Profitable days</option>
                <option value="LOSS">Losing days</option>
              </select>
            </label>
            <button class="clear-filter" @click="clearFilters">Clear filters</button>
          </div>
        </div>

        <div class="month-nav">
          <button @click="prevMonth" aria-label="Previous month">&lt;</button>
          <span>{{ currentMonthName }} {{ currentYear }}</span>
          <button @click="nextMonth" aria-label="Next month">&gt;</button>
        </div>
      </div>
    </div>

    <section class="month-calendar" aria-label="Trading calendar">
      <div class="calendar-head">
        <div v-for="day in weekDays" :key="day">{{ day }}</div>
        <div>Week</div>
      </div>

      <div class="calendar-rows">
        <div v-for="(week, weekIndex) in calendarWeeks" :key="weekIndex" class="calendar-row">
          <button
            v-for="day in week"
            :key="day.date.toISODate()"
            :class="[
              'calendar-day',
              {
                'other-month': !day.isCurrentMonth,
                'is-today': day.isToday,
                'profit-day': day.tradeCount > 0 && day.pnl > 0,
                'loss-day': day.tradeCount > 0 && day.pnl < 0,
                'selected-day': selectedDay?.date.toISODate() === day.date.toISODate()
              }
            ]"
            @click="selectDay(day)"
          >
            <span class="day-number">{{ day.date.day }}</span>
            <div v-if="day.tradeCount > 0" class="day-result">
              <strong :class="day.pnl >= 0 ? 'profit' : 'loss'">{{ formatSignedCurrency(day.pnl) }}</strong>
              <span>{{ day.tradeCount }} trade{{ day.tradeCount === 1 ? '' : 's' }}</span>
            </div>
          </button>

          <div class="week-result">
            <strong :class="getWeekPnL(week) >= 0 ? 'profit' : 'loss'">
              {{ formatSignedCurrency(getWeekPnL(week)) }}
            </strong>
            <span>{{ getWeekTradeCount(week) }} trade{{ getWeekTradeCount(week) === 1 ? '' : 's' }}</span>
          </div>
        </div>
      </div>

      <div class="calendar-footer">
        <span>{{ monthTradingDays }} trading days · {{ monthWinningDays }} green</span>
        <span>Month: <strong :class="monthlyPnL >= 0 ? 'profit' : 'loss'">{{ formatSignedCurrency(monthlyPnL) }}</strong></span>
      </div>
    </section>

    <section class="insights-section">
      <div class="insights-heading">
        <div>
          <h2>Performance insights</h2>
          <p>Visible month × active filters · Closed trades, after fees · UTC</p>
        </div>
        <button class="matching-link" @click="scrollToMatchingTrades">
          View matching trades
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7m-8 0h8v8"></path></svg>
        </button>
      </div>

      <div class="insights-grid primary-insights">
        <article class="insight-card">
          <div class="card-label">NET P&amp;L <span class="info" title="Net realized PnL after fees">ⓘ</span></div>
          <strong :class="insights.netPnL >= 0 ? 'profit' : 'loss'">{{ formatSignedCurrency(insights.netPnL) }}</strong>
          <p>{{ insights.tradingDays }} trading days · USD</p>
        </article>
        <article class="insight-card">
          <div class="card-label">AVERAGE DAILY P&amp;L <span class="info" title="Net PnL divided by trading days">ⓘ</span></div>
          <strong :class="insights.averageDaily >= 0 ? 'profit' : 'loss'">{{ formatSignedCurrency(insights.averageDaily) }}</strong>
          <p>Per day with closed trades</p>
        </article>
        <article class="insight-card">
          <div class="card-label">TRADE WIN RATE <span class="info" title="Winning closed trades divided by all closed trades">ⓘ</span></div>
          <strong>{{ insights.winRate.toFixed(1) }}%</strong>
          <p>{{ insights.wins }} wins · {{ insights.losses }} losses · {{ insights.breakeven }} break-even</p>
        </article>
        <article class="insight-card">
          <div class="card-label">TOTAL CLOSED TRADES <span class="info" title="Trades with a closed or partially closed status">ⓘ</span></div>
          <strong>{{ insights.closedTrades }}</strong>
          <p>Round-trip trades, not executions</p>
        </article>
      </div>

      <div class="insights-grid secondary-insights">
        <article class="insight-card best-worst">
          <div class="card-label">BEST &amp; WORST DAY</div>
          <div class="metric-row"><span>Best day</span><strong class="profit">{{ formatSignedCurrency(insights.bestDay.pnl) }} <small>{{ insights.bestDay.date }}</small></strong></div>
          <div class="metric-row"><span>Worst day</span><strong class="loss">{{ formatSignedCurrency(insights.worstDay.pnl) }} <small>{{ insights.worstDay.date }}</small></strong></div>
          <p>Highest and lowest daily net P&amp;L</p>
        </article>
        <article class="insight-card">
          <div class="card-label">AVERAGE GREEN &amp; RED DAY <span class="info" title="Average PnL for profitable and losing days">ⓘ</span></div>
          <div class="metric-row"><span>{{ monthWinningDays }} profitable days</span><strong class="profit">{{ formatSignedCurrency(insights.averageGreen) }}</strong></div>
          <div class="metric-row"><span>{{ monthLosingDays }} losing days</span><strong class="loss">{{ formatSignedCurrency(insights.averageRed) }}</strong></div>
          <p>Each average uses only its own group.</p>
        </article>
        <article class="insight-card">
          <div class="card-label">DAY CONSISTENCY <span class="info" title="Share of trading days that were profitable">ⓘ</span></div>
          <strong>{{ insights.consistency.toFixed(1) }}%</strong>
          <p>{{ monthWinningDays }} positive · {{ monthLosingDays }} negative · {{ insights.consistencyFlat }} flat days</p>
        </article>
      </div>
    </section>

    <section v-if="selectedDay" id="matching-trades" class="day-details">
      <div class="details-header">
        <div>
          <h3>Trades for {{ formatFullDate(selectedDay.date) }}</h3>
          <p>{{ selectedDay.tradeCount }} trade{{ selectedDay.tradeCount === 1 ? '' : 's' }} · {{ formatSignedCurrency(selectedDay.pnl) }}</p>
        </div>
        <button @click="selectedDay = null" aria-label="Close day details">Close</button>
      </div>
      <TradeList :trades="selectedDay.trades" :limit="0" />
    </section>
  </div>
</template>

<script>
import { computed, ref } from 'vue';
import { DateTime } from 'luxon';
import { getTradePnL } from '../utils/calculations';
import TradeList from './TradeList.vue';

export default {
  name: 'CalendarView',
  components: { TradeList },
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const currentDate = ref(DateTime.now());
    const selectedDay = ref(null);
    const selectedAccount = ref('ALL');
    const selectedRange = ref('All');
    const statusFilter = ref('ALL');
    const outcomeFilter = ref('ALL');
    const filterOpen = ref(false);
    const ranges = ['7D', '30D', '90D', 'YTD', 'All'];
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const currentMonthName = computed(() => currentDate.value.monthLong);
    const currentYear = computed(() => currentDate.value.year);

    const prevMonth = () => {
      currentDate.value = currentDate.value.minus({ months: 1 });
      selectedDay.value = null;
    };
    const nextMonth = () => {
      currentDate.value = currentDate.value.plus({ months: 1 });
      selectedDay.value = null;
    };

    const toJSDate = (trade) => {
      const rawExit = trade.exit_timestamp?.toDate?.() || trade.exit_timestamp;
      const rawEntry = trade.entry_timestamp?.toDate?.() || trade.entry_timestamp;
      const value = rawExit || rawEntry;
      if (!value) return null;
      const date = value instanceof Date ? value : new Date(value);
      return isNaN(date) ? null : date;
    };

    const accountFilteredTrades = computed(() => {
      if (selectedAccount.value === 'ALL') return props.trades;
      return props.trades.filter(trade => (trade.mode || 'LIVE').toUpperCase() === selectedAccount.value);
    });

    const rangeFilteredTrades = computed(() => {
      if (selectedRange.value === 'All') return accountFilteredTrades.value;
      const today = DateTime.now().startOf('day');
      let start = null;
      if (selectedRange.value === 'YTD') start = today.startOf('year');
      if (selectedRange.value === '7D') start = today.minus({ days: 6 });
      if (selectedRange.value === '30D') start = today.minus({ days: 29 });
      if (selectedRange.value === '90D') start = today.minus({ days: 89 });
      return accountFilteredTrades.value.filter(trade => {
        const date = toJSDate(trade);
        return date && (!start || DateTime.fromJSDate(date) >= start);
      });
    });

    const statusFilteredTrades = computed(() => {
      if (statusFilter.value === 'ALL') return rangeFilteredTrades.value;
      if (statusFilter.value === 'OPEN') return rangeFilteredTrades.value.filter(trade => trade.status === 'OPEN');
      return rangeFilteredTrades.value.filter(trade => trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED');
    });

    const calendarDays = computed(() => {
      const month = currentDate.value.startOf('month');
      const endOfMonth = month.endOf('month');
      const start = month.minus({ days: month.weekday % 7 });
      const end = endOfMonth.plus({ days: 6 - (endOfMonth.weekday % 7) });
      const days = [];
      let cursor = start;
      while (cursor <= end) {
        const dateKey = cursor.toISODate();
        let trades = statusFilteredTrades.value.filter(trade => {
          const date = toJSDate(trade);
          return date && DateTime.fromJSDate(date).toISODate() === dateKey;
        });
        if (outcomeFilter.value === 'WIN') trades = trades.filter(trade => getTradePnL(trade) > 0);
        if (outcomeFilter.value === 'LOSS') trades = trades.filter(trade => getTradePnL(trade) < 0);

        const pnl = trades.reduce((sum, trade) => sum + getTradePnL(trade), 0);
        days.push({
          date: cursor,
          isCurrentMonth: cursor.month === month.month,
          isToday: cursor.hasSame(DateTime.now(), 'day'),
          trades,
          tradeCount: trades.length,
          pnl,
        });
        cursor = cursor.plus({ days: 1 });
      }
      return days;
    });

    const calendarWeeks = computed(() => {
      const weeks = [];
      for (let index = 0; index < calendarDays.value.length; index += 7) {
        weeks.push(calendarDays.value.slice(index, index + 7));
      }
      return weeks;
    });

    const getWeekPnL = (week) => week.reduce((sum, day) => sum + day.pnl, 0);
    const getWeekTradeCount = (week) => week.reduce((sum, day) => sum + day.tradeCount, 0);

    const monthDays = computed(() => calendarDays.value.filter(day => day.isCurrentMonth));
    const monthlyPnL = computed(() => monthDays.value.reduce((sum, day) => sum + day.pnl, 0));
    const monthTradingDays = computed(() => monthDays.value.filter(day => day.tradeCount > 0).length);
    const monthWinningDays = computed(() => monthDays.value.filter(day => day.tradeCount > 0 && day.pnl > 0).length);
    const monthLosingDays = computed(() => monthDays.value.filter(day => day.tradeCount > 0 && day.pnl < 0).length);

    const visibleMonthDays = computed(() => monthDays.value.filter(day => day.tradeCount > 0));
    const closedTrades = computed(() => {
      const monthStart = currentDate.value.startOf('month');
      const monthEnd = monthStart.endOf('month');
      return statusFilteredTrades.value.filter(trade => {
        const date = toJSDate(trade);
        if (!date) return false;
        const tradeDate = DateTime.fromJSDate(date);
        const statusMatches = trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED';
        const outcomeMatches = outcomeFilter.value === 'ALL' ||
          (outcomeFilter.value === 'WIN' && getTradePnL(trade) > 0) ||
          (outcomeFilter.value === 'LOSS' && getTradePnL(trade) < 0);
        return tradeDate >= monthStart && tradeDate <= monthEnd && statusMatches && outcomeMatches;
      });
    });

    const insights = computed(() => {
      const winning = closedTrades.value.filter(trade => getTradePnL(trade) > 0);
      const losing = closedTrades.value.filter(trade => getTradePnL(trade) < 0);
      const breakeven = closedTrades.value.length - winning.length - losing.length;
      const netPnL = visibleMonthDays.value.reduce((sum, day) => sum + day.pnl, 0);
      const tradingDays = visibleMonthDays.value.length;
      const sortedDays = [...visibleMonthDays.value].sort((a, b) => b.pnl - a.pnl);
      const greenDays = visibleMonthDays.value.filter(day => day.pnl > 0);
      const redDays = visibleMonthDays.value.filter(day => day.pnl < 0);
      const flatDays = visibleMonthDays.value.filter(day => day.pnl === 0).length;

      const formatDay = (day) => day ? day.date.toFormat('LLL d') : '—';
      return {
        netPnL,
        averageDaily: tradingDays ? netPnL / tradingDays : 0,
        winRate: closedTrades.value.length ? (winning.length / closedTrades.value.length) * 100 : 0,
        closedTrades: closedTrades.value.length,
        wins: winning.length,
        losses: losing.length,
        breakeven,
        tradingDays,
        bestDay: { pnl: sortedDays[0]?.pnl || 0, date: formatDay(sortedDays[0]) },
        worstDay: { pnl: sortedDays.at(-1)?.pnl || 0, date: formatDay(sortedDays.at(-1)) },
        averageGreen: greenDays.length ? greenDays.reduce((sum, day) => sum + day.pnl, 0) / greenDays.length : 0,
        averageRed: redDays.length ? redDays.reduce((sum, day) => sum + day.pnl, 0) / redDays.length : 0,
        consistency: tradingDays ? (greenDays.length / tradingDays) * 100 : 0,
        consistencyFlat: flatDays,
      };
    });

    const activeFilterCount = computed(() => (statusFilter.value !== 'ALL' ? 1 : 0) + (outcomeFilter.value !== 'ALL' ? 1 : 0));
    const clearFilters = () => {
      statusFilter.value = 'ALL';
      outcomeFilter.value = 'ALL';
    };

    const selectDay = (day) => {
      if (!day.tradeCount) return;
      selectedDay.value = day;
      setTimeout(() => document.getElementById('matching-trades')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0);
    };

    const scrollToMatchingTrades = () => {
      if (selectedDay.value) {
        document.getElementById('matching-trades')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (calendarDays.value.find(day => day.tradeCount > 0)) {
        const day = calendarDays.value.find(day => day.tradeCount > 0);
        selectDay(day);
      }
    };

    const formatSignedCurrency = (value) => {
      const sign = value >= 0 ? '+' : '-';
      return `${sign}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatFullDate = (dt) => dt.toLocaleString(DateTime.DATE_HUGE);

    return {
      currentMonthName,
      currentYear,
      weekDays,
      ranges,
      selectedAccount,
      selectedRange,
      statusFilter,
      outcomeFilter,
      filterOpen,
      activeFilterCount,
      calendarWeeks,
      calendarDays,
      selectedDay,
      monthlyPnL,
      monthTradingDays,
      monthWinningDays,
      monthLosingDays,
      insights,
      prevMonth,
      nextMonth,
      clearFilters,
      selectDay,
      scrollToMatchingTrades,
      getWeekPnL,
      getWeekTradeCount,
      formatSignedCurrency,
      formatFullDate,
    };
  },
};
</script>

<style scoped>
.calendar-page {
  width: 100%;
}

.calendar-page button,
.calendar-page select {
  font-family: var(--font-family);
}

.calendar-toolbar {
  min-height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  position: relative;
  z-index: 20;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.account-select-wrap {
  position: relative;
  display: flex;
  align-items: center;
  height: 38px;
  background: var(--color-bg-secondary);
  border: 1px solid var(--glass-border);
  border-radius: 7px;
  color: var(--color-text-secondary);
}

.account-select-wrap > svg:first-child {
  position: absolute;
  left: 10px;
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
}

.account-select {
  height: 100%;
  min-width: 145px;
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--color-text-primary);
  padding: 0 34px 0 33px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.select-chevron {
  position: absolute;
  right: 10px;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  pointer-events: none;
}

.range-tabs {
  height: 38px;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: var(--color-bg-secondary);
  border: 1px solid var(--glass-border);
  border-radius: 7px;
}

.range-tabs button {
  height: 30px;
  min-width: 39px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.range-tabs button.active {
  background: var(--color-bg-tertiary);
  color: var(--color-text-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.filter-wrap {
  position: relative;
}

.filter-button {
  height: 38px;
  display: flex;
  align-items: center;
  gap: 7px;
  border: 1px solid var(--glass-border);
  border-radius: 7px;
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  padding: 0 11px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.filter-button.active {
  border-color: var(--color-primary);
}

.filter-button svg,
.matching-link svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}

.filter-popover {
  position: absolute;
  top: 44px;
  right: 0;
  width: 230px;
  padding: 14px;
  border: 1px solid var(--glass-border);
  border-radius: 8px;
  background: var(--color-bg-secondary);
  box-shadow: var(--shadow-xl);
}

.filter-popover label {
  display: block;
  color: var(--color-text-tertiary);
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 10px;
}

.filter-popover select {
  width: 100%;
  height: 36px;
  margin-top: 5px;
  border: 1px solid var(--glass-border);
  border-radius: 6px;
  background: var(--color-bg-tertiary);
  color: var(--color-text-primary);
  padding: 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.clear-filter {
  width: 100%;
  height: 32px;
  border: 1px solid var(--glass-border);
  border-radius: 6px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.month-nav {
  height: 38px;
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--color-bg-secondary);
  border: 1px solid var(--glass-border);
  border-radius: 7px;
  padding: 3px;
}

.month-nav button {
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-weight: 700;
}

.month-nav button:hover {
  background: var(--color-bg-tertiary);
  color: var(--color-text-primary);
}

.month-nav span {
  min-width: 112px;
  text-align: center;
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 700;
}

.month-calendar {
  overflow: hidden;
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  background: var(--color-bg-secondary);
  box-shadow: var(--shadow-sm);
}

.calendar-head,
.calendar-row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr)) 72px;
}

.calendar-head {
  height: 44px;
  align-items: center;
  border-bottom: 1px solid var(--glass-border);
  color: var(--color-text-tertiary);
  font-size: 12px;
  font-weight: 700;
}

.calendar-head div {
  padding-left: 10px;
}

.calendar-head div:last-child {
  text-align: right;
  padding-right: 10px;
}

.calendar-row {
  min-height: 88px;
  border-bottom: 1px solid var(--glass-border);
}

.calendar-row:last-child {
  border-bottom: 0;
}

.calendar-day {
  position: relative;
  min-width: 0;
  border: 0;
  border-right: 1px solid var(--glass-border);
  border-radius: 0;
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  padding: 9px 10px;
  text-align: left;
  cursor: default;
  overflow: hidden;
}

.calendar-day.has-trades,
.calendar-day.profit-day,
.calendar-day.loss-day {
  cursor: pointer;
}

.calendar-day.other-month {
  color: var(--color-text-muted);
  opacity: 0.38;
}

.calendar-day.profit-day {
  background: rgba(34, 197, 94, 0.19);
}

.calendar-day.loss-day {
  background: rgba(239, 68, 68, 0.11);
}

.calendar-day.selected-day {
  box-shadow: inset 0 0 0 2px var(--color-primary);
}

.calendar-day:hover {
  filter: brightness(1.03);
}

.day-number {
  display: block;
  height: 18px;
  color: var(--color-text-tertiary);
  font-size: 13px;
  font-weight: 600;
}

.day-result {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-top: 7px;
  line-height: 1.15;
}

.day-result strong,
.week-result strong {
  font-size: 13px;
  font-weight: 800;
}

.day-result span,
.week-result span {
  margin-top: 4px;
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 600;
}

.week-result {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: flex-start;
  padding: 9px 10px;
  text-align: right;
  line-height: 1.15;
}

.calendar-footer {
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--glass-border);
  padding: 0 12px;
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 600;
}

.calendar-footer strong {
  font-size: 14px;
}

.insights-section {
  margin-top: 24px;
}

.insights-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
}

.insights-heading h2 {
  margin: 0 0 2px;
  color: var(--color-text-primary);
  font-size: 16px;
}

.insights-heading p {
  margin: 0;
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.matching-link {
  display: flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: var(--color-text-tertiary);
  font-size: 12px;
  cursor: pointer;
}

.insights-grid {
  display: grid;
  gap: 10px;
}

.primary-insights {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 10px;
}

.secondary-insights {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.insight-card {
  min-height: 112px;
  border: 1px solid var(--glass-border);
  border-radius: 9px;
  background: var(--color-bg-secondary);
  padding: 16px;
  box-shadow: var(--shadow-sm);
}

.secondary-insights .insight-card {
  min-height: 128px;
}

.card-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--color-text-tertiary);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.info {
  font-size: 12px;
  cursor: help;
}

.insight-card > strong {
  display: block;
  margin-top: 20px;
  color: var(--color-text-primary);
  font-size: 26px;
  line-height: 1;
}

.insight-card p {
  margin: 8px 0 0;
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.metric-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.metric-row strong {
  font-size: 13px;
}

.metric-row small {
  margin-left: 4px;
  color: var(--color-text-tertiary);
  font-size: 11px;
  font-weight: 600;
}

.day-details {
  margin-top: 18px;
  border: 1px solid var(--glass-border);
  border-radius: 9px;
  background: var(--color-bg-secondary);
  padding: 16px;
}

.details-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
}

.details-header h3 {
  margin: 0;
  font-size: 16px;
}

.details-header p {
  margin: 2px 0 0;
  font-size: 13px;
}

.details-header button {
  border: 1px solid var(--glass-border);
  border-radius: 6px;
  background: var(--color-bg-tertiary);
  color: var(--color-text-secondary);
  padding: 6px 10px;
  font-size: 13px;
  cursor: pointer;
}

@media (max-width: 980px) {
  .calendar-toolbar {
    align-items: flex-start;
  }

  .toolbar-right {
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .primary-insights {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .calendar-toolbar {
    display: block;
  }

  .toolbar-left {
    margin-bottom: 8px;
  }

  .toolbar-right {
    justify-content: flex-start;
  }

  .month-nav {
    margin-left: auto;
  }

  .calendar-head,
  .calendar-row {
    grid-template-columns: repeat(7, minmax(72px, 1fr)) 68px;
  }

  .month-calendar {
    overflow-x: auto;
  }

  .calendar-head,
  .calendar-rows,
  .calendar-footer {
    min-width: 572px;
  }

  .secondary-insights {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .range-tabs button {
    min-width: 34px;
  }

  .month-nav {
    margin-left: 0;
  }

  .primary-insights {
    grid-template-columns: 1fr;
  }

  .insights-heading {
    display: block;
  }

  .matching-link {
    margin-top: 8px;
  }
}
</style>
