<template>
  <div class="monthly-returns-heatmap">
    <div v-if="rows.length" class="heatmap-scroll">
      <div class="heatmap-grid" :style="{ '--row-count': rows.length }">
        <div class="corner-cell"></div>
        <div v-for="month in months" :key="month" class="month-label">
          {{ month }}
        </div>

        <template v-for="row in rows" :key="row.year">
          <div class="year-label">{{ row.year }}</div>
          <div
            v-for="cell in row.months"
            :key="`${row.year}-${cell.monthIndex}`"
            class="return-cell"
            :class="{ empty: !cell.hasData }"
            :style="{ backgroundColor: getCellColor(cell) }"
            :title="getCellTitle(row.year, cell)"
          >
            <span v-if="cell.hasData">{{ formatReturn(cell.returnPct) }}</span>
          </div>
        </template>
      </div>

      <div class="heatmap-legend">
        <span class="legend-title">Return %</span>
        <div class="legend-scale"></div>
        <div class="legend-values">
          <span>{{ formatReturn(maxAbsReturn, false) }}</span>
          <span>0</span>
          <span>{{ formatReturn(-maxAbsReturn, false) }}</span>
        </div>
      </div>
    </div>

    <div v-else class="empty-heatmap-state">
      No monthly return data available
    </div>
  </div>
</template>

<script>
import { computed } from 'vue';
import { getTradeDate, getTradePnL, istDate, istParts } from '../utils/calculations';
import { formatCurrency } from '../utils/formatters';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const getTimestamp = (timestamp) => timestamp?.toDate?.() || (timestamp ? new Date(timestamp) : null);

export default {
  name: 'MonthlyReturnsHeatmap',
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const rows = computed(() => {
      const yearMap = new Map();

      props.trades
        .filter((trade) => trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED')
        .forEach((trade) => {
          const date = getTradeDate(trade);
          if (!date || isNaN(date)) return;

          const { year, month: monthIndex } = istParts(date);

          if (!yearMap.has(year)) {
            yearMap.set(year, MONTHS.map((_, index) => ({
              monthIndex: index,
              tradeCount: 0,
              pnl: 0,
              grossMargin: 0,
              peakMargin: 0,
              marginEvents: [],
              returnValues: [],
            })));
          }

          const month = yearMap.get(year)[monthIndex];
          const pnl = getTradePnL(trade);
          const margin = Number(trade.margin_used);
          const pnlPercentage = Number(trade.pnl_percentage);

          month.tradeCount += 1;
          month.pnl += pnl;
          if (Number.isFinite(margin) && margin > 0) month.grossMargin += margin;
          if (Number.isFinite(pnlPercentage)) month.returnValues.push(pnlPercentage);

          if (Number.isFinite(margin) && margin > 0) {
            const entryDate = getTimestamp(trade.entry_timestamp) || date;
            const exitDate = getTimestamp(trade.exit_timestamp) || date;
            const start = entryDate && !isNaN(entryDate) ? entryDate : date;
            const end = exitDate && !isNaN(exitDate) && exitDate >= start ? exitDate : start;
            const first = istParts(start);
            const last = istParts(end);
            let cursor = istDate(first.year, first.month);
            const lastMonth = istDate(last.year, last.month);

            while (cursor <= lastMonth) {
              const { year: activeYear, month: activeMonthIndex } = istParts(cursor);

              if (!yearMap.has(activeYear)) {
                yearMap.set(activeYear, MONTHS.map((_, index) => ({
                  monthIndex: index,
                  tradeCount: 0,
                  pnl: 0,
                  grossMargin: 0,
                  peakMargin: 0,
                  marginEvents: [],
                  returnValues: [],
                })));
              }

              const activeMonth = yearMap.get(activeYear)[activeMonthIndex];
              const monthStart = istDate(activeYear, activeMonthIndex);
              const nextMonthStart = istDate(activeYear, activeMonthIndex + 1);
              const activeStart = start > monthStart ? start : monthStart;
              const activeEnd = end < nextMonthStart ? end : nextMonthStart;

              activeMonth.marginEvents.push({ time: activeStart.getTime(), delta: margin });
              activeMonth.marginEvents.push({ time: activeEnd.getTime(), delta: -margin });
              cursor = nextMonthStart;
            }
          }
        });

      return Array.from(yearMap.entries())
        .sort(([yearA], [yearB]) => yearB - yearA)
        .map(([year, months]) => ({
          year,
          months: months.map((month) => {
            const peakMargin = month.marginEvents
              .sort((a, b) => a.time - b.time || b.delta - a.delta)
              .reduce((state, event) => {
                state.current += event.delta;
                state.peak = Math.max(state.peak, state.current);
                return state;
              }, { current: 0, peak: 0 }).peak;
            const averageReturn = month.returnValues.length
              ? month.returnValues.reduce((sum, value) => sum + value, 0) / month.returnValues.length
              : 0;
            const returnPct = peakMargin > 0 ? (month.pnl / peakMargin) * 100 : averageReturn;

            return {
              ...month,
              peakMargin,
              returnPct,
              hasData: month.tradeCount > 0,
            };
          }),
        }));
    });

    const maxAbsReturn = computed(() => {
      const values = rows.value
        .flatMap((row) => row.months)
        .filter((cell) => cell.hasData)
        .map((cell) => Math.abs(cell.returnPct));

      return Math.max(1, ...values);
    });

    const getCellColor = (cell) => {
      if (!cell.hasData) return 'var(--color-bg-tertiary)';

      const intensity = Math.min(Math.abs(cell.returnPct) / maxAbsReturn.value, 1);
      if (Math.abs(cell.returnPct) < 0.05) return '#2f4053';

      const alpha = 0.45 + intensity * 0.45;
      return cell.returnPct > 0
        ? `rgba(34, 197, 94, ${alpha})`
        : `rgba(239, 68, 68, ${alpha})`;
    };

    const formatReturn = (value, includePlus = true) => {
      const sign = value > 0 && includePlus ? '+' : '';
      return `${sign}${value.toFixed(1)}%`;
    };

    const getCellTitle = (year, cell) => {
      if (!cell.hasData) return `${MONTHS[cell.monthIndex]} ${year}: No closed trades`;

      return [
        `${MONTHS[cell.monthIndex]} ${year}`,
        `Return: ${formatReturn(cell.returnPct)}`,
        `PnL: ${formatCurrency(cell.pnl)}`,
        `Peak margin used: ${formatCurrency(cell.peakMargin)}`,
        `Gross deployed margin: ${formatCurrency(cell.grossMargin)}`,
        `Trades: ${cell.tradeCount}`,
      ].join('\n');
    };

    return {
      months: MONTHS,
      rows,
      maxAbsReturn,
      getCellColor,
      formatReturn,
      getCellTitle,
    };
  },
};
</script>

