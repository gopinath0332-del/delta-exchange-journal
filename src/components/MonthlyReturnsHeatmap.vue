<template>
  <p v-if="!rows.length" class="empty-state">No closed trades yet</p>
  <div v-else class="table-scroll">
    <table class="returns">
      <thead>
        <tr>
          <th scope="col">Year</th>
          <th v-for="month in months" :key="month" scope="col">{{ month }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.year">
          <th scope="row">{{ row.year }}</th>
          <td v-for="cell in row.months" :key="cell.monthIndex" :style="{ background: getCellColor(cell) }" :title="getCellTitle(row.year, cell)">
            <template v-if="cell.hasData">{{ formatReturn(cell.returnPct) }}</template>
            <span v-else class="small" aria-label="No closed trades">–</span>
          </td>
        </tr>
      </tbody>
    </table>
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

    const maxAbsReturn = computed(() =>
      Math.max(1, ...rows.value.flatMap((row) => row.months).filter((c) => c.hasData).map((c) => Math.abs(c.returnPct)))
    );

    // Stronger colour for a bigger move, kept light enough for the text on top
    const getCellColor = (cell) => {
      if (!cell.hasData) return 'var(--color-bg-primary)';
      const strength = 14 + (Math.abs(cell.returnPct) / maxAbsReturn.value) * 34;
      const color = cell.returnPct < 0 ? 'var(--color-loss)' : 'var(--color-profit)';
      return `color-mix(in srgb, ${color} ${strength.toFixed(0)}%, var(--color-bg-secondary))`;
    };

    const formatReturn = (value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;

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
      getCellColor,
      formatReturn,
      getCellTitle,
    };
  },
};
</script>

<style scoped>
.returns {
  width: 100%;
  min-width: 820px;
  border-collapse: separate;
  border-spacing: 6px;
  font-size: var(--font-size-md);
}

.returns th {
  font-size: var(--font-size-xs);
  font-weight: 500;
  color: var(--color-text-muted);
}

.returns td {
  width: 8%;
  height: 48px;
  border-radius: 6px;
  font-weight: 600;
  text-align: center;
}
</style>
