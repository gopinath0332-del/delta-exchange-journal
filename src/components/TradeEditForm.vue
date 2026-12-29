<template>
  <form class="trade-form" novalidate @submit.prevent="handleSubmit">
    <header class="form-head">
      <div>
        <h1>{{ copyMode ? 'Copy' : 'Edit' }} {{ trade.symbol }} trade</h1>
        <p class="small">{{ copyMode ? 'Change what you need, then save it as a new trade' : 'Changes are saved to your journal' }}</p>
      </div>
      <button type="button" class="btn btn-icon btn-lg" aria-label="Close" @click="$emit('cancel')"><AppIcon name="close" /></button>
    </header>

    <fieldset>
      <legend>Trade</legend>
      <label class="field">Symbol<input v-model="formData.symbol" type="text" class="input" required placeholder="e.g. BTCUSD" /></label>
      <label class="field">Strategy<input v-model="formData.strategy_name" type="text" class="input" list="strategy-names" placeholder="e.g. donchian_channel" /></label>
      <datalist id="strategy-names"><option v-for="name in journal.strategies" :key="name" :value="name"></option></datalist>
      <label class="field">
        Status
        <select v-model="formData.status" class="select">
          <option value="OPEN">Open</option>
          <option value="PARTIAL_CLOSED">Partial</option>
          <option value="CLOSED">Closed</option>
        </select>
      </label>
      <label class="field">
        Mode
        <!-- stored in either case; only a change rewrites it -->
        <select :value="String(formData.mode || '').toUpperCase()" class="select" @change="formData.mode = $event.target.value">
          <option value="LIVE">Live</option>
          <option value="PAPER">Paper</option>
        </select>
      </label>
    </fieldset>

    <fieldset>
      <legend>Entry</legend>
      <label class="field">Date (IST)<input v-model="entryDateStr" type="datetime-local" class="input" required /></label>
      <label class="field">Price<input v-model.number="formData.entry_price" type="number" step="any" class="input" required /></label>
      <SideToggle v-model="formData.entry_side" label="Entry side" />
      <label class="field">Leverage<input v-model.number="formData.leverage" type="number" step="1" class="input" /></label>
    </fieldset>

    <fieldset>
      <legend>Exit</legend>
      <label class="field">Price<input v-model.number="formData.exit_price" type="number" step="any" class="input" /></label>
      <SideToggle v-model="formData.exit_side" label="Exit side" />
    </fieldset>

    <fieldset class="three">
      <legend>Result</legend>
      <label class="field">PnL ($)<input v-model.number="formData.pnl" type="number" step="any" class="input" /></label>
      <label class="field">R multiple<input v-model.number="formData.r_multiple" type="number" step="any" class="input" /></label>
      <label class="field">Days held<input v-model.number="formData.days_held" type="number" step="any" class="input" /></label>
    </fieldset>

    <section class="events">
      <div class="panel-head">
        <div>
          <h2>Events</h2>
          <p class="small">Partial and milestone exits. When present, their PnL replaces the total above.</p>
        </div>
        <button type="button" class="btn" @click="addEvent">Add event</button>
      </div>

      <div v-for="(event, idx) in events" :key="event.tempId" class="event">
        <div class="panel-head">
          <h3>{{ idx + 1 }}. {{ formatAction(event.action) }}</h3>
          <button type="button" class="link-btn loss" :aria-label="`Remove event ${idx + 1}`" @click="removeEvent(idx)">Remove</button>
        </div>
        <div class="event-fields">
          <label class="field">
            Action
            <select v-model="event.action" class="select">
              <option value="ENTRY_LONG">Entry long</option>
              <option value="ENTRY_SHORT">Entry short</option>
              <option value="EXIT_LONG">Exit long (full)</option>
              <option value="EXIT_SHORT">Exit short (full)</option>
              <option value="EXIT_LONG_PARTIAL">Exit long (partial)</option>
              <option value="EXIT_SHORT_PARTIAL">Exit short (partial)</option>
              <option value="PARTIAL_EXIT">Partial exit</option>
              <option value="MILESTONE_EXIT">Milestone exit</option>
            </select>
          </label>
          <SideToggle v-model="event.side" label="Side" />
          <label class="field">Price<input v-model.number="event.price" type="number" step="any" class="input" /></label>
          <label class="field">Order size<input v-model.number="event.order_size" type="number" step="any" class="input" /></label>
          <label class="field">PnL ($)<input v-model.number="event.pnl" type="number" step="any" class="input" /></label>
          <label class="field">
            Time (IST)
            <input
              :value="formatEventTimestamp(event.timestamp)"
              type="datetime-local"
              class="input"
              @change="updateEventTimestamp(idx, $event.target.value)"
            />
          </label>
          <label class="field wide">Reason<input v-model="event.reason" type="text" class="input" placeholder="e.g. Milestone 1 hit, took 50% profit" /></label>
        </div>
      </div>
    </section>

    <footer class="form-actions">
      <button v-if="!copyMode" type="button" class="btn btn-lg btn-danger" :disabled="loading" @click="handleDelete">Delete trade</button>
      <button type="button" class="btn btn-lg cancel" @click="$emit('cancel')">Cancel</button>
      <button type="submit" class="btn btn-lg btn-primary" :disabled="loading">
        {{ loading ? 'Saving…' : copyMode ? 'Create trade' : 'Save changes' }}
      </button>
    </footer>
  </form>
</template>

