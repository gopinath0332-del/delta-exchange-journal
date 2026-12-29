import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { subscribeToTrades } from '../firebase/tradeService';
import { TRADE_COLLECTION } from '../firebase/constants';

export const useJournalStore = defineStore('journal', () => {
  const profileMode = ref(localStorage.getItem('journal.profileMode') || 'LIVE');
  const activeCollection = ref(localStorage.getItem('journal.activeCollection') || TRADE_COLLECTION);
  const allTrades = ref([]);
  const loading = ref(true);
  const error = ref('');
  const routeScrollPositions = ref({});
  let unsubscribe = null;

  // Every strategy on the Live or Paper account, for figures that belong to the whole account
  const accountTrades = computed(() => allTrades.value.filter(
    trade => (trade.mode || 'LIVE').toUpperCase() === profileMode.value
  ));

  const strategies = computed(() =>
    [...new Set(accountTrades.value.map((trade) => trade.strategy_name))].filter(Boolean).sort()
  );
  // Reads as all strategies ('') while the picked one has no trades in this account or collection
  const pickedStrategy = ref(localStorage.getItem('journal.strategy') || '');
  const strategy = computed({
    get: () => (strategies.value.includes(pickedStrategy.value) ? pickedStrategy.value : ''),
    set: (name) => {
      pickedStrategy.value = name;
      localStorage.setItem('journal.strategy', name);
    },
  });

  const trades = computed(() => (strategy.value
    ? accountTrades.value.filter((trade) => trade.strategy_name === strategy.value)
    : accountTrades.value));

  const setProfileMode = (mode) => {
    profileMode.value = mode.toUpperCase();
    localStorage.setItem('journal.profileMode', profileMode.value);
  };

  const setActiveCollection = (collectionName) => {
    activeCollection.value = collectionName;
    localStorage.setItem('journal.activeCollection', collectionName);
  };

  const startSubscription = () => {
    if (unsubscribe) unsubscribe();
    loading.value = true;
    error.value = '';

    unsubscribe = subscribeToTrades(activeCollection.value, (nextTrades) => {
      allTrades.value = nextTrades;
      loading.value = false;
    });
  };

  watch(activeCollection, startSubscription);

  const saveScrollPosition = (path, position) => {
    routeScrollPositions.value[path] = position;
  };

  const stopSubscription = () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };

  return {
    profileMode,
    activeCollection,
    allTrades,
    accountTrades,
    strategies,
    strategy,
    trades,
    loading,
    error,
    routeScrollPositions,
    setProfileMode,
    setActiveCollection,
    startSubscription,
    stopSubscription,
    saveScrollPosition,
  };
});
