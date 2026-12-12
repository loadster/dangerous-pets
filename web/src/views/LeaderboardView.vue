<template>
  <div class="space-y-8" data-testid="leaderboard">
    <h2>Leaderboard</h2>

    <div v-if="board?.botOfTheDay" class="panel flex flex-wrap items-center gap-6" data-testid="bot-of-the-day">
      <div class="text-retro-h1">🤖</div>
      <div>
        <div class="text-retro-gold">Bot of the Day</div>
        <div class="text-retro-large" data-testid="bot-of-the-day-handle">{{ board.botOfTheDay.handle }}</div>
        <div class="muted">{{ board.botOfTheDay.pets }} pets · danger score {{ board.botOfTheDay.dangerScore }} · @{{ board.botOfTheDay.gold }}</div>
      </div>
    </div>

    <div class="flex flex-wrap gap-2" role="tablist" aria-label="Rank by">
      <button
        v-for="option in options"
        :key="option.by"
        role="tab"
        :aria-selected="by === option.by"
        class="px-3 py-1"
        :class="{ 'border-retro-gold text-retro-gold': by === option.by }"
        :data-testid="`leaderboard-tab-${option.by}`"
        @click="load(option.by)"
      >
        {{ option.label }}
      </button>
    </div>

    <p v-if="board && !board.entries.length" class="muted" data-testid="leaderboard-empty">Nobody has bought anything yet. Be the first to make a terrible decision.</p>
    <table v-else-if="board" class="w-full text-left border-collapse">
      <thead>
        <tr class="border-b-2 border-white">
          <th class="py-2">#</th>
          <th>Keeper</th>
          <th class="text-right">Danger</th>
          <th class="text-right">Pets</th>
          <th class="text-right">Gold</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="entry in board.entries"
          :key="entry.handle"
          class="border-b-2 border-white/20"
          :class="{ 'text-retro-gold': entry.handle === board.you?.handle }"
          :data-testid="`leaderboard-row-${entry.rank}`"
        >
          <td class="py-2">{{ entry.rank }}</td>
          <td>{{ entry.handle }} <span v-if="entry.isBot" title="Self-declared robot">🤖</span></td>
          <td class="text-right">{{ entry.dangerScore }}</td>
          <td class="text-right">{{ entry.pets }}<span v-if="entry.escapedPets" class="text-retro-red" :title="`${entry.escapedPets} escaped`"> (+{{ entry.escapedPets }}!)</span></td>
          <td class="text-right">@{{ entry.gold }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="board?.you" class="muted" data-testid="your-rank">
      You are {{ board.you.handle }}{{ board.you.rank ? `, ranked #${board.you.rank} of ${board.keepers}` : ', not ranked yet' }}.
    </p>
  </div>
</template>

<script>
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  data() {
    return {
      board: null,
      by: 'danger',
      options: [
        { by: 'danger', label: 'Most Dangerous' },
        { by: 'pets', label: 'Most Pets' },
        { by: 'gold', label: 'Richest' }
      ]
    };
  },
  created() {
    this.load('danger');
  },
  methods: {
    async load(by) {
      this.by = by;

      try {
        this.board = await api.leaderboard(by, 20);
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Could not load the leaderboard.'));
      }
    }
  }
};
</script>
