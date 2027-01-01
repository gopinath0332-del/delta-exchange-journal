<template>
  <article class="trade-card">
    <header class="card-head">
      <div>
        <p v-if="title" class="small">{{ title }}</p>
        <h2>{{ trade.symbol }} <span class="status" :class="`status-${trade.status}`">{{ status }}</span></h2>
        <p class="small">{{ trade.strategy_name || 'No strategy' }}, {{ String(trade.mode || 'live').toLowerCase() }}</p>
      </div>
      <div v-if="!compact" class="card-actions">
        <button type="button" class="btn btn-icon" title="Copy trade" aria-label="Copy trade" @click="$emit('copy')">
          <AppIcon name="copy" class="icon-sm" />
        </button>
        <button type="button" class="btn btn-icon" title="Edit trade" aria-label="Edit trade" @click="$emit('edit')">
          <AppIcon name="edit" class="icon-sm" />
        </button>
        <button type="button" class="btn btn-icon" title="Close" aria-label="Close details" @click="$emit('close')">
          <AppIcon name="close" class="icon-sm" />
        </button>
      </div>
    </header>

    <div v-if="!isOpen">
      <p class="result" :class="pnlClass(netPnL)">{{ formatSignedCurrency(netPnL) }}</p>
      <p class="small">{{ summary }}</p>
    </div>

    <button v-if="replayable && canReplay" type="button" class="btn" @click="$emit('replay')">
      <AppIcon name="play" class="icon-sm" />Replay trade
    </button>

    <section v-for="section in sections" :key="section.title">
      <h3 v-if="!compact">{{ section.title }}</h3>
      <dl class="kv">
        <div v-for="row in section.rows" :key="row.label">
          <dt>{{ row.label }}</dt>
          <dd :class="row.className">{{ row.value }}</dd>
        </div>
      </dl>
    </section>

    <template v-if="!compact">
      <section v-if="trade.entry_reason">
        <h3>Entry reason</h3>
        <p class="small">{{ trade.entry_reason }}</p>
      </section>
      <section v-if="trade.exit_reason">
        <h3>Exit reason</h3>
        <p class="small">{{ trade.exit_reason }}</p>
      </section>
    </template>
  </article>
</template>

<script>
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';
import {
  formatCurrency,
  formatDate,
  formatDaysHeld,
  formatPercentage,
  formatPosition,
  formatPrice,
  formatSignedCurrency,
  pnlClass,
} from '../utils/formatters';
import {
  calculateTradePnLPercentage,
  getTradeGrossPnL,
  getTradePnL,
  getTradeUnrealizedPnL,
  validateTradeQuantityConsistency,
} from '../utils/calculations';

