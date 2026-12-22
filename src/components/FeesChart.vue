<template>
  <div class="chart fees"><canvas ref="canvas" role="img" aria-label="Trading fees by month"></canvas></div>
</template>

<script>
import { ref } from 'vue';
import { barLabels, tooltip, useChart } from '../utils/chartKit';
import { calculateMonthlyBreakdown } from '../utils/calculations';
import { formatCompactCurrency, formatCurrency } from '../utils/formatters';

/** One year's fees, a bar per month that has trades. */
export default {
  name: 'FeesChart',
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const canvas = ref(null);

    useChart(canvas, () => props.trades, (t) => {
      const months = calculateMonthlyBreakdown(props.trades).filter((m) => m.tradeCount > 0);
      if (!months.length) return null;
      const roomy = canvas.value.parentElement.clientWidth / months.length > 62;
      return {
        type: 'bar',
        data: {
          labels: months.map((m) => m.month.slice(0, 3)),
          datasets: [{ data: months.map((m) => m.fees), backgroundColor: t.muted, borderRadius: 2, maxBarThickness: 72 }],
        },
        options: {
          layout: { padding: { top: 20 } },
          plugins: {
            tooltip: tooltip(t, { callbacks: { label: ({ parsed }) => `Fees: ${formatCurrency(parsed.y)}` } }),
          },
          scales: {
            x: { grid: { display: false }, border: { color: t.grid }, ticks: { color: t.muted } },
            y: { display: false, beginAtZero: true },
          },
        },
        plugins: [barLabels(t, (v) => (roomy ? formatCurrency(v) : formatCompactCurrency(v).slice(1)))],
      };
    });

    return { canvas };
  },
};
</script>

<style scoped>
.fees {
  height: 210px;
}
</style>
