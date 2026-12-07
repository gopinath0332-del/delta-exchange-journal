// Compatibility bridge for components that have not migrated to the Pinia store.
// New code should use useJournalStore().activeCollection.
export { TRADE_COLLECTION as activeCollection } from './constants';
