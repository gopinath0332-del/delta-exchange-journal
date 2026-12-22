<template>
  <dialog ref="dialog" class="modal" :aria-label="label" @cancel.prevent="$emit('close')" @mousedown.self="$emit('close')">
    <slot />
  </dialog>
</template>

<script>
import { onDeactivated, onMounted, ref } from 'vue';

// Native dialog: the browser handles the focus trap, Escape and the backdrop
export default {
  name: 'AppModal',
  props: {
    label: { type: String, required: true },
  },
  emits: ['close'],
  setup(props, { emit }) {
    const dialog = ref(null);
    onMounted(() => dialog.value.showModal());
    // Pages are kept alive, so leaving one must not leave its dialog open behind it
    onDeactivated(() => emit('close'));
    return { dialog };
  },
};
</script>

<style scoped>
.modal {
  width: min(760px, calc(100vw - 32px));
  max-height: calc(100dvh - 48px);
  margin: auto;
  border: 0;
  border-radius: 12px;
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.modal::backdrop {
  background: rgba(5, 9, 11, 0.7);
}

@media (max-width: 640px) {
  .modal {
    width: 100vw;
    max-width: none;
    max-height: 94dvh;
    margin: auto 0 0;
    border-radius: 12px 12px 0 0;
  }
}
</style>
