<template>
  <article class="replay">
    <header class="panel-head">
      <div>
        <h2>{{ trade.symbol }} replay</h2>
        <p class="small">{{ formatPosition(trade.entry_side) }} from {{ formatPrice(entryPrice) }}</p>
      </div>
      <button type="button" class="btn btn-icon" title="Close" aria-label="Close replay" @click="$emit('close')">
        <AppIcon name="close" class="icon-sm" />
      </button>
    </header>

    <div v-if="status === 'loading'" class="empty-state" role="status"><div class="spinner"></div>Loading prices…</div>
    <p v-else-if="status === 'empty'" class="empty-state">Delta has no price history for this trade</p>
    <div v-else-if="status === 'error'" class="empty-state" role="alert">
      <p>Could not load prices from Delta</p>
      <button type="button" class="btn" @click="load">Try again</button>
    </div>

    <div v-if="frame" class="now">
      <div>
        <p class="small">{{ pnlLabel }}</p>
        <p class="pnl" :class="started && pnlClass(frame.pnl)">{{ started ? formatSignedCurrency(frame.pnl) : '–' }}</p>
      </div>
      <div class="end">
        <p class="small">{{ formatDate(frame.time) }} IST</p>
        <p>Price {{ formatPrice(frame.close) }}</p>
      </div>
    </div>

    <div v-show="frame" class="chart prices">
      <canvas ref="canvas" role="img" :aria-label="`${trade.symbol} price during the trade, with entry and exits marked`"></canvas>
    </div>

    <div v-if="frame" class="controls">
      <button type="button" class="btn btn-icon" :title="playing ? 'Pause' : 'Play'" :aria-label="playing ? 'Pause' : 'Play'" @click="toggle">
        <AppIcon :name="playing ? 'pause' : 'play'" class="icon-sm" />
      </button>
      <input
        v-model.number="index"
        type="range"
        min="0"
        :max="frames.length - 1"
        aria-label="Point in the trade"
        :aria-valuetext="`${formatDate(frame.time)}, price ${formatPrice(frame.close)}`"
        @input="pause"
      />
    </div>
    <p v-if="frame" class="small">{{ resolution }} candles. Running PnL uses each candle's close; the shaded band is its high and low. Costs are fees and funding.</p>
  </article>
</template>

<script>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import AppIcon from './AppIcon.vue';
import { alpha } from '../utils/chartTheme';
import { tooltip, useChart } from '../utils/chartKit';
import { buildReplay, getReplayWindow, getTradeFills } from '../utils/calculations';
import { fetchCandles, fetchContractValue } from '../utils/priceHistory';
import { formatDate, formatPosition, formatPrice, formatSignedCurrency, pnlClass } from '../utils/formatters';

const FRAME_MS = 80;
const MARKERS = [
  { type: 'entry', label: 'Entry', pointStyle: 'triangle' },
  { type: 'partial', label: 'Partial exit', pointStyle: 'rectRot' },
  { type: 'exit', label: 'Exit', pointStyle: 'rect' },
];

