<template>
  <div>
    <div v-show="hasDistributionData" class="chart histogram">
      <canvas ref="canvas" role="img" aria-label="Histogram of return on margin per trade"></canvas>
    </div>
    <p v-if="outlierNote" class="small">Counted in the end bars: {{ outlierNote }}</p>
    <p v-if="!hasDistributionData" class="empty-state">No closed trades with a margin this year</p>
  </div>
</template>

<script>
import { barLabels, tooltip, useChart } from '../utils/chartKit';
import { buildHistogram, calculateTradePnLPercentage } from '../utils/calculations';
import { computed, ref } from 'vue';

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
      const y = chartArea.top - 26; // above the bars and their counts

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = marker.color;
      ctx.moveTo(x, chartArea.top - 18);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = '600 12px Archivo, sans-serif';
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
    const canvas = ref(null);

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

    useChart(canvas, () => props.trades, (t) => {
      if (!hasDistributionData.value) return null;
      const { bins, min, max, binSize, avgLoss, avgProfit } = distribution.value;
      const markers = [
        { value: avgLoss, label: `Average loss ${formatPercent(avgLoss ?? 0)}`, color: t.loss, align: 'right' },
        { value: avgProfit, label: `Average win ${formatPercent(avgProfit ?? 0)}`, color: t.profit, align: 'left' },
      ]
        .filter((marker) => marker.value !== null)
        .map((marker) => ({ ...marker, backgroundColor: t.surface }));

      return {
        type: 'bar',
        data: {
          datasets: [{
            data: bins.map((bin) => ({ ...bin, x: (bin.start + bin.end) / 2, y: bin.count })),
            backgroundColor: bins.map((bin) => (bin.end <= 0 ? t.loss : t.profit)),
            borderRadius: 2,
            barPercentage: 0.94,
            categoryPercentage: 0.94,
          }],
        },
        options: {
          parsing: false,
          layout: { padding: { top: 42 } },
          plugins: {
            pnlDistributionMarkers: { markers },
            tooltip: tooltip(t, {
              callbacks: {
                title: ([item]) => (item ? `${formatPercent(item.raw.start)} to ${formatPercent(item.raw.end)}` : ''),
                label: ({ raw }) => `${raw.count} trade${raw.count === 1 ? '' : 's'}`,
              },
            }),
          },
          scales: {
            x: {
              type: 'linear',
              min,
              max,
              offset: false,
              grid: { display: false },
              border: { color: t.grid },
              ticks: { color: t.muted, stepSize: binSize, callback: formatPercent, maxRotation: 0, autoSkipPadding: 12 },
            },
            y: { display: false, beginAtZero: true },
          },
        },
        plugins: [markerPlugin, barLabels(t)],
      };
    });

    return { canvas, hasDistributionData, outlierNote };
  },
};
</script>

<style scoped>
.histogram {
  height: 270px;
}
</style>
