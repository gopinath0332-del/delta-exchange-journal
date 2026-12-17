<template>
  <div class="pnl-chart">
    <div v-if="showMonthFilter" class="chart-header">
      <div class="period-pnl">
        PnL <strong :class="periodPnL >= 0 ? 'profit' : 'loss'">{{ formatCurrency(periodPnL) }}</strong>
      </div>
      <div class="filters-row">
        <div class="filter-group">
          <label for="monthFilter">Month</label>
          <select v-model="selectedMonth" id="monthFilter" class="select select-sm">
            <option value="all">Entire Year</option>
            <option v-for="month in months" :key="month.value" :value="month.value">
              {{ month.label }}
            </option>
          </select>
        </div>
      </div>
    </div>
    <canvas ref="chartCanvas"></canvas>
  </div>
</template>

<script>
import { chartTheme, alpha } from '../utils/chartTheme';
import { ref, computed, onMounted, watch } from 'vue';
import { Chart, registerables } from 'chart.js';
import {
  calculateCumulativePnL,
  calculateTotalPnL,
  getTradeDate,
  istParts,
  IST_ZONE,
} from '../utils/calculations';
import { formatCurrency, formatAxisCurrency, formatSignedCurrency } from '../utils/formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';

export default {
  name: 'PnLChart',
  props: {
    trades: {
      type: Array,
      required: true,
    },
    showMonthFilter: {
      type: Boolean,
      default: true,
    },
  },
  setup(props) {
    const chartCanvas = ref(null);
    let chartInstance = null;

    const selectedMonth = ref('all');

    const months = computed(() => {
      const activeMonths = new Set();

      props.trades.forEach(trade => {
        const date = getTradeDate(trade);
        // Note: props.trades is already filtered by year from Dashboard.vue
        if (date) activeMonths.add(istParts(date).month);
      });

      const result = [];
      for (let i = 0; i < 12; i++) {
        if (activeMonths.has(i)) {
          const d = new Date(2000, i, 1);
          result.push({
            value: String(i + 1).padStart(2, '0'),
            label: d.toLocaleDateString('en-US', { month: 'long' })
          });
        }
      }
      return result;
    });

    // Effect to handle default month selection based on current date and data availability
    watch([() => props.trades], () => {
      if (!props.showMonthFilter) {
        selectedMonth.value = 'all';
        return;
      }

      const now = new Date();
      const currentMonthVal = String(istParts(now).month + 1).padStart(2, '0');

      // 2. Handle Month Default
      const hasCurrentMonth = months.value.some(m => m.value === currentMonthVal);

      if (hasCurrentMonth) {
        selectedMonth.value = currentMonthVal;
      } else if (months.value.length > 0) {
        selectedMonth.value = months.value[months.value.length - 1].value;
      } else {
        selectedMonth.value = 'all';
      }
    }, { immediate: true });

    const filteredTrades = computed(() => {
      return props.trades.filter(trade => {
        const date = getTradeDate(trade);
        const month = date ? String(istParts(date).month + 1).padStart(2, '0') : null;
        const matchMonth = selectedMonth.value === 'all' || month === selectedMonth.value;
        return matchMonth;
      });
    });

    const periodPnL = computed(() => calculateTotalPnL(filteredTrades.value));

    const createChart = () => {
      if (!chartCanvas.value) return;

      if (chartInstance) {
        chartInstance.destroy();
      }

      const cumulativeData = calculateCumulativePnL(filteredTrades.value);

      if (cumulativeData.length === 0) {
        // Optionally clear the canvas or show "No Data"
        return;
      }

      // Only display labels for months that actually have data
      const labels = cumulativeData.map((d) =>
        d.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: IST_ZONE })
      );
      const data = cumulativeData.map((d) => d.cumulativePnL);
      // each point is one trade, so its PnL is the step from the previous point
      const tradePnL = (i) => data[i] - (i > 0 ? data[i - 1] : 0);

      const ctx = chartCanvas.value.getContext('2d');

      const t = chartTheme();
      chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Cumulative PnL',
              data,
              fill: {
                target: 'origin',
                above: alpha(t.profit, 0.2), // green fill above zero
                below: alpha(t.loss, 0.2)  // red fill below zero
              },
              borderWidth: 3,
              tension: 0,
              pointRadius: data.length > 60 ? 0 : 4,
              pointHoverRadius: 6,
              segment: {
                borderColor: ctx => ctx.p1.parsed.y < 0 ? t.loss : t.profit
              },
              pointBackgroundColor: ctx => ctx.parsed && ctx.parsed.y < 0 ? t.loss : t.profit,
              pointBorderColor: t.surface,
              pointBorderWidth: 2,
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
                label: ({ parsed }) => `Cumulative: ${formatCurrency(parsed.y)}`,
                // in the footer because Chart.js gives all lines of one label the same colour
                footer: ([item]) => `Trade: ${formatSignedCurrency(tradePnL(item.dataIndex), 4)}`,
              },
              footerColor: ({ tooltipItems }) =>
                tradePnL(tooltipItems?.[0]?.dataIndex ?? 0) < 0 ? t.loss : t.profit,
              footerMarginTop: 4,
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
              grid: {
                color: t.grid,
                drawBorder: false,
              },
              ticks: {
                color: t.muted,
                callback: (value) => formatAxisCurrency(value),
              },
            },
          },
          interaction: {
            intersect: false,
            mode: 'index',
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

    watch([() => props.trades, selectedMonth], () => {
      createChart();
    });

    return {
      chartCanvas,
      selectedMonth,
      months,
      periodPnL,
      formatCurrency,
    };
  },
};
</script>

<style scoped>
.pnl-chart {
  width: 100%;
  min-height: 300px;
}

.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--spacing-md);
}

.period-pnl {
  color: var(--color-text-tertiary);
  font-size: var(--font-size-sm);
}

.filters-row {
  display: flex;
  gap: var(--spacing-md);
}

.filter-group {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
}

.filter-group label {
  font-size: var(--font-size-xs);
  color: var(--color-text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.select-sm {
  padding: 4px 8px;
  font-size: var(--font-size-xs);
}
</style>
