<template>
  <section class="panel">
    <h2>Months</h2>
    <p v-if="!months.length" class="empty-state">No closed trades this year</p>
    <div v-else class="table-scroll">
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th v-for="heading in ['Trades', 'PnL', 'Win rate', 'Average', 'R:R', 'Funding', 'Fees', 'Won / lost']" :key="heading" scope="col" class="num">
              {{ heading }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="month in months" :key="month.month">
            <th scope="row">{{ month.month.slice(0, 3) }}</th>
            <td class="num">{{ month.tradeCount }}</td>
            <td class="num" :class="pnlClass(month.pnl)">{{ formatCurrency(month.pnl) }}</td>
            <td class="num">{{ formatPercentage(month.winRate, 1) }}</td>
            <td class="num" :class="pnlClass(month.avgPnL)">{{ formatCurrency(month.avgPnL) }}</td>
            <td class="num">{{ formatRatio(month.rrRatio) }}</td>
            <td class="num">{{ formatSignedCurrency(month.funding) }}</td>
            <td class="num">{{ formatCurrency(-month.fees) }}</td>
            <td class="num">{{ month.wins }} / {{ month.losses }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script>
import { computed } from 'vue';
import { formatCurrency, formatPercentage, formatRatio, formatSignedCurrency, pnlClass } from '../utils/formatters';

export default {
  name: 'MonthlyBreakdownCard',
  props: {
    data: { type: Array, required: true },
  },
  setup(props) {
    const months = computed(() => props.data.filter((m) => m.tradeCount > 0).reverse());
    return { months, formatCurrency, formatPercentage, formatRatio, formatSignedCurrency, pnlClass };
  },
};
</script>
