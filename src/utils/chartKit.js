// Shared Chart.js setup. Import this only from chart components so the charts chunk stays lazy.
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { Chart, Interaction, registerables } from 'chart.js';
import { chartTheme, dateTicks } from './chartTheme';
import { formatAxisCurrency, formatDate } from './formatters';

Chart.register(...registerables);
Chart.defaults.locale = 'en-IN';
Chart.defaults.font.family = 'Archivo, "Helvetica Neue", Arial, sans-serif';
Chart.defaults.maintainAspectRatio = false; // every chart sits in a .chart box with a height
Chart.defaults.plugins.legend.display = false;
Chart.defaults.animation = false;

// Hover follows the first dataset only, for charts whose other datasets have fewer points
Interaction.modes.firstDataset = (chart, event) => {
  const { data } = chart.getDatasetMeta(0);
  if (!data.length) return [];
  const distance = (i) => Math.abs(data[i].x - event.x);
  const index = data.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0);
  return [{ element: data[index], datasetIndex: 0, index }];
};

/** Draw `build(theme)` on the canvas and redraw when `source` changes. Build may return null for no data. */
export function useChart(canvas, source, build) {
  let chart = null;
  const destroy = () => {
    chart?.destroy();
    chart = null;
  };
  const render = () => {
    destroy();
    const config = canvas.value && build(chartTheme());
    if (config) chart = new Chart(canvas.value, config);
  };
  onMounted(render);
  watch(source, render, { flush: 'post' });
  onBeforeUnmount(destroy);
}

export const tooltip = (t, options = {}) => ({
  backgroundColor: t.surface,
  titleColor: t.title,
  bodyColor: t.title,
  borderColor: t.grid,
  borderWidth: 1,
  padding: 12,
  displayColors: false,
  ...options,
});

export const moneyAxis = (t, options = {}) => ({
  grid: { color: (ctx) => (ctx.tick?.value === 0 ? t.muted : t.grid) },
  border: { display: false },
  ticks: { color: t.muted, maxTicksLimit: 8, callback: (value) => formatAxisCurrency(value) },
  ...options,
});

/** Linear axis over timestamps, so points sit at their real dates. */
export const timeAxis = (t, min, max) => ({
  type: 'linear',
  min,
  max,
  grid: { display: false },
  border: { display: false },
  afterBuildTicks: (axis) => { axis.ticks = dateTicks(min, max); },
  ticks: {
    color: t.muted,
    maxRotation: 0,
    callback: (value) => formatDate(new Date(value), max - min > 62 * 86400000 ? 'LLL' : 'LLL d'),
  },
});

/** Plugin: print each bar's value at its end. For charts that hide the value axis; needs ~20px layout padding. */
export const barLabels = (t, format = String) => ({
  id: 'barLabels',
  afterDatasetsDraw(chart) {
    const { ctx, data } = chart;
    ctx.save();
    ctx.font = `12px ${Chart.defaults.font.family}`;
    ctx.fillStyle = t.title;
    ctx.textAlign = 'center';
    data.datasets.forEach((dataset, i) => {
      chart.getDatasetMeta(i).data.forEach((bar, j) => {
        const value = dataset.data[j]?.y ?? dataset.data[j];
        if (value) ctx.fillText(format(value), bar.x, value > 0 ? bar.y - 6 : bar.y + 15);
      });
    });
    ctx.restore();
  },
});
