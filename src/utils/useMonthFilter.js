import { computed, ref } from 'vue';
import { getTradeDate, istParts } from './calculations';

const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'long' })
);
const monthOf = (trade) => istParts(getTradeDate(trade))?.month;

/**
 * Month picker over one year's trades. `month` is 0-11, or 'all' for the whole year;
 * a picked month that has no trades (after a year or account switch) falls back to `fallback`.
 */
export function useMonthFilter(getTrades, fallback = 'all') {
  const picked = ref(null);
  const months = computed(() =>
    [...new Set(getTrades().map(monthOf))]
      .filter((month) => month !== undefined)
      .sort((a, b) => a - b)
      .map((value) => ({ value, label: MONTH_NAMES[value] }))
  );
  const month = computed({
    get: () => {
      if (picked.value === 'all' || months.value.some((m) => m.value === picked.value)) return picked.value;
      return fallback === 'latest' ? months.value.at(-1)?.value ?? 'all' : fallback;
    },
    set: (value) => { picked.value = value; },
  });
  const monthTrades = computed(() =>
    month.value === 'all' ? getTrades() : getTrades().filter((trade) => monthOf(trade) === month.value)
  );
  return { month, months, monthTrades };
}
