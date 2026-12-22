import { defineStore } from 'pinia';

export const useTradeFiltersStore = defineStore('tradeFilters', {
  state: () => ({
    search: '',
    status: '',
    symbol: '',
    strategy: '',
    startDate: '',
    endDate: '',
    sortColumn: 'entry_timestamp',
    sortDirection: 'desc',
  }),
  actions: {
    applyQuery(query) {
      this.search = typeof query.search === 'string' ? query.search : '';
      this.status = typeof query.status === 'string' ? query.status : '';
      this.symbol = typeof query.symbol === 'string' ? query.symbol : '';
      this.strategy = typeof query.strategy === 'string' ? query.strategy : '';
      this.startDate = typeof query.from === 'string' ? query.from : '';
      this.endDate = typeof query.to === 'string' ? query.to : '';
      this.sortColumn = typeof query.sort === 'string' ? query.sort : 'entry_timestamp';
      this.sortDirection = query.order === 'asc' ? 'asc' : 'desc';
    },
    // Leaves the status tab and the sort order alone
    clear() {
      this.search = '';
      this.symbol = '';
      this.strategy = '';
      this.startDate = '';
      this.endDate = '';
    },
  },
});