<script>
import { ref, onMounted } from 'vue';
import AppIcon from './AppIcon.vue';
import SideToggle from './SideToggle.vue';
import { updateTrade, deleteTrade, createTrade } from '../firebase/tradeService';
import { useJournalStore } from '../stores/journal';
import { fromISTInput, istParts } from '../utils/calculations';

export default {
  name: 'TradeEditForm',
  components: { AppIcon, SideToggle },
  props: {
    trade: {
      type: Object,
      required: true,
    },
    copyMode: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['updated', 'cancel'],
  setup(props, { emit }) {
    const journal = useJournalStore();
    const formData = ref({ ...props.trade });
    const loading = ref(false);
    const entryDateStr = ref('');
    const events = ref([]);

    onMounted(() => {
      // Format entry timestamp for datetime-local input
      if (props.trade.entry_timestamp) {
        const date = props.trade.entry_timestamp.toDate?.() || new Date(props.trade.entry_timestamp);
        entryDateStr.value = toLocalDateTimeString(date);
      }

      // Deep-clone events array, converting Firestore Timestamps to strings
      const rawEvents = props.trade.events || [];
      events.value = rawEvents.map((e, index) => ({
        ...e,
        tempId: `${Date.now()}-${index}-${Math.random()}`,
        timestamp: e.timestamp
          ? (e.timestamp.toDate?.() || new Date(e.timestamp))
          : null,
      }));
    });

    const toLocalDateTimeString = (date) => istParts(date)?.input ?? '';

    const formatEventTimestamp = (ts) => {
      if (!ts) return '';
      const date = ts instanceof Date ? ts : new Date(ts);
      return toLocalDateTimeString(date);
    };

    const updateEventTimestamp = (idx, value) => {
      events.value[idx].timestamp = value ? fromISTInput(value) : null;
    };

    const formatAction = (action) => {
      const text = (action || 'Event').replace(/_/g, ' ').toLowerCase();
      return text[0].toUpperCase() + text.slice(1);
    };

    const addEvent = () => {
      events.value.push({
        tempId: `${Date.now()}-${Math.random()}`,
        action: 'PARTIAL_EXIT',
        side: 'sell',
        price: null,
        order_size: null,
        pnl: null,
        reason: '',
        timestamp: new Date(),
      });
    };

    const removeEvent = (idx) => {
      events.value.splice(idx, 1);
    };

    const handleSubmit = async () => {
      // Validate required fields manually since we use 'novalidate' on the form to avoid browser focusing issues
      if (!formData.value.symbol) {
        alert('Symbol is required');
        return;
      }
      if (!entryDateStr.value) {
        alert('Entry Date is required');
        return;
      }
      if (formData.value.entry_price === null || formData.value.entry_price === undefined || formData.value.entry_price === '') {
        alert('Entry Price is required');
        return;
      }

      loading.value = true;
      try {
        // Serialize events: convert Date objects back to ISO strings for Firestore
        const serializedEvents = events.value.map(e => {
          const evt = { ...e };
          // Remove client-only tempId before serializing
          delete evt.tempId;
          if (evt.timestamp instanceof Date) {
            evt.timestamp = evt.timestamp.toISOString();
          }
          // Remove null/empty fields
          return Object.fromEntries(Object.entries(evt).filter(([, v]) => v !== null && v !== '' && v !== undefined));
        });

        const updatedData = {
          ...formData.value,
          entry_timestamp: fromISTInput(entryDateStr.value).toISOString(),
          events: serializedEvents,
        };

        let result;
        if (props.copyMode) {
          result = await createTrade(journal.activeCollection, updatedData);
        } else {
          result = await updateTrade(journal.activeCollection, props.trade.id, updatedData);
        }
        if (result.success) {
          emit('updated');
        } else {
          alert(`Failed to ${props.copyMode ? 'create' : 'update'} trade: ` + result.error?.message);
        }
      } catch (error) {
        console.error('Error in handleSubmit:', error);
        alert('An unexpected error occurred');
      } finally {
        loading.value = false;
      }
    };

    return {
      journal,
      formData,
      entryDateStr,
      loading,
      events,
      handleSubmit,
      async handleDelete() {
        if (confirm(`Are you sure you want to delete the trade for ${props.trade.symbol}? This cannot be undone.`)) {
          loading.value = true;
          try {
            const result = await deleteTrade(journal.activeCollection, props.trade.id);
            if (result.success) {
              emit('updated');
            } else {
              alert('Failed to delete trade: ' + (result.error?.message || result.error));
            }
          } catch (error) {
            console.error('Error in handleDelete:', error);
            alert('An unexpected error occurred');
          } finally {
            loading.value = false;
          }
        }
      },
      formatAction,
      formatEventTimestamp,
      updateEventTimestamp,
      addEvent,
      removeEvent,
    };
  },
};
</script>

<style scoped>
.trade-form {
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding: 28px;
}

.form-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.form-head h1 {
  font-size: var(--font-size-2xl);
}

fieldset,
.event-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  border: 0;
}

.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

legend {
  margin-bottom: 12px;
  font-size: var(--font-size-lg);
  font-weight: 600;
}

.events {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.event {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-panel);
}

.wide {
  grid-column: 1 / -1;
}

.form-actions {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  margin: 0 -28px -28px;
  padding: 16px 28px;
  background: var(--color-bg-secondary);
  border-top: 1px solid var(--color-border);
}

.cancel {
  margin-left: auto;
}

@media (max-width: 640px) {
  .trade-form {
    padding: 20px 16px;
  }

  fieldset,
  .event-fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .form-actions {
    margin: 0 -16px -20px;
    padding: 12px 16px;
  }

  .form-actions .btn {
    padding: 0 12px;
  }
}
</style>
