<template>
  <div class="field">
    {{ label }}
    <div class="segmented" role="group" :aria-label="label">
      <button
        v-for="side in ['buy', 'sell']"
        :key="side"
        type="button"
        :aria-pressed="modelValue === side"
        @click="$emit('update:modelValue', side)"
      >
        {{ side === 'buy' ? 'Buy' : 'Sell' }}
      </button>
    </div>
  </div>
</template>

<script>
export default {
  name: 'SideToggle',
  props: {
    modelValue: { type: String, default: '' },
    label: { type: String, required: true },
  },
  emits: ['update:modelValue'],
};
</script>

<style scoped>
.segmented button {
  height: 32px;
}
</style>
