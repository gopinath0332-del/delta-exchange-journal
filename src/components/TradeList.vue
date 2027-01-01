<template>
  <div class="trade-list" :class="{ docked: isAllTrades && isWide && selectedTrade }">
    <div v-if="isAllTrades" class="filters">
      <label class="field search">
        Search
        <input v-model="searchQuery" type="search" class="input" placeholder="Symbol or strategy" />
      </label>
      <label class="field">
        Symbol
        <select v-model="symbolFilter" class="select">
          <option value="">All symbols</option>
          <option v-for="symbol in uniqueSymbols" :key="symbol" :value="symbol">{{ symbol }}</option>
        </select>
      </label>
      <label class="field">
        Closed from
        <input v-model="startDate" type="date" class="input" />
      </label>
      <label class="field">
        Closed to
        <input v-model="endDate" type="date" class="input" />
      </label>
      <button v-if="hasActiveFilters" type="button" class="btn" @click="clearFilters">Clear filters</button>
    </div>

    <div ref="containerRef" class="rows" :class="{ panel: isAllTrades, 'virtual-scroll': isAllTrades }" @scroll="handleScroll">
      <!-- Phone: two lines per trade instead of a sideways-scrolling table -->
      <ul v-if="isPhone" class="phone-list" :style="{ paddingTop: `${paddingTop}px`, paddingBottom: `${paddingBottom}px` }">
        <li v-for="trade in visibleTrades" :key="trade.id">
          <button type="button" class="phone-row" @click="selectedId = trade.id">
            <span>
              <strong>{{ trade.symbol }}</strong>
              <span v-if="trade.status === 'OPEN'" class="small">{{ formatPosition(trade.entry_side) }} at {{ formatPrice(trade.entry_price) }}</span>
              <span v-else-if="view === 'closed'" class="small">Closed {{ formatShortDate(trade.exit_timestamp) }}</span>
              <span v-else class="small">{{ formatShortDate(trade.entry_timestamp) }}{{ trade.days_held != null ? `, held ${trade.days_held}d` : '' }}</span>
            </span>
            <span v-if="trade.status === 'OPEN'" class="end">
              <strong class="status status-OPEN">Open</strong>
              <span class="small">{{ formatCurrency(getMargin(trade)) }}</span>
            </span>
            <span v-else class="end">
              <strong :class="pnlClass(getTradePnL(trade))">{{ formatSignedCurrency(getTradePnL(trade)) }}</strong>
              <span class="small">{{ phoneNote(trade) }}</span>
            </span>
          </button>
        </li>
      </ul>

      <table v-else class="table">
        <thead>
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="{ num: column.numeric }"
              :aria-sort="sortColumn === column.key ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined"
            >
              <button v-if="column.sortable" type="button" class="sort-btn" @click="sortBy(column.key)">
                {{ column.label }}<span v-if="sortColumn === column.key" class="sort-arrow">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
              </button>
              <template v-else>{{ column.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <!-- Spacers stand in for the rows that virtual scrolling leaves out -->
          <tr v-if="paddingTop > 0" class="spacer" :style="{ height: `${paddingTop}px` }"><td :colspan="columns.length"></td></tr>

          <tr
            v-for="trade in visibleTrades"
            :key="trade.id"
            class="trade-row"
            :class="{ selected: selectedId === trade.id }"
            @click="selectedId = trade.id"
          >
            <template v-for="column in columns" :key="column.key">
              <th v-if="column.key === 'symbol'" scope="row">
                <button type="button" class="row-btn" :aria-label="`Details for ${trade.symbol}`">{{ trade.symbol }}</button>
              </th>
              <td v-else-if="column.key === 'entry_timestamp'">{{ formatShortDate(trade.entry_timestamp) }}</td>
              <td v-else-if="column.key === 'exit_timestamp'">{{ formatShortDate(trade.exit_timestamp) }}</td>
              <td v-else-if="column.key === 'entry'">{{ formatPosition(trade.entry_side) }} {{ formatPrice(trade.entry_price) }}</td>
              <td v-else-if="column.key === 'side'">{{ formatPosition(trade.entry_side) }}</td>
              <td v-else-if="column.key === 'pnl'" class="num" :class="trade.status !== 'OPEN' && pnlClass(getTradePnL(trade))">
                {{ trade.status !== 'OPEN' ? formatCurrency(getTradePnL(trade)) : '–' }}
              </td>
              <td v-else-if="column.key === 'pnl_percentage'" class="num" :class="pnlClass(getPnLPercent(trade))">
                {{ getPnLPercent(trade) != null ? formatPercentage(getPnLPercent(trade)) : '–' }}
              </td>
              <td v-else-if="column.key === 'r_multiple'" class="num">{{ formatR(trade) }}</td>
              <td v-else-if="column.key === 'days_held'" class="num">{{ trade.days_held != null ? `${trade.days_held}d` : '–' }}</td>
              <td v-else-if="column.key === 'margin_used'" class="num">{{ formatCurrency(getMargin(trade)) }}</td>
              <td v-else class="num"><span class="status" :class="`status-${trade.status}`">{{ getStatusDisplay(trade) }}</span></td>
            </template>
          </tr>

          <tr v-if="paddingBottom > 0" class="spacer" :style="{ height: `${paddingBottom}px` }"><td :colspan="columns.length"></td></tr>
        </tbody>
      </table>

      <p v-if="filteredTrades.length === 0" class="empty-state">{{ view === 'open' ? 'No open trades' : 'No trades found' }}</p>
    </div>

    <!-- Details: beside the list on wide screens, in a dialog elsewhere -->
    <template v-if="selectedTrade">
      <aside v-if="isAllTrades && isWide" class="panel details" aria-label="Trade details">
        <TradeCard :trade="selectedTrade" @close="selectedId = null" @edit="editTrade(selectedTrade)" @copy="copyTrade(selectedTrade)" :replayable="isFutures" @replay="replayingTrade = selectedTrade" />
      </aside>
      <AppModal v-else class="narrow" label="Trade details" @close="selectedId = null">
        <TradeCard class="in-modal" :trade="selectedTrade" @close="selectedId = null" @edit="editTrade(selectedTrade)" @copy="copyTrade(selectedTrade)" :replayable="isFutures" @replay="replayingTrade = selectedTrade" />
      </AppModal>
    </template>

    <AppModal v-if="editingTrade" label="Edit trade" @close="editingTrade = null">
      <TradeEditForm :trade="editingTrade" @updated="editingTrade = null" @cancel="editingTrade = null" />
    </AppModal>

    <AppModal v-if="copyingTrade" label="Copy trade" @close="copyingTrade = null">
      <TradeEditForm :trade="copyingTrade" copy-mode @updated="copyingTrade = null" @cancel="copyingTrade = null" />
    </AppModal>

    <AppModal v-if="replayingTrade" label="Trade replay" @close="replayingTrade = null">
      <TradeReplay :trade="replayingTrade" @close="replayingTrade = null" />
    </AppModal>
  </div>
</template>

<script>
import { ref, computed, defineAsyncComponent, onMounted, onUnmounted, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
import AppModal from './AppModal.vue';
import TradeCard from './TradeCard.vue';
import TradeEditForm from './TradeEditForm.vue';
import { formatCurrency, formatPercentage, formatPosition, formatPrice, formatShortDate, formatSignedCurrency, pnlClass } from '../utils/formatters';
import { calculateTradePnLPercentage, getTradePnL, getTradeDate, istParts } from '../utils/calculations';
import { useJournalStore } from '../stores/journal';
import { useTradeFiltersStore } from '../stores/filters';
import { TRADE_COLLECTION } from '../firebase/constants';

// Each page shows its own columns. Header clicks sort by the value on screen.
const VIEWS = {
  all: ['symbol', 'entry_timestamp', 'pnl', 'pnl_percentage', 'r_multiple', 'days_held', 'margin_used', 'status'],
  open: ['symbol', 'entry', 'margin_used', 'entry_timestamp'],
  closed: ['symbol', 'side', 'exit_timestamp', 'pnl', 'pnl_percentage', 'margin_used', 'days_held'],
  day: ['symbol', 'side', 'pnl', 'pnl_percentage', 'r_multiple', 'days_held', 'margin_used'],
};
const RIGHT_ALIGNED = ['pnl', 'pnl_percentage', 'r_multiple', 'days_held', 'margin_used', 'status'];
const UNSORTED = ['entry', 'side'];

// Virtual scrolling needs fixed row heights; these match the heights set in the styles below
const ROW_HEIGHT = 57;
const PHONE_ROW_HEIGHT = 66;

const mediaQuery = (query) => {
  const list = window.matchMedia(query);
  const matches = ref(list.matches);
  const update = () => { matches.value = list.matches; };
  onMounted(() => list.addEventListener('change', update));
  onUnmounted(() => list.removeEventListener('change', update));
  return matches;
};

export default {
  name: 'TradeList',
  components: {
    AppModal,
    TradeCard,
    TradeEditForm,
    TradeReplay: defineAsyncComponent(() => import('./TradeReplay.vue')), // keeps Chart.js out of the Trades page
  },
  props: {
    trades: {
      type: Array,
      required: true,
    },
    view: {
      type: String,
      default: 'all',
      validator: (view) => view in VIEWS,
    },
    limit: {
      type: Number,
      default: Infinity,
    },
  },
  setup(props) {
    const route = useRoute();
    const router = useRouter();
    const journal = useJournalStore();
    // Only the Trades page has filters, URL sync, virtual scrolling and the docked details
    const isAllTrades = props.view === 'all';
    const isPhone = mediaQuery('(max-width: 640px)');
    const isWide = mediaQuery('(min-width: 1360px)');
    const filters = useTradeFiltersStore();
    const {
      search: searchQuery,
      status: statusFilter,
      symbol: symbolFilter,
      startDate,
      endDate,
    } = storeToRefs(filters);
    const { sortColumn, sortDirection } = isAllTrades
      ? storeToRefs(filters)
      : { sortColumn: ref(props.view === 'closed' ? 'exit_timestamp' : 'entry_timestamp'), sortDirection: ref('desc') };

    if (isAllTrades) {
      filters.applyQuery(route.query);
      watch(() => route.query, (query) => filters.applyQuery(query), { deep: true });
    }

    watch(
      [searchQuery, statusFilter, symbolFilter, startDate, endDate, sortColumn, sortDirection],
      () => {
        if (!isAllTrades) return;
        const query = {};
        if (searchQuery.value) query.search = searchQuery.value;
        if (statusFilter.value) query.status = statusFilter.value;
        if (symbolFilter.value) query.symbol = symbolFilter.value;
        if (startDate.value) query.from = startDate.value;
        if (endDate.value) query.to = endDate.value;
        if (sortColumn.value !== 'entry_timestamp') query.sort = sortColumn.value;
        if (sortDirection.value !== 'desc') query.order = sortDirection.value;
        router.replace({ path: route.path, query });
      }
    );
    // Kept as an id, so the details follow edits and vanish with a deleted trade
    const selectedId = ref(null);
    const selectedTrade = computed(() => props.trades.find((t) => t.id === selectedId.value) ?? null);
    const editingTrade = ref(null);
    const copyingTrade = ref(null);
    const replayingTrade = ref(null);
    const isFutures = computed(() => journal.activeCollection === TRADE_COLLECTION);

    // Get unique values for filters
    const uniqueSymbols = computed(() => {
      // from every strategy, so a chosen symbol keeps its <option> when the strategy changes
      return [...new Set(journal.accountTrades.map((t) => t.symbol))].filter(Boolean).sort();
    });

    // Net return on margin; null when nothing is realized or there is no margin to divide by
    const getPnLPercent = (trade) =>
      trade.status !== 'OPEN' && (Number(trade.margin_used) > 0 || Number.isFinite(trade.pnl_percentage))
        ? calculateTradePnLPercentage(trade)
        : null;

    const getMargin = (trade) =>
      journal.activeCollection === TRADE_COLLECTION ? trade.margin_used : trade.total_premium_collected;

    const sortValue = (trade) => {
      const column = sortColumn.value;
      if (column === 'pnl') return trade.status === 'OPEN' ? null : getTradePnL(trade);
      if (column === 'pnl_percentage') return getPnLPercent(trade);
      if (column === 'margin_used') return getMargin(trade);
      const value = trade[column];
      if (!value || !column.includes('timestamp')) return value;
      return value.toDate?.() || new Date(value);
    };

    // Filter trades
    const filteredTrades = computed(() => {
      let result = [...props.trades];

      if (isAllTrades) {
        // Search filter
        if (searchQuery.value) {
          const query = searchQuery.value.toLowerCase();
          result = result.filter(
            (t) =>
              t.symbol?.toLowerCase().includes(query) ||
              t.strategy_name?.toLowerCase().includes(query)
          );
        }

        // Status filter
        if (statusFilter.value) {
          result = result.filter((t) => t.status === statusFilter.value);
        }

        // Symbol filter
        if (symbolFilter.value) {
          result = result.filter((t) => t.symbol === symbolFilter.value);
        }

        // Date range filter: compare IST calendar days as YYYY-MM-DD strings
        if (startDate.value || endDate.value) {
          result = result.filter((t) => {
            const date = getTradeDate(t);
            if (!date) return false;
            const { key } = istParts(date);
            return (!startDate.value || key >= startDate.value) && (!endDate.value || key <= endDate.value);
          });
        }
      }

      // Sort
      result.sort((a, b) => {
        const aVal = sortValue(a);
        const bVal = sortValue(b);

        // Handle null/undefined
        if (aVal == null) return bVal == null ? 0 : 1;
        if (bVal == null) return -1;

        if (sortDirection.value === 'asc') {
          return aVal > bVal ? 1 : -1;
        } else {
          return aVal < bVal ? 1 : -1;
        }
      });

      return result;
    });

    const displayedTrades = computed(() => filteredTrades.value.slice(0, props.limit));

    const hasActiveFilters = computed(() => {
      return !!(
        searchQuery.value ||
        symbolFilter.value ||
        startDate.value ||
        endDate.value
      );
    });

    const sortBy = (column) => {
      if (sortColumn.value === column) {
        sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
      } else {
        sortColumn.value = column;
        sortDirection.value = 'desc';
      }
    };

    const clearFilters = () => {
      filters.clear();
    };

    const columns = computed(() => {
      const labels = {
        symbol: 'Symbol',
        entry: 'Entry',
        side: 'Side',
        entry_timestamp: props.view === 'open' ? 'Opened' : 'Entry date',
        exit_timestamp: 'Closed',
        pnl: 'PnL',
        pnl_percentage: 'PnL %',
        r_multiple: 'R',
        days_held: 'Days',
        margin_used: journal.activeCollection === TRADE_COLLECTION ? 'Margin' : 'Premium',
        status: 'Status',
      };
      return VIEWS[props.view].map((key) => ({
        key,
        label: labels[key],
        numeric: RIGHT_ALIGNED.includes(key),
        sortable: !UNSORTED.includes(key),
      }));
    });

    // Options have neither, so the second line falls back to the margin or premium
    const phoneNote = (trade) =>
      [getPnLPercent(trade) != null && formatPercentage(getPnLPercent(trade)), props.view === 'closed' ? formatCurrency(getMargin(trade)) : trade.r_multiple != null && formatR(trade)]
        .filter(Boolean).join(', ') || formatCurrency(getMargin(trade));
    const formatR = (trade) => (trade.r_multiple != null ? `${trade.r_multiple.toFixed(2)}R` : '–');

    // Determine display status — detects milestone exits from events array
    const getStatusDisplay = (trade) => {
      if (trade.status === 'PARTIAL_CLOSED') {
        const events = trade.events || [];
        const exitEvents = events.filter(e => !String(e.action || '').includes('ENTRY'));
        const hasMilestone = exitEvents.some(e => String(e.action || '').includes('MILESTONE'));
        const allMilestone = exitEvents.length > 0 && exitEvents.every(e => String(e.action || '').includes('MILESTONE'));
        if (allMilestone) return 'Milestone';
        if (hasMilestone) return 'Milestone + partial';
      }
      return { OPEN: 'Open', PARTIAL_CLOSED: 'Partial', CLOSED: 'Closed' }[trade.status] ?? trade.status;
    };

    // Virtual Scrolling state and setup
    const containerRef = ref(null);
    const scrollTop = ref(0);
    const containerHeight = ref(600);
    const rowHeight = computed(() => (isPhone.value ? PHONE_ROW_HEIGHT : ROW_HEIGHT));
    let resizeObserver = null;

    const handleScroll = (event) => {
      if (!isAllTrades) return;
      scrollTop.value = event.target.scrollTop;
    };

    onMounted(() => {
      if (containerRef.value) {
        containerHeight.value = containerRef.value.clientHeight || 600;
        if (window.ResizeObserver) {
          resizeObserver = new ResizeObserver((entries) => {
            for (let entry of entries) {
              containerHeight.value = entry.contentRect.height || entry.target.clientHeight || 600;
            }
          });
          resizeObserver.observe(containerRef.value);
        }
      }
    });

    onUnmounted(() => {
      if (resizeObserver && containerRef.value) {
        resizeObserver.unobserve(containerRef.value);
      }
    });

    const totalItems = computed(() => displayedTrades.value.length);

    const startIndex = computed(() => {
      if (!isAllTrades) return 0;
      // Subtract buffer of 10 rows for smooth scrolling
      return Math.max(0, Math.floor(scrollTop.value / rowHeight.value) - 10);
    });

    const endIndex = computed(() => {
      if (!isAllTrades) return totalItems.value;
      // Add buffer of 10 rows
      return Math.min(totalItems.value, Math.ceil((scrollTop.value + containerHeight.value) / rowHeight.value) + 10);
    });

    const visibleTrades = computed(() => {
      if (!isAllTrades) return displayedTrades.value;
      return displayedTrades.value.slice(startIndex.value, endIndex.value);
    });

    const paddingTop = computed(() => {
      if (!isAllTrades) return 0;
      return startIndex.value * rowHeight.value;
    });

    const paddingBottom = computed(() => {
      if (!isAllTrades) return 0;
      return (totalItems.value - endIndex.value) * rowHeight.value;
    });

    const filterKey = () => [journal.strategy, searchQuery.value, statusFilter.value, symbolFilter.value, startDate.value, endDate.value];
    watch(filterKey, () => {
      if (containerRef.value) containerRef.value.scrollTop = 0;
    });

    return {
      isAllTrades,
      isPhone,
      isWide,
      columns,
      searchQuery,
      symbolFilter,
      startDate,
      endDate,
      sortColumn,
      sortDirection,
      selectedId,
      selectedTrade,
      uniqueSymbols,
      filteredTrades,
      hasActiveFilters,
      sortBy,
      clearFilters,
      getTradePnL,
      getPnLPercent,
      getMargin,
      getStatusDisplay,
      pnlClass,
      formatR,
      phoneNote,
      formatCurrency,
      formatSignedCurrency,
      formatPercentage,
      formatPosition,
      formatPrice,
      formatShortDate,
      editingTrade,
      copyingTrade,
      replayingTrade,
      isFutures,
      editTrade(trade) {
        editingTrade.value = trade;
      },
      copyTrade(trade) {
        // The form edits its own copy; a JSON clone here would drop the Firestore timestamps
        copyingTrade.value = trade;
      },
      // Virtual scroll
      containerRef,
      handleScroll,
      visibleTrades,
      paddingTop,
      paddingBottom,
    };
  },
};
</script>

<style scoped>
.trade-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--spacing-lg);
}

.trade-list.docked {
  grid-template-columns: minmax(0, 1fr) 340px;
}

.filters {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  align-items: end;
  gap: var(--spacing-md);
}

.rows {
  overflow-x: auto;
}

.rows.panel {
  display: block;
  padding: 0 var(--spacing-md);
}

.virtual-scroll {
  max-height: max(420px, calc(100vh - 250px));
  overflow-y: auto;
}

.virtual-scroll thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--color-bg-secondary);
}

