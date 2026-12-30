<template>
  <div>
    <div v-show="points.length" class="chart" :class="below">
      <canvas ref="canvas" role="img" :aria-label="label"></canvas>
    </div>
    <p v-if="!points.length" class="empty-state">No closed trades in this period</p>
  </div>
</template>

<script>
import { computed, ref } from 'vue';
import { alpha } from '../utils/chartTheme';
import { moneyAxis, timeAxis, tooltip, useChart } from '../utils/chartKit';
import {
  calculateCumulativePnL,
  calculateDailyPnLMap,
  calculateDrawdown,
  calculateWeeklyPnLMap,
  getTradePnL,
  istDate,
  istParts,
  weekStart,
} from '../utils/calculations';
import { formatAxisCurrency, formatCurrency, formatDate, formatDrawdownPct, formatSignedCurrency } from '../utils/formatters';

const DAY = 86400000;
const BELOW = {
  days: 'the result of each trading day',
  weeks: 'the result of each week',
  drawdown: 'the drawdown from the last high',
};

/** Running net PnL with a second strip under it on the same dates: each day's or week's result, or the drawdown. */
export default {
  name: 'PnLChart',
  props: {
    trades: { type: Array, required: true },
    below: { type: String, default: 'days', validator: (v) => v in BELOW },
    percent: { type: Boolean, default: false }, // drawdown strip in % instead of money
  },
  setup(props) {
    const canvas = ref(null);
    const points = computed(() => calculateCumulativePnL(props.trades));
    const label = computed(() =>
      `Running net PnL, with ${BELOW[props.below]} below it`
    );

    // one bar per entry of `totals`, keyed by the first day it covers
    const pnlBars = (t, totals, days) => ({
      type: 'bar',
      yAxisID: 'below',
      data: Object.entries(totals).map(([key, y]) => {
        const { year, month, date } = istParts(key);
        return { x: istDate(year, month, date).getTime() + (days * DAY) / 2, y };
      }),
      backgroundColor: (ctx) => (ctx.raw?.y < 0 ? t.loss : t.profit),
      maxBarThickness: 28,
      minBarLength: 2,
    });

    const drawdownLine = (t, series) => ({
      yAxisID: 'below',
      data: series.map((p) => ({ x: p.date.getTime(), y: props.percent ? p.drawdownPct : p.drawdown })),
      borderColor: t.loss,
      backgroundColor: alpha(t.loss, 0.13),
      fill: 'origin',
      borderWidth: 2,
      pointRadius: 0,
    });

    useChart(canvas, () => [props.trades, props.below, props.percent], (t) => {
      const list = points.value;
      if (!list.length) return null;

      const showWeeks = props.below === 'weeks';
      const showBars = props.below !== 'drawdown';
      const byDay = calculateDailyPnLMap(props.trades);
      const byWeek = calculateWeeklyPnLMap(props.trades);
      const weekKey = (date) => istParts(weekStart(date)).key;
      const { series } = calculateDrawdown(props.trades);
      const first = istParts(list[0].date);
      const last = istParts(list.at(-1).date);
      // whole weeks, so the first and last bars are not cut off
      const [start, end] = showWeeks
        ? [weekStart(list[0].date).getTime(), weekStart(list.at(-1).date).getTime() + 7 * DAY]
        : [istDate(first.year, first.month, first.date).getTime(), istDate(last.year, last.month, last.date + 1).getTime()];
      const totals = showWeeks ? byWeek : byDay;
      const barLow = Math.min(0, ...Object.values(totals));
      const barHigh = Math.max(0, ...Object.values(totals));
      // largest 1, 2 or 5 step under the biggest bar; Chart.js's own steps may label only $0 on a strip this short
      const peak = Math.max(barHigh, -barLow);
      const unit = 10 ** Math.floor(Math.log10(peak));
      const barStep = [5, 2, 1].find((n) => n * unit <= peak) * unit;
      const barTicks = [{ value: 0 }];
      for (let v = barStep; v <= barHigh && barStep; v += barStep) barTicks.push({ value: v });
      for (let v = -barStep; v >= barLow && barStep; v -= barStep) barTicks.unshift({ value: v });
      const barRoom = (barHigh - barLow) * 0.07;
      const low = Math.min(0, ...list.map((p) => p.cumulativePnL));
      const high = Math.max(0, ...list.map((p) => p.cumulativePnL));

      return {
        type: 'line',
        data: {
          datasets: [
            {
              yAxisID: 'y',
              data: list.map((p) => ({ x: p.date.getTime(), y: p.cumulativePnL })),
              borderWidth: 2,
              pointRadius: list.length > 40 ? 0 : 3,
              pointHoverRadius: 5,
              pointBackgroundColor: (ctx) => (ctx.raw?.y < 0 ? t.loss : t.profit),
              pointBorderWidth: 0,
              segment: { borderColor: (ctx) => (ctx.p1.parsed.y < 0 ? t.loss : t.profit) },
              fill: { target: 'origin', above: alpha(t.profit, 0.13), below: alpha(t.loss, 0.13) },
            },
            showBars ? pnlBars(t, totals, showWeeks ? 7 : 1) : drawdownLine(t, series),
          ],
        },
        options: {
          interaction: { mode: showBars ? 'firstDataset' : 'index', axis: 'x', intersect: false },
          plugins: {
            tooltip: tooltip(t, {
              filter: (item) => item.datasetIndex === 0,
              callbacks: {
                title: ([item]) => (item ? formatDate(list[item.dataIndex].date, 'LLL dd, yyyy') : ''),
                label: ({ dataIndex, parsed }) => {
                  const { date } = list[dataIndex];
                  const { drawdown, drawdownPct } = series[dataIndex];
                  return [
                    `Running total: ${formatCurrency(parsed.y)}`,
                    ...(showWeeks ? [`Whole week: ${formatSignedCurrency(byWeek[weekKey(date)])}`] : []),
                    showBars
                      ? `Whole day: ${formatSignedCurrency(byDay[istParts(date).key])}`
                      : `Drawdown: ${formatCurrency(drawdown)}${drawdownPct === null ? '' : ` (${formatDrawdownPct(-drawdownPct)})`}`,
                  ];
                },
                // in the footer because Chart.js gives all lines of one label the same colour
                footer: ([item]) => {
                  if (!item) return '';
                  const { trade } = list[item.dataIndex];
                  return `${trade.symbol}: ${formatSignedCurrency(getTradePnL(trade))}`;
                },
              },
              footerColor: ({ tooltipItems }) =>
                getTradePnL(list[tooltipItems?.[0]?.dataIndex ?? 0].trade) < 0 ? t.loss : t.profit,
            }),
          },
          scales: {
            // the range already covers whole bars, so skip the side padding bar charts add
            x: { ...timeAxis(t, start, end), offset: false },
            // first in the stack is drawn at the bottom
            below: moneyAxis(t, {
              stack: 'pnl',
              stackWeight: 1,
              min: showBars ? barLow - barRoom : undefined,
              max: showBars ? barHigh + barRoom : 0,
              afterBuildTicks: (axis) => { if (showBars) axis.ticks = barTicks; },
              grid: { color: (ctx) => (ctx.tick?.value === 0 ? t.muted : t.grid) },
              ticks: {
                color: t.muted,
                maxTicksLimit: 3,
                callback: (v) => (props.percent ? `${+v.toFixed(1)}%` : formatAxisCurrency(v)),
              },
            }),
            y: moneyAxis(t, {
              stack: 'pnl',
              stackWeight: showBars ? 2 : 2.4,
              // a little room under the lowest point, without spending a whole tick step on it
              min: low - (high - low) * 0.07,
              ticks: { color: t.muted, maxTicksLimit: 8, includeBounds: false, callback: (v) => formatAxisCurrency(v) },
            }),
          },
        },
      };
    });

    return { canvas, points, label };
  },
};
</script>

<style scoped>
.days,
.weeks {
  height: 460px;
}

.drawdown {
  height: 420px;
}

@media (max-width: 640px) {
  .drawdown {
    height: 260px;
  }

  .days,
  .weeks {
    height: 330px;
  }
}
</style>