<style scoped>
.monthly-returns-heatmap {
  width: 100%;
}

.heatmap-scroll {
  display: flex;
  align-items: center;
  gap: var(--spacing-xl);
  overflow-x: auto;
  padding-bottom: var(--spacing-xs);
}

.heatmap-grid {
  display: grid;
  grid-template-columns: 64px repeat(12, minmax(76px, 1fr));
  grid-template-rows: 28px repeat(var(--row-count), 72px);
  min-width: 1040px;
  flex: 1;
}

.corner-cell,
.month-label,
.year-label {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.month-label {
  display: flex;
  align-items: end;
  justify-content: center;
  padding-bottom: 2px;
}

.year-label {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: var(--spacing-sm);
  font-weight: 500;
}

.return-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--color-text-primary) 8%, transparent);
  color: #ffffff;
  font-size: var(--font-size-sm);
  font-weight: 700;
  transition: filter var(--transition-fast);
}

.return-cell:hover {
  filter: brightness(1.12);
}

.return-cell.empty {
  color: transparent;
  background:
    linear-gradient(135deg, color-mix(in srgb, var(--color-text-primary) 3%, transparent), color-mix(in srgb, var(--color-text-primary) 1%, transparent)),
    var(--color-bg-tertiary);
}

.heatmap-legend {
  display: grid;
  grid-template-columns: auto auto;
  grid-template-rows: auto 134px;
  align-items: center;
  column-gap: var(--spacing-sm);
  flex: 0 0 auto;
}

.legend-title {
  grid-column: 1 / 3;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 600;
  margin-bottom: var(--spacing-xs);
}

.legend-scale {
  width: 14px;
  height: 134px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--color-profit) 90%, transparent) 0%,
    var(--color-border-strong) 50%,
    color-mix(in srgb, var(--color-loss) 90%, transparent) 100%
  );
}

.legend-values {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 134px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.empty-heatmap-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

@media (max-width: 768px) {
  .heatmap-scroll {
    align-items: flex-start;
    gap: var(--spacing-lg);
  }

  .heatmap-grid {
    grid-template-columns: 52px repeat(12, 68px);
    grid-template-rows: 28px repeat(var(--row-count), 60px);
    min-width: 868px;
  }

  .return-cell,
  .month-label,
  .year-label {
    font-size: var(--font-size-xs);
  }
}
</style>