.trade-row {
  cursor: pointer;
}

.virtual-scroll .trade-row {
  height: 57px;
}

.virtual-scroll .trade-row > * {
  padding-block: 8px;
}

.trade-row:hover > * {
  background: color-mix(in srgb, var(--color-high) 45%, transparent);
}

.trade-row.selected > * {
  background: var(--color-high);
}

.spacer > td {
  padding: 0;
  border: 0;
}

.row-btn {
  border: 0;
  background: transparent;
  font-weight: 600;
}

/* Room for lakh-size rupee amounts beside the side panel and docked details */
@media (max-width: 1439px) {
  .virtual-scroll .table th,
  .virtual-scroll .table td {
    padding-inline: 5px;
  }
}

/* Keep Status clear of Margin */
.virtual-scroll .table th:last-child,
.virtual-scroll .table td:last-child {
  padding-left: 24px;
}

.details {
  position: sticky;
  top: 28px;
  max-height: calc(100vh - 56px);
  overflow-y: auto;
}

.narrow {
  max-width: 480px;
}

.in-modal {
  padding: var(--spacing-xl);
}

.phone-list {
  list-style: none;
}

.phone-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
  width: 100%;
  height: 66px;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  background: transparent;
  text-align: left;
}

.phone-row > span {
  display: flex;
  flex-direction: column;
  min-width: 0;
  white-space: nowrap;
}

.phone-row strong {
  font-weight: 600;
}

.end {
  align-items: flex-end;
}

@media (max-width: 640px) {
  .filters {
    grid-template-columns: 1fr 1fr;
  }

  .search,
  .filters .btn {
    grid-column: 1 / -1;
  }

  .narrow {
    max-width: none;
  }

  .virtual-scroll {
    max-height: max(400px, calc(100dvh - 160px));
  }
}
</style>
