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

  const trades = computed(() => allTrades.value.filter(
    trade => (trade.mode || 'LIVE').toUpperCase() === profileMode.value
  ));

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
