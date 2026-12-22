<template>
  <div class="trade-list">
    <!-- Filters (if not limited) -->
    <div v-if="!limit" class="filters-section mb-lg">
      <div class="filters-grid">
        <!-- Search -->
        <input
          v-model="searchQuery"
          type="text"
          class="input"
          placeholder="Search by symbol, strategy..."
        />

        <!-- Status Filter -->
        <select v-model="statusFilter" class="select">
          <option value="">All Status</option>
          <option value="OPEN">Open</option>
          <option value="PARTIAL_CLOSED">Partial</option>
          <option value="CLOSED">Closed</option>
        </select>

        <!-- Symbol Filter -->
        <select v-model="symbolFilter" class="select">
          <option value="">All Symbols</option>
          <option v-for="symbol in uniqueSymbols" :key="symbol" :value="symbol">
            {{ symbol }}
          </option>
        </select>

        <!-- Strategy Filter -->
        <select v-model="strategyFilter" class="select">
          <option value="">All Strategies</option>
          <option v-for="strategy in uniqueStrategies" :key="strategy" :value="strategy">
            {{ strategy }}
          </option>
        </select>
      </div>

      <!-- Date Range Filters -->
      <div class="date-filters mt-md">
        <div class="date-filter-group">
          <label for="startDate" class="date-label">From Date</label>
          <input
            id="startDate"
            v-model="startDate"
            type="date"
            class="input date-input"
            placeholder="Start date"
          />
        </div>
        <div class="date-filter-group">
          <label for="endDate" class="date-label">To Date</label>
          <input
            id="endDate"
            v-model="endDate"
            type="date"
            class="input date-input"
            placeholder="End date"
          />
        </div>
      </div>

      <button v-if="hasActiveFilters" @click="clearFilters" class="btn btn-secondary mt-md">
        Clear Filters
      </button>
    </div>

    <!-- Table -->
    <div
      ref="containerRef"
      class="table-container"
      :class="{ 'virtual-scroll': !limit }"
      @scroll="handleScroll"
    >
      <table class="table">
        <thead>
          <tr>
            <th @click="sortBy('symbol')" class="sortable">
              Symbol
              <span v-if="sortColumn === 'symbol'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th @click="sortBy('entry_timestamp')" class="sortable">
              Entry Date
              <span v-if="sortColumn === 'entry_timestamp'">
                {{ sortDirection === 'asc' ? '↑' : '↓' }}
              </span>
            </th>
            <th v-if="!isAllTrades">Entry</th>
            <th v-if="!isAllTrades">Exit</th>
            <th @click="sortBy('pnl')" class="sortable">
              PnL
              <span v-if="sortColumn === 'pnl'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th v-if="isAllTrades" @click="sortBy('pnl_percentage')" class="sortable">
              PnL %
              <span v-if="sortColumn === 'pnl_percentage'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th @click="sortBy('r_multiple')" class="sortable">
              R-Multiple
              <span v-if="sortColumn === 'r_multiple'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th @click="sortBy('days_held')" class="sortable">
              Days
              <span v-if="sortColumn === 'days_held'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th @click="sortBy('margin_used')" class="sortable">
              {{ journal.activeCollection === TRADE_COLLECTION ? 'Margin Used' : 'Premium Collected' }}
              <span v-if="sortColumn === 'margin_used'">{{ sortDirection === 'asc' ? '↑' : '↓' }}</span>
            </th>
            <th v-if="!isAllTrades">Leverage</th>
            <th v-if="!isAllTrades">Strategy</th>
            <th class="tight-col">Status</th>
            <th v-if="!isAllTrades" class="tight-col text-left">Mode</th>
            <th class="tight-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          <!-- Bottom/Top Spacers for Virtual Scrolling -->
          <tr v-if="paddingTop > 0" :style="{ height: paddingTop + 'px' }">
            <td :colspan="isAllTrades ? 9 : 13" style="padding: 0; border: none; height: inherit;"></td>
          </tr>

          <tr
            v-for="trade in visibleTrades"
            :key="trade.id"
            :class="['trade-row', trade.status === 'CLOSED' ? getPnLClass(getDisplayPnL(trade)) : 'neutral']"
          >
            <td @click="selectTrade(trade)" class="font-semibold">{{ trade.symbol }}</td>
            <td @click="selectTrade(trade)">{{ formatShortDate(trade.entry_timestamp) }}</td>
            <td v-if="!isAllTrades" @click="selectTrade(trade)">
              <span :class="`side-${trade.entry_side}`">
                {{ trade.entry_side?.toUpperCase() }}
              </span>
              @ {{ formatCurrency(trade.entry_price, '') }}
            </td>
            <td v-if="!isAllTrades" @click="selectTrade(trade)">
              <span v-if="trade.status !== 'OPEN'">
                <span :class="`side-${trade.exit_side}`">
                  {{ trade.exit_side?.toUpperCase() }}
                </span>
                @ {{ formatCurrency(trade.exit_price, '') }}
              </span>
              <span v-else class="text-muted">-</span>
            </td>
            <td @click="selectTrade(trade)" :class="getPnLClass(getDisplayPnL(trade))">
              {{ trade.status !== 'OPEN' ? formatCurrency(getDisplayPnL(trade)) : 'OPEN' }}
            </td>
            <td v-if="isAllTrades" @click="selectTrade(trade)" :class="getPnLClass(getPnLPercent(trade))">
              {{ getPnLPercent(trade) != null ? formatPercentage(getPnLPercent(trade)) : '-' }}
            </td>
            <td @click="selectTrade(trade)" :class="getPnLClass(trade.r_multiple)">
              {{ trade.r_multiple != null ? trade.r_multiple.toFixed(2) + 'R' : '-' }}
            </td>
            <td @click="selectTrade(trade)">{{ trade.days_held != null ? trade.days_held + 'd' : '-' }}</td>
            <td @click="selectTrade(trade)">
              {{ formatCurrency(journal.activeCollection === TRADE_COLLECTION ? trade.margin_used : trade.total_premium_collected) }}
            </td>
            <td v-if="!isAllTrades" @click="selectTrade(trade)">{{ trade.leverage != null ? trade.leverage + 'x' : '-' }}</td>
            <td v-if="!isAllTrades" @click="selectTrade(trade)">{{ trade.strategy_name || 'N/A' }}</td>
            <td @click="selectTrade(trade)" class="tight-col">
              <span class="badge" :class="`badge-${getStatusDisplay(trade).cssClass}`">
                {{ getStatusDisplay(trade).label }}
              </span>
            </td>
            <td v-if="!isAllTrades" @click="selectTrade(trade)" class="text-left tight-col">
              <span class="badge" :class="`badge-${trade.mode?.toLowerCase()}`">
                {{ trade.mode }}
              </span>
            </td>
            <td class="actions-cell tight-col">
              <button @click.stop="copyTrade(trade)" class="btn-icon" title="Copy Trade" aria-label="Copy trade">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>
                  <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/>
                </svg>
              </button>
              <button @click.stop="editTrade(trade)" class="btn-icon" title="Edit Trade" aria-label="Edit trade">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                  <path d="m13.5 6.5 4 4" fill="none" stroke="currentColor" stroke-width="2"/>
                </svg>
              </button>
            </td>
          </tr>

          <!-- Bottom Spacer for Virtual Scrolling -->
          <tr v-if="paddingBottom > 0" :style="{ height: paddingBottom + 'px' }">
            <td :colspan="isAllTrades ? 9 : 13" style="padding: 0; border: none; height: inherit;"></td>
          </tr>
        </tbody>
      </table>

      <div v-if="filteredTrades.length === 0" class="empty-state">
        <p>No trades found</p>
      </div>
    </div>

    <!-- Trade Detail Modal (if selected) -->
    <div v-if="selectedTrade" class="modal-overlay" @click="selectedTrade = null">
      <div class="modal-content" @click.stop>
        <button class="modal-close" @click="selectedTrade = null">×</button>
        <TradeCard :trade="selectedTrade" />
      </div>
    </div>

    <!-- Trade Edit Modal (if editing) -->
    <div v-if="editingTrade" class="modal-overlay" @click="editingTrade = null">
      <div class="modal-content" @click.stop>
        <button class="modal-close" @click="editingTrade = null">×</button>
        <TradeEditForm 
          :trade="editingTrade" 
          @updated="onTradeUpdated" 
          @cancel="editingTrade = null" 
        />
      </div>
    </div>

    <!-- Trade Copy Modal -->
    <div v-if="copyingTrade" class="modal-overlay" @click="copyingTrade = null">
      <div class="modal-content" @click.stop>
        <button class="modal-close" @click="copyingTrade = null">×</button>
        <TradeEditForm 
          :trade="copyingTrade" 
          :copy-mode="true"
          @updated="onTradeCopied" 
          @cancel="copyingTrade = null" 
        />
      </div>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
