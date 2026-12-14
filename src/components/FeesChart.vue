<template>
  <div class="fees-chart">
    <canvas ref="chartCanvas"></canvas>
  </div>
</template>

<script>
import { chartTheme } from '../utils/chartTheme';
import { ref, onMounted, watch } from 'vue';
import { Chart, registerables } from 'chart.js';
import { calculateDailyFeesMap, IST_ZONE } from '../utils/calculations';
import { formatCurrency, formatAxisCurrency } from '../utils/formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

export default {
  name: 'FeesChart',
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const chartCanvas = ref(null);
    let chartInstance = null;

    const createChart = () => {
      if (!chartCanvas.value) return;

      // Thoroughly destroy previous instance
      if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
      }

      const dailyFeesMap = calculateDailyFeesMap(props.trades);
      const sortedDates = Object.keys(dailyFeesMap).sort();

      if (sortedDates.length === 0) {
        return;
      }

      const labels = sortedDates.map(date => {
        return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: IST_ZONE });
      });
      const data = sortedDates.map(date => dailyFeesMap[date]);

      let cumulativeSum = 0;
      const cumulativeData = data.map(val => {
        cumulativeSum += val;
        return cumulativeSum;
      });

      const ctx = chartCanvas.value.getContext('2d');

      const t = chartTheme();
      chartInstance = new Chart(ctx, {
        type: 'bar', // Base type
        data: {
          labels,
          datasets: [
            {
              type: 'bar',
              label: 'Daily Fees',
              data,
              backgroundColor: t.primary,
              borderColor: t.primary,
              borderWidth: 1,
              borderRadius: 4,
              yAxisID: 'y',
            },
            {
              type: 'line',
              label: 'Cumulative Fees',
              data: cumulativeData,
              borderColor: t.loss,
              borderWidth: 2,
              pointRadius: 0,
              pointHoverRadius: 4,
              tension: 0.1,
              yAxisID: 'y1',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          aspectRatio: 2,
          plugins: {
            legend: {
              display: false,
            },
            tooltip: {
              backgroundColor: t.surface,
              titleColor: t.title,
              bodyColor: t.text,
              borderColor: t.grid,
              borderWidth: 1,
              padding: 12,
              displayColors: false,
              callbacks: {
                label: (context) => {
                  const label = context.dataset.label || '';
                  const value = context.parsed.y;
                  return `${label}: ${formatCurrency(value)}`;
                },
              },
            },
          },
          scales: {
            x: {
              grid: {
                color: t.grid,
                drawBorder: false,
              },
              ticks: {
                color: t.muted,
                maxRotation: 0,
                autoSkipPadding: 20,
              },
            },
            y: {
              type: 'linear',
              display: true,
              position: 'left',
              grid: {
                color: t.grid,
                drawBorder: false,
              },
              ticks: {
                color: t.primary,
                callback: (value) => formatAxisCurrency(value),
              },
            },
            y1: {
              type: 'linear',
              display: true,
              position: 'right',
              grid: {
                drawOnChartArea: false,
              },
              ticks: {
                color: t.loss,
                callback: (value) => formatAxisCurrency(value),
              },
            },
          },
        },
      });
    };

    onMounted(() => {
      createChart();
    });

    watch(
      () => props.trades,
      () => {
        createChart();
      },
      { deep: true }
    );

    return {
      chartCanvas,
    };
  },
};
</script>

<style scoped>
.fees-chart {
  width: 100%;
  min-height: 300px;
}
</style>