export default {
  name: 'TradeReplay',
  components: { AppIcon },
  props: {
    trade: { type: Object, required: true },
  },
  emits: ['close'],
  setup(props) {
    const canvas = ref(null);
    const status = ref('loading');
    const frames = shallowRef([]);
    const index = ref(0);
    const playing = ref(false);
    const resolution = ref('');
    const request = new AbortController();
    const fills = getTradeFills(props.trade);
    const entryPrice = fills[0].price;
    const levels = [
      { label: 'Stop loss', price: Number(props.trade.stop_loss_price || props.trade.stop_loss), dash: [6, 4] },
      { label: 'Take profit', price: Number(props.trade.take_profit), dash: [2, 3] },
    ].filter(({ price }) => price > 0);

    const frame = computed(() => frames.value[index.value]);
    const started = computed(() => frame.value.state !== 'before');
    const pnlLabel = computed(() => ({
      before: 'Not entered yet',
      closed: 'Net PnL, after costs',
    })[frame.value.state] ?? 'Running PnL, before costs');

    let timer = null;
    const pause = () => {
      clearInterval(timer);
      playing.value = false;
    };
    const play = () => {
      if (index.value >= frames.value.length - 1) index.value = 0;
      playing.value = true;
      timer = setInterval(() => {
        index.value += 1;
        if (index.value >= frames.value.length - 1) pause();
      }, FRAME_MS);
    };
    const toggle = () => (playing.value ? pause() : play());

    const load = async () => {
      status.value = 'loading';
      try {
        const range = getReplayWindow(props.trade);
        const [candles, contractValue] = await Promise.all([
          fetchCandles(props.trade.symbol, range, request.signal),
          fetchContractValue(props.trade.symbol, request.signal),
        ]);
        resolution.value = range.resolution;
        frames.value = buildReplay(props.trade, candles, contractValue, range.step);
        status.value = frames.value.length ? 'ready' : 'empty';
        if (frames.value.length > 1) play();
      } catch (error) {
        if (request.signal.aborted) return;
        console.error('Trade replay failed:', error);
        status.value = 'error';
      }
    };
    onMounted(load);
    onBeforeUnmount(() => {
      request.abort();
      pause();
    });

    useChart(canvas, () => [frames.value, index.value], (t) => {
      const all = frames.value;
      if (!all.length) return null;
      const shown = all.slice(0, index.value + 1);
      const now = shown.at(-1).time;
      const first = all[0].time;
      const last = Math.max(all.at(-1).time, fills.at(-1).time);
      // Scales cover the whole trade from the start, so the chart does not jump while playing
      const prices = [...all.flatMap((f) => [f.high, f.low]), ...fills.map((f) => f.price), ...levels.map((l) => l.price)].filter(Number.isFinite);
      const low = Math.min(...prices);
      const high = Math.max(...prices);
      const room = (high - low) * 0.05 || high * 0.01;
      const every = Math.ceil(all.length / 6);
      const settled = index.value === all.length - 1;
      const line = { pointRadius: 0, pointHoverRadius: 0, borderWidth: 0 };

      return {
        type: 'line',
        data: {
          datasets: [
            { ...line, label: 'Price', data: shown.map((f) => ({ x: f.time, y: f.close })), borderColor: t.accent, borderWidth: 2, pointStyle: 'line' },
            { ...line, label: 'High', data: shown.map((f) => ({ x: f.time, y: f.high })), fill: '+1', backgroundColor: alpha(t.accent, 0.15) },
            { ...line, label: 'Low', data: shown.map((f) => ({ x: f.time, y: f.low })) },
            ...levels.map(({ label, price, dash }) => ({
              ...line, label, data: [{ x: first, y: price }, { x: last, y: price }], borderColor: t.muted, borderWidth: 1.5, borderDash: dash, pointStyle: 'line',
            })),
            ...MARKERS.filter(({ type }) => fills.some((f) => f.type === type)).map(({ type, label, pointStyle }) => ({
              label,
              data: fills.filter((f) => f.type === type && (settled || f.time <= now)).map((f) => ({ x: f.time, y: f.price })),
              showLine: false,
              pointStyle,
              pointRadius: 7,
              pointHoverRadius: 8,
              backgroundColor: t.title,
              borderColor: t.surface,
              order: -1,
            })),
          ],
        },
        options: {
          interaction: { mode: 'nearest', intersect: false },
          plugins: {
            legend: {
              display: true,
              position: 'bottom',
              onClick: null,
              labels: { color: t.muted, usePointStyle: true, filter: ({ text }) => text !== 'High' && text !== 'Low' },
            },
            tooltip: tooltip(t, {
              callbacks: {
                title: ([item]) => (item ? formatDate(item.parsed.x) : ''),
                label: ({ dataset, parsed }) => `${dataset.label}: ${formatPrice(parsed.y)}`,
              },
            }),
          },
          scales: {
            x: {
              type: 'linear',
              min: first,
              max: last,
              grid: { display: false },
              border: { display: false },
              afterBuildTicks: (axis) => { axis.ticks = all.filter((_, i) => i % every === 0).map((f) => ({ value: f.time })); },
              ticks: { color: t.muted, maxRotation: 0, callback: (value) => formatDate(value, last - first > 2 * 86400000 ? 'LLL d' : 'HH:mm') },
            },
            y: {
              min: low - room,
              max: high + room,
              grid: { color: t.grid },
              border: { display: false },
              ticks: { color: t.muted, maxTicksLimit: 7, includeBounds: false, callback: (value) => formatPrice(value) },
            },
          },
        },
      };
    });

    return {
      canvas, status, frames, frame, index, playing, resolution, started, pnlLabel, entryPrice,
      load, pause, toggle, formatDate, formatPosition, formatPrice, formatSignedCurrency, pnlClass,
    };
  },
};
</script>

<style scoped>
.replay {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-lg);
  padding: var(--spacing-xl);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
}

.now {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--spacing-sm) var(--spacing-lg);
}

.pnl {
  font-size: var(--font-size-3xl);
  font-weight: 600;
  line-height: 1.15;
}

.end {
  text-align: right;
}

.prices {
  height: 340px;
}

.controls {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
}

.controls input {
  flex: 1;
  min-width: 0;
  height: 40px;
  accent-color: var(--color-primary);
}
</style>
