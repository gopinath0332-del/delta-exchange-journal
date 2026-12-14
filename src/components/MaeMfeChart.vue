<template>
  <div class="mae-mfe-chart">
    <canvas
      v-show="hasChartData"
      ref="chartCanvas"
      role="img"
      aria-label="Scatter plot of worst adverse move against best unrealised profit per trade"
    ></canvas>
    <p v-if="pinnedCount" class="chart-note">{{ pinnedCount }} extreme trades are pinned to the edge; hover for real values.</p>
    <div v-if="!hasChartData" class="empty-chart-state">
      No MAE / MFE data available
    </div>
  </div>
</template>

<script>
import { chartTheme, alpha } from '../utils/chartTheme';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chart, registerables } from 'chart.js';
import { getTradePnL, percentile } from '../utils/calculations';
import { formatCurrency } from '../utils/formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

const formatPercent = (value) => `${value.toFixed(Math.abs(value) >= 10 ? 0 : 1)}%`;

const niceMax = (value) => {
  if (!Number.isFinite(value) || value <= 0) return 10;

  const padded = value * 1.08;
  const exponent = Math.floor(Math.log10(padded));
  const fraction = padded / Math.pow(10, exponent);
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;

  return niceFraction * Math.pow(10, exponent);
};

export default {
  name: 'MaeMfeChart',
  props: {
    trades: {
      type: Array,
      required: true,
    },
  },
  setup(props) {
    const chartCanvas = ref(null);
    let chartInstance = null;

    const chartTrades = computed(() =>
      props.trades
        .filter((trade) => trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED')
        .map((trade) => {
          const mae = Math.abs(Number(trade.mae_pct));
          const mfe = Math.abs(Number(trade.mfe_pct));
          const pnl = getTradePnL(trade);

          return {
            x: mfe,
            y: mae,
            pnl,
            symbol: trade.symbol || 'Unknown',
            strategy: trade.strategy_name || 'Unknown',
          };
        })
        .filter((trade) => Number.isFinite(trade.x) && Number.isFinite(trade.y))
    );

    const hasChartData = computed(() => chartTrades.value.length > 0);

    // Scale to the 99th percentile; the few points beyond it are pinned to the edge
    const axisMax = computed(() =>
      niceMax(percentile(chartTrades.value.flatMap((t) => [t.x, t.y]), 99))
    );
    const pinnedCount = computed(() =>
      chartTrades.value.filter((t) => t.x > axisMax.value || t.y > axisMax.value).length
    );

    const createChart = () => {
      if (!chartCanvas.value) return;

      if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
      }

      if (!hasChartData.value) return;

      const t = chartTheme();
      const profitColor = t.profit;
      const lossColor = t.loss;
      const textColor = t.text;
      const gridColor = t.grid;
      const referenceColor = alpha(t.text, 0.75);
      const maxValue = axisMax.value;
      const trades = chartTrades.value.map((trade) => ({
        ...trade,
        mfe: trade.x,
        mae: trade.y,
        x: Math.min(trade.x, maxValue),
        y: Math.min(trade.y, maxValue),
      }));
      const winners = trades.filter((trade) => trade.pnl > 0);
      const losers = trades.filter((trade) => trade.pnl <= 0);

      chartInstance = new Chart(chartCanvas.value.getContext('2d'), {
        type: 'scatter',
        data: {
          datasets: [
            {
              label: 'Winners',
              data: winners,
              clip: false,
              backgroundColor: profitColor,
              borderColor: profitColor,
              borderWidth: 1,
              pointRadius: 5,
              pointHoverRadius: 7,
            },
            {
              label: 'Losers',
              data: losers,
              pointStyle: 'triangle',
              clip: false,
              backgroundColor: lossColor,
              borderColor: lossColor,
              borderWidth: 1,
              pointRadius: 5,
              pointHoverRadius: 7,
            },
            {
              type: 'line',
              label: 'MFE = MAE',
              data: [
                { x: 0, y: 0 },
                { x: maxValue, y: maxValue },
              ],
              borderColor: referenceColor,
              borderDash: [10, 8],
              borderWidth: 1.5,
              pointRadius: 0,
              pointHoverRadius: 0,
              fill: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          aspectRatio: 2.6,
          parsing: false,
          plugins: {
            legend: {
              align: 'end',
              labels: {
                color: textColor,
                usePointStyle: true,
                boxWidth: 8,
                boxHeight: 8,
              },
            },
            tooltip: {
              backgroundColor: t.surface,
              titleColor: t.title,
              bodyColor: t.text,
              borderColor: t.grid,
              borderWidth: 1,
              padding: 12,
              displayColors: false,
              filter: (item) => item.dataset.label !== 'MFE = MAE',
              callbacks: {
                title: (items) => items[0]?.raw?.symbol || '',
                label: (context) => {
                  const trade = context.raw;
                  return [
                    `MFE: ${formatPercent(trade.mfe)}`,
                    `MAE: ${formatPercent(trade.mae)}`,
                    `PnL: ${formatCurrency(trade.pnl)}`,
                    `Strategy: ${trade.strategy}`,
                  ];
                },
              },
            },
          },
          scales: {
            x: {
              min: 0,
              max: maxValue,
              title: {
                display: true,
                text: 'MFE % (best unrealised profit during trade)',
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
                callback: (value) => formatPercent(value),
              },
            },
            y: {
              min: 0,
              max: maxValue,
              title: {
                display: true,
                text: 'MAE % (worst adverse move during trade)',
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
                callback: (value) => formatPercent(value),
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
      hasChartData,
      pinnedCount,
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

.mae-mfe-chart {
  position: relative;
  width: 100%;
  min-height: 360px;
}

.empty-chart-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 360px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>
