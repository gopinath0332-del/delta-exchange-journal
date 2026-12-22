<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1>Calendar</h1>
        <p>Closed trades by day, IST</p>
      </div>

      <div class="page-actions">
        <div class="segmented" role="group" aria-label="Range">
          <button v-for="range in ranges" :key="range" type="button" :aria-pressed="selectedRange === range" @click="selectedRange = range">
            {{ range }}
          </button>
        </div>

        <div class="filter-wrap" @keydown.esc="filterOpen = false">
          <button type="button" class="btn" :aria-expanded="filterOpen" @click="filterOpen = !filterOpen">
            <AppIcon name="filter" class="icon-sm" />Filters<span v-if="activeFilterCount">({{ activeFilterCount }})</span>
          </button>
          <div v-if="filterOpen" class="filter-popover">
            <label class="field">
              Trade status
              <select v-model="statusFilter" class="select">
                <option value="ALL">All statuses</option>
                <option value="CLOSED">Closed</option>
                <option value="OPEN">Open</option>
              </select>
            </label>
            <label class="field">
              Trade result
              <select v-model="outcomeFilter" class="select">
                <option value="ALL">All trades</option>
                <option value="WIN">Winning trades</option>
                <option value="LOSS">Losing trades</option>
              </select>
            </label>
            <button type="button" class="btn" :disabled="!activeFilterCount" @click="clearFilters">Clear filters</button>
          </div>
        </div>

        <div class="month-nav">
          <button type="button" class="btn btn-icon" aria-label="Previous month" @click="prevMonth"><AppIcon name="prev" class="icon-sm" /></button>
          <strong aria-live="polite">{{ currentDate.toFormat('LLLL yyyy') }}</strong>
          <button type="button" class="btn btn-icon" aria-label="Next month" @click="nextMonth"><AppIcon name="next" class="icon-sm" /></button>
        </div>
      </div>
    </header>

    <section class="panel summary" aria-label="Month summary">
      <div>
        <p class="small">{{ currentDate.toFormat('LLLL') }}, after fees and funding</p>
        <p class="net" :class="pnlClass(summary.net)">{{ formatSignedCurrency(summary.net) }}</p>
      </div>
      <div class="stat-row">
        <StatsCard v-for="item in summary.stats" :key="item.label" compact v-bind="item" />
      </div>
    </section>

    <section class="grid" aria-label="Trading calendar">
      <span v-for="day in weekDays" :key="day" class="small weekday">{{ day }}</span>
      <span class="small weekday week">Week</span>

      <template v-for="(week, index) in calendarWeeks" :key="index">
        <button
          v-for="day in week"
          :key="day.date.toISODate()"
          type="button"
          class="day"
          :class="{
            outside: !day.isCurrentMonth,
            today: day.isToday,
            green: day.isCurrentMonth && day.pnl > 0,
            red: day.isCurrentMonth && day.pnl < 0,
          }"
          :disabled="!day.isCurrentMonth || !day.tradeCount"
          :aria-label="dayLabel(day)"
          :aria-pressed="selectedDay?.date.toISODate() === day.date.toISODate()"
          @click="selectDay(day)"
        >
          <span class="number">{{ day.date.day }}</span>
          <template v-if="day.isCurrentMonth && day.tradeCount">
            <template v-if="day.closedCount">
              <strong class="amount full" :class="pnlClass(day.pnl)">{{ formatSignedCurrency(day.pnl) }}</strong>
              <strong class="amount short" :class="pnlClass(day.pnl)">{{ formatCompactCurrency(day.pnl) }}</strong>
            </template>
            <span class="count">{{ day.closedCount ? plural(day.closedCount) : `${day.tradeCount} open` }}</span>
          </template>
        </button>
        <div class="week total">
          <template v-if="weekTotal(week).count">
            <strong :class="pnlClass(weekTotal(week).pnl)">{{ formatSignedCurrency(weekTotal(week).pnl) }}</strong>
            <span class="small">{{ plural(weekTotal(week).count) }}</span>
          </template>
          <span v-else class="small">–</span>
        </div>
      </template>
    </section>

    <section v-if="selectedDay" id="day-trades" class="panel">
      <div class="panel-head">
        <h2>{{ selectedDay.date.toFormat('cccc, LLL d') }}</h2>
        <strong :class="pnlClass(selectedDay.pnl)">{{ formatSignedCurrency(selectedDay.pnl) }}</strong>
      </div>
      <TradeList :trades="selectedDay.trades" view="day" />
    </section>
    <p v-else class="empty-state">No trades in {{ currentDate.toFormat('LLLL yyyy') }}{{ activeFilterCount || selectedRange !== 'All' ? ' with these filters' : '' }}</p>
  </div>
</template>

