<template>
  <div class="space-y-8" data-testid="quests">
    <div>
      <h2>Quests</h2>
      <p class="muted">Low on gold? Do some odd jobs around the store. Quests take a few seconds, and some of them go badly.</p>
    </div>

    <div v-if="active" class="panel space-y-4" data-testid="active-quest">
      <div class="flex justify-between flex-wrap gap-2">
        <span class="text-retro-gold">{{ active.name }}</span>
        <span data-testid="quest-status">{{ statusLabel(active.status) }}</span>
      </div>
      <div class="meter"><div :class="active.status === 'failed' ? 'bg-retro-red' : 'bg-retro-gold'" :style="{ width: `${active.progress}%` }" data-testid="quest-progress"></div></div>
      <p v-if="active.outcome" :class="active.status === 'failed' ? 'text-retro-red' : 'text-retro-gold'" data-testid="quest-outcome">{{ active.outcome }}</p>
      <button v-if="finished" class="px-4 py-1" data-testid="quest-done" @click="active = null">Nice</button>
    </div>

    <p v-if="!store.loggedIn" class="muted"><router-link to="/" class="underline">Log in</router-link> to take on a quest.</p>

    <div class="grid gap-4 md:grid-cols-2 md:auto-rows-fr">
      <div v-for="quest in quests" :key="quest.type" class="border-2 border-white/40 p-4 flex flex-col gap-2" :data-testid="`quest-${quest.type}`">
        <div class="flex justify-between gap-2">
          <span class="text-retro-gold">{{ quest.name }}</span>
          <span><span class="text-retro-gold">@</span>{{ quest.reward }}</span>
        </div>
        <p class="muted my-0">{{ quest.description }}</p>
        <div class="flex justify-between items-center mt-auto">
          <span>Risk: <span :class="{ 'text-retro-red': quest.risk === 'high' }">{{ quest.risk }}</span> · {{ quest.durationMs / 1000 }}s</span>
          <button class="px-2" :disabled="!store.loggedIn || (active && !finished)" :data-testid="`start-quest-${quest.type}`" @click="start(quest)">Start</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

export default {
  data() {
    return {
      store,
      quests: [],
      active: null,
      pollTimer: null
    };
  },
  computed: {
    finished() {
      return this.active && (this.active.status === 'succeeded' || this.active.status === 'failed');
    }
  },
  async created() {
    try {
      const result = await api.quests.list();

      this.quests = result.available;

      if (result.active) {
        this.active = result.active;
        this.poll();
      }
    } catch (err) {
      store.showError(errorMessageFrom(err, 'Could not load quests.'));
    }
  },
  unmounted() {
    clearTimeout(this.pollTimer);
  },
  methods: {
    statusLabel(status) {
      return { pending: 'Getting ready...', in_progress: 'In progress...', succeeded: 'Succeeded!', failed: 'Failed!' }[status] || status;
    },
    async start(quest) {
      try {
        this.active = await api.quests.start(quest.type);
        this.poll();
      } catch (err) {
        sounds.error();
        store.showError(errorMessageFrom(err, 'You could not start that quest.'));
      }
    },
    poll() {
      clearTimeout(this.pollTimer);

      // Polling once a second, the way an API client would wait on a 202 Accepted job
      this.pollTimer = setTimeout(async () => {
        try {
          this.active = await api.quests.get(this.active.id);

          if (this.finished) {
            if (this.active.status === 'succeeded') {
              sounds.coin();
            } else {
              sounds.error();
            }

            await store.refreshPossessions();
          } else {
            this.poll();
          }
        } catch (err) {
          store.showError(errorMessageFrom(err, 'Lost track of your quest.'));
        }
      }, 1000);
    }
  }
};
</script>
