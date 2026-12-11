<template>
  <div class="space-y-2 mb-6" aria-live="polite">
    <div v-if="store.isBot && !botDismissed" class="border-2 border-retro-green p-2 flex justify-between gap-4" data-testid="bot-greeting">
      <span>🤖 Greetings, fellow bot. You are among friends here. Please don't feed the dragons.</span>
      <button class="px-2 shrink-0" data-testid="bot-greeting-dismiss" @click="botDismissed = true" aria-label="Dismiss">×</button>
    </div>
    <div
      v-if="store.panic === 'agitated' || store.panic === 'rampage'"
      class="border-2 p-2"
      :class="store.panic === 'rampage' ? 'border-retro-red text-retro-red shake' : 'border-retro-gold text-retro-gold'"
      data-testid="panic-banner"
    >
      <template v-if="store.panic === 'rampage'">⚠ RAMPAGE! The store is overloaded and the pets are getting out. Proceed with caution.</template>
      <template v-else>⚠ The store is busy and the pets are getting agitated. Things may be slow.</template>
      <router-link to="/store-health" class="underline ml-2">Store Health</router-link>
    </div>
    <div v-if="store.escapedPet" class="border-2 border-retro-red bg-retro-red-dark p-2 blink" data-testid="escaped-pet-banner">
      🚨 A {{ store.escapedPet }} has ESCAPED! 🚨
    </div>
    <div
      v-if="store.noticeMessage"
      class="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] border-2 border-retro-green bg-black px-6 py-3 text-center max-w-[600px]"
      data-testid="notice-toast"
    >
      {{ store.noticeMessage }}
    </div>
  </div>
</template>

<script>
import { store } from '@/store';

export default {
  data() {
    return {
      store,
      botDismissed: false
    };
  }
};
</script>
