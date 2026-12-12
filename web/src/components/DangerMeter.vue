<template>
  <span
    class="relative inline-block cursor-help"
    data-testid="danger-meter"
    :aria-label="`Danger ${danger} out of 10`"
    tabindex="0"
    @mouseenter="open = true"
    @mouseleave="open = false"
    @focus="open = true"
    @blur="open = false"
  >
    <span class="text-retro-red" aria-hidden="true">{{ '☠'.repeat(skulls) }}</span><span class="opacity-30" aria-hidden="true">{{ '☠'.repeat(5 - skulls) }}</span>
    <span
      v-if="open"
      role="tooltip"
      data-testid="danger-tooltip"
      class="absolute z-20 left-0 top-full mt-1 w-64 border-2 border-retro-red bg-black p-2 text-left whitespace-normal"
    >
      <span class="text-retro-red">Danger {{ danger }}/10:</span> {{ label }}
    </span>
  </span>
</template>

<script>
const LABELS = [
  'Mostly harmless. Mostly.',
  'Mostly harmless. Mostly.',
  'Will nibble.',
  'Bites, but apologizes.',
  'Bites, and does not apologize.',
  'Keep a first aid kit handy.',
  'Keep two first aid kits handy.',
  'Professional handlers only.',
  'Professional handlers, and their lawyers.',
  'Extinction-level event, in a cute package.',
  'Do not. Just do not.'
];

export default {
  props: {
    danger: {
      type: Number,
      required: true
    }
  },
  data() {
    return {
      open: false
    };
  },
  computed: {
    skulls() {
      return Math.max(1, Math.min(5, Math.round(this.danger / 2)));
    },
    label() {
      return LABELS[Math.max(0, Math.min(10, this.danger))];
    }
  }
};
</script>
