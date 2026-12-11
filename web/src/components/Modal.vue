<template>
  <div
    v-if="open"
    class="fixed inset-0 z-[9000] flex items-center justify-center bg-black/80 p-4"
    data-testid="modal-backdrop"
    @click.self="$emit('cancel')"
    @keydown.esc="$emit('cancel')"
  >
    <div
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`${testid}-title`"
      class="panel max-w-md w-full space-y-6"
      :data-testid="testid"
    >
      <h2 :id="`${testid}-title`" class="mt-0">{{ title }}</h2>
      <div><slot/></div>
      <div class="flex gap-4">
        <button ref="confirm" class="flex-1 p-2" :class="danger ? 'btn-danger' : 'btn-go'" :data-testid="`${testid}-confirm`" @click="$emit('confirm')">
          {{ confirmLabel }}
        </button>
        <button class="flex-1 p-2" :data-testid="`${testid}-cancel`" @click="$emit('cancel')">
          {{ cancelLabel }}
        </button>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, required: true },
    confirmLabel: { type: String, default: 'OK' },
    cancelLabel: { type: String, default: 'Cancel' },
    danger: { type: Boolean, default: false },
    testid: { type: String, default: 'modal' }
  },
  emits: ['confirm', 'cancel'],
  watch: {
    open(value) {
      if (value) {
        this.$nextTick(() => this.$refs.confirm?.focus());
      }
    }
  }
};
</script>
