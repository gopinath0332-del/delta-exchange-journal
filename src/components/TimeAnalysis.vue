<template>
  <div class="panel-row">
    <section class="panel">
      <div class="panel-head">
        <h2>Day of the week</h2>
        <span class="small">Net PnL by closing day</span>
      </div>
      <div class="chart time"><canvas ref="dayCanvas" role="img" aria-label="Net PnL by day of the week"></canvas></div>
    </section>
    <section class="panel">
      <div class="panel-head">
        <h2>Time of day</h2>
        <span class="small">Net PnL by closing hour, IST</span>
      </div>
      <div class="chart time"><canvas ref="hourCanvas" role="img" aria-label="Net PnL by hour of the day"></canvas></div>
    </section>
  </div>
</template>

<script>
import { ref } from 'vue';
import { moneyAxis, tooltip, useChart } from '../utils/chartKit';
import { calculateTimeBasedPerformance } from '../utils/calculations';
import { formatCurrency, formatPercentage } from '../utils/formatters';

const barChart = (t, buckets, labelOf) => ({
  type: 'bar',
  data: {
    labels: buckets.map(labelOf),
    datasets: [{
      data: buckets.map((b) => b.pnl),
      backgroundColor: buckets.map((b) => (b.pnl < 0 ? t.loss : t.profit)),
      borderRadius: 2,
    }],
  },
  options: {
    plugins: {
      tooltip: tooltip(t, {
        callbacks: {
          label: ({ dataIndex }) => {
            const { pnl, total, winRate } = buckets[dataIndex];
            return [`PnL: ${formatCurrency(pnl)}`, `Trades: ${total}`, `Win rate: ${formatPercentage(winRate, 1)}`];
          },
        },
      }),
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: t.muted, maxRotation: 0 } },
      y: moneyAxis(t),
    },
  },
});

export default {
  name: 'TimeAnalysis',
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const dayCanvas = ref(null);
    const hourCanvas = ref(null);
    useChart(dayCanvas, () => props.trades, (t) =>
      barChart(t, calculateTimeBasedPerformance(props.trades).byDay, (d) => d.name.slice(0, 3)));
    useChart(hourCanvas, () => props.trades, (t) =>
      barChart(t, calculateTimeBasedPerformance(props.trades).byHour, (h) => h.label));

    return { dayCanvas, hourCanvas };
  },
};
</script>

<style scoped>
.time {
  height: 240px;
}
</style>