<script>
import { computed, nextTick, ref } from 'vue';
import { DateTime } from 'luxon';
import { getTradePnL, getTradeDate, IST_ZONE } from '../utils/calculations';
import { formatCompactCurrency, formatSignedCurrency, pnlClass } from '../utils/formatters';
import AppIcon from './AppIcon.vue';
import StatsCard from './StatsCard.vue';
import TradeList from './TradeList.vue';

export default {
  name: 'CalendarView',
  components: { AppIcon, StatsCard, TradeList },
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const currentDate = ref(DateTime.now().setZone(IST_ZONE));
    const pickedDate = ref(null); // ISO date, so the day below stays in step with the data
    const selectedRange = ref('All');
    const statusFilter = ref('ALL');
    const outcomeFilter = ref('ALL');
    const filterOpen = ref(false);
    const ranges = ['7D', '30D', '90D', 'YTD', 'All'];
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const prevMonth = () => {
      currentDate.value = currentDate.value.minus({ months: 1 });
    };
    const nextMonth = () => {
      currentDate.value = currentDate.value.plus({ months: 1 });
    };

    const rangeFilteredTrades = computed(() => {
      if (selectedRange.value === 'All') return props.trades;
      const today = DateTime.now().setZone(IST_ZONE).startOf('day');
      let start = null;
      if (selectedRange.value === 'YTD') start = today.startOf('year');
      if (selectedRange.value === '7D') start = today.minus({ days: 6 });
      if (selectedRange.value === '30D') start = today.minus({ days: 29 });
      if (selectedRange.value === '90D') start = today.minus({ days: 89 });
      return props.trades.filter(trade => {
        const date = getTradeDate(trade);
        return date && (!start || DateTime.fromJSDate(date, { zone: IST_ZONE }) >= start);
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
          const date = getTradeDate(trade);
          return date && DateTime.fromJSDate(date, { zone: IST_ZONE }).toISODate() === dateKey;
        });
        if (outcomeFilter.value === 'WIN') trades = trades.filter(trade => getTradePnL(trade) > 0);
        if (outcomeFilter.value === 'LOSS') trades = trades.filter(trade => getTradePnL(trade) < 0);

        const pnl = trades.reduce((sum, trade) => sum + getTradePnL(trade), 0);
        days.push({
          date: cursor,
          isCurrentMonth: cursor.month === month.month,
          isToday: cursor.hasSame(DateTime.now().setZone(IST_ZONE), 'day'),
          trades,
          tradeCount: trades.length,
          closedCount: trades.filter(trade => trade.status !== 'OPEN').length,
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

    const monthDays = computed(() => calendarDays.value.filter(day => day.isCurrentMonth));
    // Days outside the month show no result, so they stay out of the week totals too
    const weekTotal = (week) => {
      const days = week.filter(day => day.isCurrentMonth && day.tradeCount > 0);
      return {
        count: days.reduce((sum, day) => sum + day.closedCount, 0),
        pnl: days.reduce((sum, day) => sum + day.pnl, 0),
      };
    };

    const selectedDay = computed(() => {
      const active = monthDays.value.filter(day => day.tradeCount > 0);
      return active.find(day => day.date.toISODate() === pickedDate.value) ?? active.at(-1) ?? null;
    });

    // Open trades have no result yet, so a day with nothing closed is not a trading day
    const visibleMonthDays = computed(() => monthDays.value.filter(day => day.closedCount > 0));
    const closedTrades = computed(() => {
      const monthStart = currentDate.value.startOf('month');
      const monthEnd = monthStart.endOf('month');
      return statusFilteredTrades.value.filter(trade => {
        const date = getTradeDate(trade);
        if (!date) return false;
        const tradeDate = DateTime.fromJSDate(date, { zone: IST_ZONE });
        const statusMatches = trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED';
        const outcomeMatches = outcomeFilter.value === 'ALL' ||
          (outcomeFilter.value === 'WIN' && getTradePnL(trade) > 0) ||
          (outcomeFilter.value === 'LOSS' && getTradePnL(trade) < 0);
        return tradeDate >= monthStart && tradeDate <= monthEnd && statusMatches && outcomeMatches;
      });
    });

    const summary = computed(() => {
      const days = visibleMonthDays.value;
      const closed = closedTrades.value;
      const net = days.reduce((sum, day) => sum + day.pnl, 0);
      const won = closed.filter(trade => getTradePnL(trade) > 0).length;
      const lost = closed.filter(trade => getTradePnL(trade) < 0).length;
      const even = closed.length - won - lost;
      const green = days.filter(day => day.pnl > 0);
      const red = days.filter(day => day.pnl < 0);
      const flat = days.length - green.length - red.length;
      const average = (list) => (list.length ? list.reduce((sum, day) => sum + day.pnl, 0) / list.length : 0);
      const share = (part, whole) => `${(whole ? (part / whole) * 100 : 0).toFixed(1)}%`;
      const sorted = [...days].sort((a, b) => b.pnl - a.pnl);
      const dayStat = (label, day) => ({
        label,
        value: day ? formatSignedCurrency(day.pnl) : '—',
        valueClass: pnlClass(day?.pnl),
        subtitle: day ? day.date.toFormat('LLL d') : '',
      });

      return {
        net,
        stats: [
          { label: 'Average day', value: formatSignedCurrency(average(days)), subtitle: `${days.length} trading day${days.length === 1 ? '' : 's'}` },
          { label: 'Win rate', value: share(won, closed.length), subtitle: `${closed.length} closed: ${won} won, ${lost} lost${even ? `, ${even} even` : ''}` },
          { label: 'Green days', value: share(green.length, days.length), subtitle: `${green.length} green, ${red.length} red${flat ? `, ${flat} flat` : ''}` },
          dayStat('Best day', sorted[0]),
          dayStat('Worst day', sorted.at(-1)),
          { label: 'Average green / red', value: formatSignedCurrency(average(green)), subtitle: formatSignedCurrency(average(red)) },
        ],
      };
    });

    const activeFilterCount = computed(() => (statusFilter.value !== 'ALL' ? 1 : 0) + (outcomeFilter.value !== 'ALL' ? 1 : 0));
    const clearFilters = () => {
      statusFilter.value = 'ALL';
      outcomeFilter.value = 'ALL';
    };

    const selectDay = (day) => {
      pickedDate.value = day.date.toISODate();
      nextTick(() => document.getElementById('day-trades')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    };

    const dayLabel = (day) =>
      `${day.date.toFormat('LLL d')}, ${day.closedCount ? `${formatSignedCurrency(day.pnl)}, ${plural(day.closedCount)}` : day.tradeCount ? `${day.tradeCount} open` : 'no trades'}`;
    const plural = (count) => `${count} trade${count === 1 ? '' : 's'}`;

    return {
      currentDate,
      weekDays,
      ranges,
      selectedRange,
      statusFilter,
      outcomeFilter,
      filterOpen,
      activeFilterCount,
      calendarWeeks,
      selectedDay,
      summary,
      prevMonth,
      nextMonth,
      clearFilters,
      selectDay,
      weekTotal,
      dayLabel,
      plural,
      formatSignedCurrency,
      formatCompactCurrency,
      pnlClass,
    };
  },
};
</script>

<style scoped>
.filter-wrap {
  position: relative;
}

.filter-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  width: 230px;
  padding: var(--spacing-lg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-panel);
  background: var(--color-bg-secondary);
  box-shadow: var(--shadow-float);
}

.month-nav {
  display: flex;
  align-items: center;
  gap: 6px;
}

.month-nav strong {
  min-width: 140px;
  font-weight: 600;
  text-align: center;
}

.summary {
  flex-flow: row wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--spacing-xl) var(--spacing-2xl);
}

.net {
  font-size: clamp(2rem, 4vw, 2.75rem);
  font-weight: 600;
  font-stretch: 120%;
  line-height: 1.15;
}

.grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr)) 100px;
  gap: 6px;
}

