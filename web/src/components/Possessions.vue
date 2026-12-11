<template>
  <div id="possessions" data-testid="possessions" class="my-12 md:my-8 sm:my-6">
    <div class="mb-6">
      Your Gold:
      <div class="text-retro-large pt-2.5 md:text-retro-gold-mobile sm:text-retro-gold-mobile-sm">
        <span class="gold">@</span>
        <span data-testid="gold-amount">
          {{ gold }}
        </span>
      </div>
    </div>
    <div>
      <div class="mb-4">Your Pets:</div>
      <div v-if="pets.length" class="flex flex-wrap gap-2 mt-2" data-testid="owned-pets">
        <router-link v-for="pet in pets" :key="pet.instanceId || pet.id" to="/account" class="relative">
          <img
            :src="pet.image || `/images/${pet.id}.png`"
            :title="pet.escaped ? `${pet.nickname || pet.name} (escaped!)` : pet.nickname || pet.name"
            :alt="pet.name"
            class="w-12 h-12 aspect-square border-2 border-white bg-black hover:border-retro-gold"
            :class="{ 'opacity-30': pet.escaped }"
            :data-testid="`owned-pet-${pet.id}`"
          />
        </router-link>
      </div>
      <div v-else class="muted" data-testid="no-pets">None yet!</div>
    </div>
  </div>
</template>

<script>

export default {
  props: {
    gold: {
      type: Number,
      required: true
    },
    pets: {
      type: Array,
      required: false,
      default: () => []
    }
  }
};

</script>
