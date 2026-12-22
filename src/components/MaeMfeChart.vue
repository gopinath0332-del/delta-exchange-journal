<template>
  <section class="panel">
    <div class="panel-head">
      <h2>Worst and best point in each trade</h2>
      <span class="small key">
        <span class="dot won" aria-hidden="true"></span>Won
        <span class="dot lost" aria-hidden="true"></span>Lost
      </span>
    </div>
    <div v-show="hasChartData" class="chart scatter">
      <canvas ref="canvas" role="img" aria-label="Worst point against best point for each trade. Winners are round, losers are square."></canvas>
    </div>
    <p v-if="pinnedCount" class="small">{{ pinnedCount }} extreme trade{{ pinnedCount === 1 ? ' is' : 's are' }} pinned to the edge; hover for the real values.</p>
    <p v-if="!hasChartData" class="empty-state">No worst and best points recorded this year</p>
  </section>
</template>

<script>
import { alpha } from '../utils/chartTheme';
import { tooltip, useChart } from '../utils/chartKit';
import { computed, ref } from 'vue';
import { getTradePnL, percentile } from '../utils/calculations';
import { formatCurrency } from '../utils/formatters';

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
    const canvas = ref(null);

    const chartTrades = computed(() =>
      props.trades
        .filter((trade) => trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED')
        .map((trade) => {
          const mae = Math.abs(Number(trade.mae_pct));
          const mfe = Math.abs(Number(trade.mfe_pct));
          const pnl = getTradePnL(trade);

          return {
            x: mae,
            y: mfe,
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

    useChart(canvas, () => props.trades, (t) => {
      if (!hasChartData.value) return null;
      const max = axisMax.value;
      const points = chartTrades.value.map((trade) => ({
        ...trade,
        mae: trade.x,
        mfe: trade.y,
        x: Math.min(trade.x, max),
        y: Math.min(trade.y, max),
      }));
      const dots = (data, color, pointStyle) => ({
        data,
        clip: false,
        pointStyle,
        backgroundColor: alpha(color, 0.75),
        borderWidth: 0,
        pointRadius: 4,
        pointHoverRadius: 6,
      });
      const axis = (text) => ({
        min: 0,
        max,
        title: { display: true, text, color: t.muted },
        grid: { color: t.grid },
        border: { display: false },
        ticks: { color: t.muted, maxTicksLimit: 6, callback: formatPercent },
      });

      return {
        type: 'scatter',
        data: {
          datasets: [
            dots(points.filter((p) => p.pnl > 0), t.profit, 'circle'),
            dots(points.filter((p) => p.pnl <= 0), t.loss, 'rect'),
            // Where the best and worst points are equal
            { type: 'line', data: [{ x: 0, y: 0 }, { x: max, y: max }], borderColor: t.muted, borderDash: [4, 6], borderWidth: 1, pointRadius: 0, pointHoverRadius: 0 },
          ],
        },
        options: {
          parsing: false,
          plugins: {
            tooltip: tooltip(t, {
              filter: (item) => item.datasetIndex < 2,
              callbacks: {
                title: ([item]) => item?.raw.symbol ?? '',
                label: ({ raw }) => [
                  `Worst point (MAE): ${formatPercent(raw.mae)}`,
                  `Best point (MFE): ${formatPercent(raw.mfe)}`,
                  `PnL: ${formatCurrency(raw.pnl)}`,
                  `Strategy: ${raw.strategy}`,
                ],
              },
            }),
          },
          scales: { x: axis('Worst point, MAE'), y: axis('Best point, MFE') },
        },
      };
    });

    return { canvas, hasChartData, pinnedCount };
  },
};
</script>

<style scoped>
.scatter {
  flex: 1;
  min-height: 300px;
}

.key {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dot {
  width: 8px;
  height: 8px;
}

.won {
  border-radius: 50%;
  background: var(--color-profit);
}

.lost {
  background: var(--color-loss);
}
</style>