import TradeCard from './TradeCard.vue';
import TradeEditForm from './TradeEditForm.vue';
import { formatCurrency, formatPercentage, formatShortDate } from '../utils/formatters';
import { calculateTradePnLPercentage, getTradePnL, getTradeDate, istParts } from '../utils/calculations';
import { useJournalStore } from '../stores/journal';
import { useTradeFiltersStore } from '../stores/filters';
import { TRADE_COLLECTION } from '../firebase/constants';

export default {
  name: 'TradeList',
  components: {
    TradeCard,
    TradeEditForm,
  },
  props: {
    trades: {
      type: Array,
      required: true,
    },
    limit: {
      type: Number,
      default: null,
    },
  },
  setup(props) {
    const route = useRoute();
    const router = useRouter();
    const journal = useJournalStore();
    // Only the All Trades page omits `limit`; Overview and Calendar pass one
    const isAllTrades = computed(() => props.limit === null);
    const filters = useTradeFiltersStore();
    const {
      search: searchQuery,
      status: statusFilter,
      symbol: symbolFilter,
      strategy: strategyFilter,
      startDate,
      endDate,
      sortColumn,
      sortDirection,
    } = storeToRefs(filters);
    filters.applyQuery(route.query);

    watch(() => route.query, (query) => filters.applyQuery(query), { deep: true });

    watch(
      [searchQuery, statusFilter, symbolFilter, strategyFilter, startDate, endDate, sortColumn, sortDirection],
      () => {
        if (props.limit) return;
        const query = {};
        if (searchQuery.value) query.search = searchQuery.value;
        if (statusFilter.value) query.status = statusFilter.value;
        if (symbolFilter.value) query.symbol = symbolFilter.value;
        if (strategyFilter.value) query.strategy = strategyFilter.value;
        if (startDate.value) query.from = startDate.value;
        if (endDate.value) query.to = endDate.value;
        if (sortColumn.value !== 'entry_timestamp') query.sort = sortColumn.value;
        if (sortDirection.value !== 'desc') query.order = sortDirection.value;
        router.replace({ path: route.path, query });
      }
    );
    const selectedTrade = ref(null);
    const editingTrade = ref(null);
    const copyingTrade = ref(null);

    // Get unique values for filters
    const uniqueSymbols = computed(() => {
      return [...new Set(props.trades.map((t) => t.symbol))].filter(Boolean).sort();
    });

    const uniqueStrategies = computed(() => {
      return [...new Set(props.trades.map((t) => t.strategy_name))].filter(Boolean).sort();
    });

    // Net return on margin; null when nothing is realized or there is no margin to divide by
    const getPnLPercent = (trade) =>
      trade.status !== 'OPEN' && (Number(trade.margin_used) > 0 || Number.isFinite(trade.pnl_percentage))
        ? calculateTradePnLPercentage(trade)
        : null;

    // Filter trades
    const filteredTrades = computed(() => {
      let result = [...props.trades];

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

      // Strategy filter
      if (strategyFilter.value) {
        result = result.filter((t) => t.strategy_name === strategyFilter.value);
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

      // Sort
      result.sort((a, b) => {
        let aVal = a[sortColumn.value];
        let bVal = b[sortColumn.value];

        // Sort by the displayed value, not the stored field
        if (sortColumn.value === 'pnl_percentage') {
          aVal = getPnLPercent(a);
          bVal = getPnLPercent(b);
        }

        // Handle timestamps
        if (sortColumn.value.includes('timestamp')) {
          aVal = aVal?.toDate?.() || new Date(aVal);
          bVal = bVal?.toDate?.() || new Date(bVal);
        }

        // Handle null/undefined
        if (aVal == null) return 1;
        if (bVal == null) return -1;

        if (sortDirection.value === 'asc') {
          return aVal > bVal ? 1 : -1;
        } else {
          return aVal < bVal ? 1 : -1;
        }
      });

      return result;
    });

    // Apply limit if specified
    const displayedTrades = computed(() => {
      if (props.limit) {
        return filteredTrades.value.slice(0, props.limit);
      }
      return filteredTrades.value;
    });

    const hasActiveFilters = computed(() => {
      return !!(
        searchQuery.value ||
        statusFilter.value ||
        symbolFilter.value ||
        strategyFilter.value ||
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

    const getPnLClass = (pnl) => {
      if (!pnl) return 'neutral';
      return pnl > 0 ? 'profit' : 'loss';
    };

    // Returns the correct total PnL for display (sums all exit events)
    const getDisplayPnL = (trade) => getTradePnL(trade);

    const selectTrade = (trade) => {
      selectedTrade.value = trade;
    };

    // Determine display status — detects milestone exits from events array
    const getStatusDisplay = (trade) => {
      if (trade.status === 'PARTIAL_CLOSED') {
        const events = trade.events || [];
        const exitEvents = events.filter(e => !String(e.action || '').includes('ENTRY'));
        const hasMilestone = exitEvents.some(e => String(e.action || '').includes('MILESTONE'));
        const allMilestone = exitEvents.length > 0 && exitEvents.every(e => String(e.action || '').includes('MILESTONE'));
        if (allMilestone) return { label: 'MILESTONE', cssClass: 'milestone' };
        if (hasMilestone) return { label: 'MILESTONE+PARTIAL', cssClass: 'milestone' };
      }
      return { label: trade.status, cssClass: trade.status.toLowerCase() };
    };

    // Virtual Scrolling state and setup
    const containerRef = ref(null);
    const scrollTop = ref(0);
    const containerHeight = ref(600);
    const rowHeight = 53; // Estimated height for a single table row (padding + text + borders)
    let resizeObserver = null;

    const handleScroll = (event) => {
      if (props.limit) return;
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
      if (props.limit) return 0;
      // Subtract buffer of 10 rows for smooth scrolling
      return Math.max(0, Math.floor(scrollTop.value / rowHeight) - 10);
    });

    const endIndex = computed(() => {
      if (props.limit) return totalItems.value;
      // Add buffer of 10 rows
      return Math.min(totalItems.value, Math.ceil((scrollTop.value + containerHeight.value) / rowHeight) + 10);
    });

    const visibleTrades = computed(() => {
      if (props.limit) return displayedTrades.value;
      return displayedTrades.value.slice(startIndex.value, endIndex.value);
    });

    const paddingTop = computed(() => {
      if (props.limit) return 0;
      return startIndex.value * rowHeight;
    });

    const paddingBottom = computed(() => {
      if (props.limit) return 0;
      return (totalItems.value - endIndex.value) * rowHeight;
    });

    return {
      searchQuery,
      statusFilter,
      symbolFilter,
      strategyFilter,
      startDate,
      endDate,
      sortColumn,
      sortDirection,
      selectedTrade,
      uniqueSymbols,
      uniqueStrategies,
      filteredTrades,
      displayedTrades,
      hasActiveFilters,
      sortBy,
      clearFilters,
      getPnLClass,
      getDisplayPnL,
      getPnLPercent,
      isAllTrades,
      selectTrade,
      getStatusDisplay,
      formatCurrency,
      formatPercentage,
      formatShortDate,
      editingTrade,
      editTrade(trade) {
        editingTrade.value = trade;
      },
      onTradeUpdated() {
        editingTrade.value = null;
      },
      copyingTrade,
      copyTrade(trade) {
        // Deep clone the trade so edits don't affect the original
        copyingTrade.value = JSON.parse(JSON.stringify(trade));
      },
      onTradeCopied() {
        copyingTrade.value = null;
      },
      journal,
      TRADE_COLLECTION,
      // Virtual scroll exports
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
  width: 100%;
}

.filters-section {
  background: var(--color-bg-tertiary);
  padding: var(--spacing-xl);
  border-radius: var(--radius-lg);
  border: 1px solid var(--glass-border);
}

.filters-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacing-md);
}

.date-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacing-md);
}

.date-filter-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.date-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.date-input {
  cursor: pointer;
}

.table-container {
  overflow-x: auto;
  border-radius: var(--radius-lg);
  border: 1px solid var(--glass-border);
}

.table-container.virtual-scroll {
  max-height: 600px;
  overflow-y: auto;
  position: relative;
}

.table-container.virtual-scroll th {
  position: sticky;
  top: 0;
  background: var(--color-bg-tertiary);
  z-index: 2;
  box-shadow: inset 0 -2px 0 var(--glass-border);
}

.sortable {
  cursor: pointer;
  user-select: none;
  transition: color var(--transition-fast);
}

.sortable:hover {
  color: var(--color-primary);
}

.trade-row {
  cursor: pointer;
  transition: all var(--transition-base);
  border-left: 4px solid transparent;
}

.trade-row.profit {
  background: var(--color-profit-bg);
  border-left-color: var(--color-profit);
}
.trade-row.profit:hover {
  background: color-mix(in srgb, var(--color-profit) 20%, transparent);
}

.trade-row.loss {
  background: var(--color-loss-bg);
  border-left-color: var(--color-loss);
}
.trade-row.loss:hover {
  background: color-mix(in srgb, var(--color-loss) 20%, transparent);
}

.trade-row.neutral:hover {
  background: color-mix(in srgb, var(--color-text-primary) 5%, transparent);
}

.empty-state {
  padding: var(--spacing-2xl);
  text-align: center;
  color: var(--color-text-muted);
}

/* Modal Styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: var(--spacing-xl);
  animation: fadeIn 0.2s ease-out;
}

.modal-content {
  max-width: 680px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  position: relative;
  animation: slideIn 0.3s ease-out;
}

@media (max-width: 640px) {
  .modal-overlay {
    padding: var(--spacing-md);
  }
  .modal-content {
    max-height: 95vh;
  }
}

.modal-close {
  position: absolute;
  top: var(--spacing-md);
  right: var(--spacing-md);
  background: var(--color-bg-tertiary);
  border: 1px solid var(--glass-border);
  color: var(--color-text-primary);
  font-size: 2rem;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all var(--transition-base);
  z-index: 10;
}

.modal-close:hover {
  background: var(--color-surface-hover);
  transform: rotate(90deg);
}

.btn-icon {
  background: var(--color-bg-tertiary);
  border: 1px solid var(--glass-border);
  color: var(--color-text-primary);
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all var(--transition-base);
  font-size: 1rem;
}

.btn-icon:hover {
  background: var(--color-surface-hover);
  border-color: var(--color-primary);
  transform: scale(1.1);
}

.btn-icon.danger {
  color: var(--color-loss, var(--color-loss));
}

.btn-icon.danger:hover {
  background: var(--color-loss-bg, color-mix(in srgb, var(--color-loss) 10%, transparent));
  border-color: var(--color-loss, var(--color-loss));
}

.actions-cell {
  display: flex;
  gap: 8px;
}

.tight-col {
  width: 1%;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .table-container {
    font-size: var(--font-size-xs);
  }

  .table th,
  .table td {
    padding: var(--spacing-sm);
  }
}
</style>
