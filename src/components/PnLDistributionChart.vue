<template>
  <div class="pnl-distribution-chart">
    <canvas
      v-show="hasDistributionData"
      ref="chartCanvas"
      role="img"
      aria-label="Histogram of return on margin per trade"
    ></canvas>
    <p v-if="outlierNote" class="chart-note">Counted in the end bars: {{ outlierNote }}</p>
    <div v-if="!hasDistributionData" class="empty-chart-state">
      No return percentage data available
    </div>
  </div>
</template>

<script>
import { chartTheme } from '../utils/chartTheme';
import { buildHistogram, calculateTradePnLPercentage } from '../utils/calculations';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

const markerPlugin = {
  id: 'pnlDistributionMarkers',
  afterDatasetsDraw(chart, _args, options) {
    const markers = options.markers || [];
    const xScale = chart.scales.x;
    const { ctx, chartArea } = chart;

    markers.forEach((marker) => {
      if (!Number.isFinite(marker.value)) return;
      if (marker.value < xScale.min || marker.value > xScale.max) return;

      const x = xScale.getPixelForValue(marker.value);
      const y = chartArea.bottom - 8;

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = marker.color;
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = '600 11px Inter, sans-serif';
      ctx.textBaseline = 'middle';
      const textWidth = ctx.measureText(marker.label).width;
      const paddingX = 5;
      const labelX = marker.align === 'right'
        ? Math.max(chartArea.left + paddingX, x - textWidth - paddingX)
        : Math.min(chartArea.right - textWidth - paddingX, x + paddingX);

      ctx.fillStyle = marker.backgroundColor;
      ctx.fillRect(labelX - 3, y - 8, textWidth + 6, 16);
      ctx.fillStyle = marker.color;
      ctx.fillText(marker.label, labelX, y);
      ctx.restore();
    });
  },
};

Chart.register(markerPlugin);

const formatPercent = (value) => `${value.toFixed(Math.abs(value) >= 10 ? 0 : 1)}%`;

export default {
  name: 'PnLDistributionChart',
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const chartCanvas = ref(null);
    let chartInstance = null;

    // Return on margin, the same figure the trade cards show (not the stored pnl_percentage)
    const returns = computed(() =>
      props.trades
        .filter((trade) => (trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED')
          && (Number(trade.margin_used) > 0 || Number.isFinite(trade.pnl_percentage)))
        .map(calculateTradePnLPercentage)
    );

    const hasDistributionData = computed(() => returns.value.length > 0);

    const average = (list) => (list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null);

    const distribution = computed(() => ({
      ...buildHistogram(returns.value),
      avgLoss: average(returns.value.filter((v) => v < 0)),
      avgProfit: average(returns.value.filter((v) => v > 0)),
    }));

    const outlierNote = computed(() => {
      const { below, above, min, max } = distribution.value;
      return [
        below ? `${below} below ${formatPercent(min)}` : '',
        above ? `${above} above ${formatPercent(max)}` : '',
      ].filter(Boolean).join(', ');
    });

    const createChart = () => {
      if (!chartCanvas.value) return;

      if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
      }

      if (!hasDistributionData.value) return;

      const chartData = distribution.value;
      const t = chartTheme();
      const profitColor = t.profit;
      const lossColor = t.loss;
      const textColor = t.text;
      const gridColor = t.grid;
      const cardBg = t.surface;

      const markers = [
        chartData.avgLoss !== null
          ? {
              value: chartData.avgLoss,
              label: `Avg loss ${formatPercent(chartData.avgLoss)}`,
              color: lossColor,
              backgroundColor: cardBg,
              align: 'right',
            }
          : null,
        chartData.avgProfit !== null
          ? {
              value: chartData.avgProfit,
              label: `Avg profit ${formatPercent(chartData.avgProfit)}`,
              color: profitColor,
              backgroundColor: cardBg,
              align: 'left',
            }
          : null,
      ].filter(Boolean);

      chartInstance = new Chart(chartCanvas.value.getContext('2d'), {
        type: 'bar',
        data: {
          datasets: [
            {
              label: 'Number of trades',
              data: chartData.bins.map((bin) => ({
                x: (bin.start + bin.end) / 2,
                y: bin.count,
                start: bin.start,
                end: bin.end,
              })),
              backgroundColor: chartData.bins.map((bin) =>
                bin.end <= 0 ? lossColor : profitColor
              ),
              borderColor: chartData.bins.map((bin) =>
                bin.end <= 0 ? lossColor : profitColor
              ),
              borderWidth: 1,
              borderRadius: 2,
              barPercentage: 0.86,
              categoryPercentage: 0.9,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          aspectRatio: 2.25,
          parsing: false,
          plugins: {
            legend: {
              display: false,
            },
            pnlDistributionMarkers: {
              markers,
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
                title: (items) => {
                  const raw = items[0]?.raw;
                  if (!raw) return '';
                  return `${formatPercent(raw.start)} to ${formatPercent(raw.end)}`;
                },
                label: (context) => `${context.raw.y} trades`,
              },
            },
          },
          scales: {
            x: {
              type: 'linear',
              min: chartData.min,
              max: chartData.max,
              offset: false,
              title: {
                display: true,
                text: 'Return %',
                color: textColor,
                font: {
                  size: 13,
                  weight: '600',
                },
              },
              grid: {
                color: gridColor,
                drawBorder: false,
              },
              ticks: {
                color: textColor,
                stepSize: chartData.binSize,
                callback: (value) => formatPercent(value),
                maxRotation: 0,
              },
            },
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: 'Number of trades',
                color: textColor,
                font: {
                  size: 13,
                  weight: '600',
                },
              },
              grid: {
                color: gridColor,
                drawBorder: false,
              },
              ticks: {
                color: textColor,
                precision: 0,
              },
            },
          },
        },
      });
    };

    onMounted(createChart);
    watch(() => props.trades, createChart, { deep: true });
    onBeforeUnmount(() => {
      if (chartInstance) chartInstance.destroy();
    });

    return {
      chartCanvas,
      hasDistributionData,
      outlierNote,
    };
  },
};
</script>

<style scoped>
.chart-note {
  margin: var(--spacing-sm) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
}

.pnl-distribution-chart {
  position: relative;
  width: 100%;
  min-height: 320px;
}

.empty-chart-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
