<template>
  <div class="drawdown-chart">
    <canvas
      v-show="series.length"
      ref="chartCanvas"
      role="img"
      aria-label="Drawdown of cumulative PnL below its previous peak"
    ></canvas>
    <p v-if="!series.length" class="empty-chart-state">No closed trades yet</p>
  </div>
</template>

<script>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chart, registerables } from 'chart.js';
import { alpha, chartTheme } from '../utils/chartTheme';
import { formatAxisCurrency, formatCurrency, formatShortDate } from '../utils/formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

export default {
  name: 'DrawdownChart',
  props: {
    series: {
      type: Array,
      required: true,
    },
    percent: {
      type: Boolean,
      default: false,
    },
  },
  setup(props) {
    const chartCanvas = ref(null);
    let chart = null;

    const render = () => {
      if (chart) chart.destroy();
      chart = null;
      if (!chartCanvas.value || !props.series.length) return;

      const t = chartTheme();
      const format = props.percent ? (v) => `${+v.toFixed(1)}%` : (v) => formatCurrency(v, '$', 2);
      chart = new Chart(chartCanvas.value, {
        type: 'line',
        data: {
          labels: props.series.map((p) => formatShortDate(p.date)),
          datasets: [{
            data: props.series.map((p) => (props.percent ? p.drawdownPct : p.drawdown)),
            borderColor: t.loss,
            backgroundColor: alpha(t.loss, 0.2),
            fill: 'origin',
            borderWidth: 1.5,
            pointRadius: 0,
            pointHoverRadius: 4,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { intersect: false, mode: 'index' },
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
                label: (context) => `Drawdown: ${format(context.parsed.y)}`,
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: t.muted, maxRotation: 0, autoSkipPadding: 20 } },
            y: {
              max: 0,
              grid: { color: t.grid },
              ticks: { color: t.muted, callback: (value) => (props.percent ? format(value) : formatAxisCurrency(value)) },
            },
          },
        },
      });
    };

    onMounted(render);
    watch(() => [props.series, props.percent], render);
    onBeforeUnmount(() => { if (chart) chart.destroy(); });

    return { chartCanvas };
  },
};
</script>

<style scoped>
.drawdown-chart {
  position: relative;
  height: 220px;
}

.empty-chart-state {
  text-align: center;
  color: var(--color-text-muted);
}
</style>
