<template>
  <div
    class="bg-black border-8 border-retro-bronze p-6 flex flex-col xl:flex-row justify-center gap-4 items-center"
    :class="{ 'opacity-60': !pet.available }"
    :data-testid="`inventory-item-${pet.id}`"
  >
    <router-link :to="`/pets/${pet.id}`" :data-testid="`pet-link-${pet.id}`" class="shrink-0">
      <img
        :src="pet.image"
        :title="pet.name"
        width="128"
        height="128"
        :alt="pet.name"
        loading="lazy"
        class="md:self-center w-24 h-24 sm:w-32 sm:h-32"
      />
    </router-link>
    <div class="text-center xl:text-left">
      <router-link :to="`/pets/${pet.id}`" class="no-underline hover:text-retro-gold">{{ pet.name }}</router-link><br/>
      <DangerMeter :danger="pet.danger"/>
      <div>
        <span class="text-retro-gold">@</span>{{ pet.price }}
        <span v-if="pet.listPrice" class="muted line-through ml-1">@{{ pet.listPrice }}</span>
      </div>
      <div v-if="pet.flashSale" class="badge border-retro-gold text-retro-gold my-1" data-testid="flash-sale-badge">
        {{ pet.flashSaleActive ? `Flash sale! ${pet.stock} left` : 'Flash sale only' }}
      </div>
      <div v-else-if="pet.limited" class="badge my-1" :class="pet.stock > 0 ? 'border-retro-gold text-retro-gold' : 'border-retro-red text-retro-red'" :data-testid="`stock-badge-${pet.id}`">
        {{ pet.stock > 0 ? `Only ${pet.stock} left!` : 'Sold out' }}
      </div>
      <div>
        <button
          @click="$emit('add', pet)"
          :disabled="!pet.available"
          :data-testid="`add-to-bag-${pet.id}`"
          class="px-2 mt-2"
        >
          Add to Bag
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import DangerMeter from '@/components/DangerMeter.vue';

export default {
  components: {
    DangerMeter
  },
  props: {
    pet: {
      type: Object,
      required: true
    }
  },
  emits: ['add']
};
</script>
