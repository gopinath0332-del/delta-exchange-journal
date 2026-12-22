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
  getTradePnL,
  istDate,
  istParts,
} from '../utils/calculations';
import { formatAxisCurrency, formatCurrency, formatDate, formatDrawdownPct, formatSignedCurrency } from '../utils/formatters';

const HALF_DAY = 43200000;

/** Running net PnL with a second strip under it on the same dates: each day's result, or the drawdown. */
export default {
  name: 'PnLChart',
  props: {
    trades: { type: Array, required: true },
    below: { type: String, default: 'days', validator: (v) => ['days', 'drawdown'].includes(v) },
    percent: { type: Boolean, default: false }, // drawdown strip in % instead of money
  },
  setup(props) {
    const canvas = ref(null);
    const points = computed(() => calculateCumulativePnL(props.trades));
    const label = computed(() =>
      `Running net PnL, with ${props.below === 'days' ? 'the result of each trading day' : 'the drawdown from the last high'} below it`
    );

    const dayBars = (t, byDay) => {
      const color = (ctx) => (ctx.raw?.y < 0 ? t.loss : t.profit);
      return {
        type: 'bar',
        yAxisID: 'below',
        // one entry per trade so indexes match the line; only the last trade of a day draws the bar
        data: points.value.map(({ date }, i) => {
          const { key, year, month, date: day } = istParts(date);
          const next = points.value[i + 1];
          const isLast = !next || istParts(next.date).key !== key;
          return { x: istDate(year, month, day).getTime() + HALF_DAY, y: isLast ? byDay[key] : null };
        }),
        backgroundColor: color,
        maxBarThickness: 16,
        minBarLength: 2,
      };
    };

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

      const showDays = props.below === 'days';
      const byDay = calculateDailyPnLMap(props.trades);
      const { series } = calculateDrawdown(props.trades);
      const first = istParts(list[0].date);
      const last = istParts(list.at(-1).date);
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
            showDays ? dayBars(t, byDay) : drawdownLine(t, series),
          ],
        },
        options: {
          interaction: { mode: 'index', axis: 'x', intersect: false },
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
                    showDays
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
            x: timeAxis(
              t,
              istDate(first.year, first.month, first.date).getTime(),
              istDate(last.year, last.month, last.date + 1).getTime(),
            ),
            // first in the stack is drawn at the bottom
            below: moneyAxis(t, {
              stack: 'pnl',
              stackWeight: 1,
              offset: showDays,
              max: showDays ? undefined : 0,
              grid: { color: (ctx) => (ctx.tick?.value === 0 ? t.muted : showDays ? 'transparent' : t.grid) },
              ticks: {
                color: t.muted,
                display: !showDays,
                maxTicksLimit: 3,
                callback: (v) => (props.percent ? `${+v.toFixed(1)}%` : formatAxisCurrency(v)),
              },
            }),
            y: moneyAxis(t, {
              stack: 'pnl',
              stackWeight: showDays ? 5 : 2.4,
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
.days {
  height: 380px;
}

.drawdown {
  height: 420px;
}

@media (max-width: 640px) {
  .days,
  .drawdown {
    height: 260px;
  }
}
</style>