export default {
  name: 'TradeCard',
  components: { AppIcon },
  props: {
    trade: {
      type: Object,
      required: true,
    },
    // Only the key figures, without actions: Analytics' best and worst trade
    compact: {
      type: Boolean,
      default: false,
    },
    title: {
      type: String,
      default: '',
    },
    // Futures only: options have no candles to replay
    replayable: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['close', 'edit', 'copy', 'replay'],
  setup(props) {
    const isOpen = computed(() => props.trade.status === 'OPEN');
    const status = computed(
      () => ({ OPEN: 'Open', PARTIAL_CLOSED: 'Partial', CLOSED: 'Closed' })[props.trade.status] ?? props.trade.status
    );
    const canReplay = computed(() => {
      const t = props.trade;
      return Boolean(t.symbol && t.entry_timestamp && t.entry_price) && formatPosition(t.entry_side) !== '—';
    });
    const netPnL = computed(() => getTradePnL(props.trade));
    const held = computed(() =>
      props.trade.days_held != null
        ? `${props.trade.days_held}d`
        : formatDaysHeld(props.trade.entry_timestamp, props.trade.exit_timestamp)
    );
    const summary = computed(() =>
      [
        (props.trade.margin_used > 0 || Number.isFinite(props.trade.pnl_percentage)) && `${formatPercentage(calculateTradePnLPercentage(props.trade))} of margin`,
        props.trade.r_multiple != null && `${props.trade.r_multiple.toFixed(2)}R`,
        held.value !== '0h' && `held ${held.value}`, // options store one time for entry and exit
      ].filter(Boolean).join(', ')
    );

    const sections = computed(() => {
      const t = props.trade;
      const closed = !isOpen.value;
      const has = (value) => value != null;
      const row = (label, value, show = true, className = '') => (show ? { label, value, className } : null);
      const percent = (value) => `${Number(value).toFixed(2)}%`;
      const position = (side, leverage) => formatPosition(side) + (has(leverage) ? `, ${leverage}x` : '');

      if (props.compact) {
        return [{
          title: 'Key figures',
          rows: [
            row('Side', position(t.entry_side), has(t.entry_side)),
            row('Entry', formatPrice(t.entry_price), has(t.entry_price)),
            row('Exit', formatPrice(t.exit_price), has(t.exit_price)),
            row('Closed', formatDate(t.exit_timestamp), has(t.exit_timestamp)),
            row('Margin used', formatCurrency(t.margin_used), has(t.margin_used)),
          ].filter(Boolean),
        }];
      }

      const unrealized = getTradeUnrealizedPnL(t);
      const quantity = validateTradeQuantityConsistency(t);
      const fees = Math.abs(Number(t.trading_fees) || 0);
      const funding = Number(t.funding_charges) || 0;

      return [
        {
          title: 'Position',
          rows: [
            row(has(t.leverage) ? 'Side and leverage' : 'Side', position(t.entry_side, t.leverage)),
            row('Entry', formatPrice(t.entry_price)),
            row('Entry filled at', formatPrice(t.entry_execution_price), has(t.entry_execution_price)),
            row('Exit', formatPrice(t.exit_price), closed),
            row('Exit filled at', formatPrice(t.exit_execution_price), closed && has(t.exit_execution_price)),
            row('Order size', t.order_size, has(t.order_size)),
            row('Margin used', formatCurrency(t.margin_used), has(t.margin_used)),
            row('Opened', formatDate(t.entry_timestamp)),
            row('Closed', formatDate(t.exit_timestamp), closed),
            row('Held', held.value, !closed),
            row('Quantity check', quantity.warnings.join(' '), !quantity.valid, 'loss'),
          ],
        },
        {
          title: 'Result',
          rows: [
            row('Unrealized PnL', unrealized === 0 ? 'Needs a mark price' : formatSignedCurrency(unrealized), !closed, pnlClass(unrealized)),
            row('Gross PnL', formatCurrency(getTradeGrossPnL(t)), closed),
            row('Fees', formatCurrency(-fees)),
            row('Funding', formatSignedCurrency(funding)),
            row('Net PnL', formatCurrency(netPnL.value), closed, pnlClass(netPnL.value)),
            row('Balance after', formatCurrency(t.remaining_margin), has(t.remaining_margin)),
          ],
        },
        {
          title: 'Risk',
          rows: [
            row('Stop loss', formatPrice(t.stop_loss), Boolean(t.stop_loss)),
            row(t.stop_loss ? 'Stop loss price' : 'Stop loss', formatPrice(t.stop_loss_price), has(t.stop_loss_price)),
            row('Take profit', formatPrice(t.take_profit), Boolean(t.take_profit)),
            row('Initial risk', formatCurrency(t.initial_risk), has(t.initial_risk)),
            row('ATR', has(t.atr) && Number(t.atr).toFixed(4), has(t.atr)),
            row('Worst point (MAE)', percent(t.mae_pct), has(t.mae_pct)),
            row('Best point (MFE)', percent(t.mfe_pct), has(t.mfe_pct)),
            row('Highest price seen', formatPrice(t.max_price_seen), has(t.max_price_seen)),
            row('Lowest price seen', formatPrice(t.min_price_seen), has(t.min_price_seen)),
          ],
        },
      ]
        .map((section) => ({ ...section, rows: section.rows.filter(Boolean) }))
        .filter((section) => section.rows.length);
    });

    return { isOpen, status, canReplay, netPnL, summary, sections, formatSignedCurrency, pnlClass };
  },
};
</script>

<style scoped>
.trade-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.card-head h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 8px;
  font-size: var(--font-size-xl);
}

.status {
  font-size: var(--font-size-sm);
}

.result {
  font-size: 2.25rem;
  font-weight: 600;
  font-stretch: 118%;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.card-actions {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
}
</style>
