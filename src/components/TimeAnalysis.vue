<template>
  <div class="time-analysis">
    <section>
      <h4>By day of week</h4>
      <div class="time-chart">
        <canvas ref="dayCanvas" role="img" aria-label="Net PnL by day of week"></canvas>
      </div>
    </section>
    <section>
      <h4>By hour of day (IST)</h4>
      <div class="time-chart">
        <canvas ref="hourCanvas" role="img" aria-label="Net PnL by hour of day"></canvas>
      </div>
    </section>
  </div>
</template>

<script>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chart, registerables } from 'chart.js';
import { chartTheme } from '../utils/chartTheme';
import { calculateTimeBasedPerformance } from '../utils/calculations';
import { formatCurrency, formatAxisCurrency, formatPercentage } from '../utils/formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

export default {
  name: 'TimeAnalysis',
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const dayCanvas = ref(null);
    const hourCanvas = ref(null);
    let charts = [];

    const barChart = (canvas, buckets, labelOf, t) =>
      new Chart(canvas, {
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
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: t.surface,
              titleColor: t.title,
              bodyColor: t.text,
              borderColor: t.grid,
              borderWidth: 1,
              displayColors: false,
              callbacks: {
                label: ({ dataIndex }) => {
                  const b = buckets[dataIndex];
                  return [
                    `PnL: ${formatCurrency(b.pnl, '$', 2)}`,
                    `Trades: ${b.total}`,
                    `Win rate: ${formatPercentage(b.winRate, 1)}`,
                  ];
                },
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: t.muted, maxRotation: 0 } },
            y: { grid: { color: t.grid }, ticks: { color: t.muted, callback: (value) => formatAxisCurrency(value) } },
          },
        },
      });

    const destroy = () => charts.forEach((chart) => chart.destroy());

    const render = () => {
      if (!dayCanvas.value || !hourCanvas.value) return;
      destroy();
      const { byDay, byHour } = calculateTimeBasedPerformance(props.trades);
      const t = chartTheme();
      charts = [
        barChart(dayCanvas.value, byDay, (d) => d.name.slice(0, 3), t),
        barChart(hourCanvas.value, byHour, (h) => h.label.slice(0, 2), t),
      ];
    };

    onMounted(render);
    watch(() => props.trades, render, { deep: true });
    onBeforeUnmount(destroy);

    return { dayCanvas, hourCanvas };
  },
};
</script>

<style scoped>
.time-analysis {
  display: grid;
  gap: var(--spacing-xl);
}

.time-chart {
  position: relative;
  height: 240px;
}
</style>