.week {
  text-align: right;
}

.day {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
  height: 96px;
  padding: 10px;
  overflow: hidden;
  border: 2px solid transparent;
  border-radius: var(--radius-control);
  background: var(--color-bg-secondary);
  text-align: left;
}

.day:disabled {
  opacity: 1;
}

.day.outside {
  background: transparent;
  color: var(--color-text-muted);
}

.day.green {
  background: var(--color-profit-bg);
}

.day.red {
  background: var(--color-loss-bg);
}

.day[aria-pressed='true'] {
  border-color: var(--color-accent);
}

.day:not(:disabled):hover {
  filter: brightness(1.12);
}

.number {
  font-size: var(--font-size-sm);
  font-weight: 600;
}

.today .number {
  text-decoration: underline;
  text-decoration-color: var(--color-accent);
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}

.amount {
  font-weight: 600;
  white-space: nowrap;
}

.short {
  display: none;
}

.count {
  font-size: var(--font-size-xs);
}

.total {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
}

.total strong {
  font-weight: 600;
}

/* Full amounts need about 95px of cell */
@media (max-width: 1100px) {
  .full,
  .count {
    display: none;
  }

  .short {
    display: inline;
  }
}

@media (max-width: 640px) {
  .page-actions,
  .month-nav,
  .page-actions .segmented {
    width: 100%;
  }

  .month-nav {
    justify-content: space-between;
  }

  .page-actions .segmented button {
    padding: 0 6px;
  }

  .filter-popover {
    right: auto;
    left: 0;
  }

  .stat-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
  }

  .grid {
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }

  .week {
    display: none;
  }

  .weekday {
    text-align: center;
  }

  .day {
    height: 62px;
    padding: 6px 4px;
  }

  .amount {
    font-size: 0.6875rem;
  }
}
</style>
