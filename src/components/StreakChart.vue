<template>
  <section class="panel">
    <div class="panel-head">
      <h2>Streaks</h2>
      <span class="small">How often each run length happened</span>
    </div>
    <div>
      <p class="small">Wins in a row, {{ average.win.toFixed(1) }} on average</p>
      <div class="chart runs"><canvas ref="winCanvas" role="img" aria-label="Number of winning runs by length"></canvas></div>
    </div>
    <div>
      <p class="small">Losses in a row, {{ average.loss.toFixed(1) }} on average</p>
      <div class="chart runs"><canvas ref="lossCanvas" role="img" aria-label="Number of losing runs by length"></canvas></div>
    </div>
  </section>
</template>

<script>
import { computed, ref } from 'vue';
import { barLabels, tooltip, useChart } from '../utils/chartKit';
import { calculateStreakDistribution } from '../utils/calculations';

const averageLength = (runs) => {
  const count = Object.values(runs).reduce((sum, n) => sum + n, 0);
  return count ? Object.entries(runs).reduce((sum, [length, n]) => sum + Number(length) * n, 0) / count : 0;
};

export default {
  name: 'StreakChart',
  props: {
    trades: { type: Array, required: true },
  },
  setup(props) {
    const winCanvas = ref(null);
    const lossCanvas = ref(null);
    const distribution = computed(() => calculateStreakDistribution(props.trades));
    const average = computed(() => ({
      win: averageLength(distribution.value.win),
      loss: averageLength(distribution.value.loss),
    }));

    const draw = (kind, color) => (t) => {
      const { win, loss } = distribution.value;
      const longest = Math.max(0, ...Object.keys(win).map(Number), ...Object.keys(loss).map(Number));
      if (!longest) return null;
      const lengths = Array.from({ length: longest }, (_, i) => i + 1);
      return {
        type: 'bar',
        data: {
          labels: lengths,
          datasets: [{
            data: lengths.map((n) => distribution.value[kind][n] || 0),
            backgroundColor: t[color],
            borderRadius: 2,
          }],
        },
        options: {
          layout: { padding: { top: 20 } },
          plugins: {
            tooltip: tooltip(t, {
              callbacks: {
                title: ([item]) => `${item.label} in a row`,
                label: ({ parsed }) => `Happened ${parsed.y} time${parsed.y === 1 ? '' : 's'}`,
              },
            }),
          },
          scales: {
            x: { grid: { display: false }, border: { color: t.grid }, ticks: { color: t.muted } },
            y: { display: false, beginAtZero: true },
          },
        },
        plugins: [barLabels(t)],
      };
    };

    useChart(winCanvas, () => props.trades, draw('win', 'profit'));
    useChart(lossCanvas, () => props.trades, draw('loss', 'loss'));

    return { winCanvas, lossCanvas, average };
  },
};
</script>

<style scoped>
.runs {
  height: 130px;
}
</style>
