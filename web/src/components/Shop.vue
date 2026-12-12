<template>
  <div id="shop" data-testid="shop" class="flex flex-col gap-6 lg:flex-row-reverse lg:gap-8 w-full">
    <div class="grow min-w-0 space-y-4">
      <h2>Pets For Sale</h2>
      <FlashSaleBanner/>
      <div class="grid grid-cols-2 md:grid-cols-3 gap-4 py-2">
        <label class="flex flex-col">
          <span class="muted">Type</span>
          <select v-model="type" @change="refresh" name="type" data-testid="type-filter" class="w-full">
            <option value="">All types</option>
            <option v-for="t in types" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label class="flex flex-col">
          <span class="muted">Sort by</span>
          <select v-model="sort" @change="refresh" name="sort" data-testid="sort-select" class="w-full">
            <option value="">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="danger_desc">Most dangerous</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label class="flex flex-col col-span-2 md:col-span-1">
          <span class="muted">Search</span>
          <input
            v-model="query"
            @input="refresh"
            placeholder="Search"
            data-testid="search-input"
            name="search"
            type="search"
            class="w-full"
          />
        </label>
      </div>
      <div v-if="searching" class="muted" data-testid="search-spinner">Rummaging through the cages...</div>
      <div v-if="!loaded" class="muted" data-testid="inventory-loading">Rounding up the pets...</div>
      <div v-else-if="inventory.length" class="grid grid-cols-2 lg:grid-cols-3 border-4 sm:border-8 border-retro-bronze" data-testid="inventory">
        <PetCard v-for="pet in inventory" :key="pet.id" :pet="pet" @add="addToBag"/>
      </div>
      <div v-else-if="!searching" class="muted" data-testid="no-results">
        No pets match that. They may be hiding.
      </div>
    </div>
    <div v-if="store.loggedIn" class="flex flex-col gap-8 lg:w-64 shrink-0 lg:order-[-1]">
      <div>
        <h2>Your Bag</h2>
        <div class="my-6 space-y-4" data-testid="bag">
          <div
            v-for="(pet, index) in store.bag"
            :key="`${pet.id}-${index}`"
            :data-testid="`bag-item-${pet.id}`"
            class="flex items-center gap-3"
          >
            <img :src="pet.image" alt="" width="32" height="32" class="w-8 h-8 shrink-0"/>
            <div class="grow leading-tight">
              {{ pet.name }}<br/><span class="text-retro-gold">@</span>{{ pet.price }}
            </div>
            <button
              @click="removeFromBag(pet)"
              :data-testid="`remove-from-bag-${pet.id}`"
              :aria-label="`Remove ${pet.name}`"
              class="px-2 shrink-0"
            >
              Remove
            </button>
          </div>
        </div>
        <div class="md:w-full" v-if="store.bag.length">
          <button @click="checkout()" data-testid="checkout-button" class="block w-full p-2">
            Checkout
          </button>
        </div>
        <div v-else class="muted" data-testid="bag-empty">
          Nothing is in your bag.
        </div>
      </div>

      <Possessions :gold="store.possessions.gold" :pets="store.possessions.items"/>
    </div>
  </div>
</template>

<script>
import FlashSaleBanner from '@/components/FlashSaleBanner.vue';
import PetCard from '@/components/PetCard.vue';
import Possessions from '@/components/Possessions.vue';
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    FlashSaleBanner,
    PetCard,
    Possessions
  },
  data() {
    return {
      store,
      inventory: [],
      loaded: false,
      types: [],
      query: '',
      type: '',
      sort: '',
      searching: false,
      searchSequence: 0
    };
  },
  async created() {
    try {
      [this.inventory, this.types] = await Promise.all([api.inventory.list(), api.inventory.types()]);
      this.loaded = true;

      if (store.loggedIn) {
        await store.refreshAll();
      }
    } catch (error) {
      store.showError(errorMessageFrom(error, 'The pets are hiding. Try again in a moment.'));
    } finally {
      this.loaded = true;
    }
  },
  methods: {
    async refresh() {
      // Searches fire on every keystroke, so ignore any response that arrives after a newer one was sent
      const sequence = ++this.searchSequence;
      const params = {};

      if (this.type) {
        params.type = this.type;
      }

      if (this.sort) {
        params.sort = this.sort;
      }

      this.searching = !!this.query;

      try {
        const results = this.query ? await api.inventory.search(this.query, params) : await api.inventory.list(params);

        if (sequence === this.searchSequence) {
          this.inventory = results;
          this.loaded = true;
        }
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Search failed!'));
      } finally {
        if (sequence === this.searchSequence) {
          this.searching = false;
        }
      }
    },
    async addToBag(item) {
      if (!store.loggedIn) {
        store.showError('Register or log in before you take one home!');
        this.$router.push('/');
        return;
      }

      try {
        await api.bag.add(item.id);
        await store.refreshBag();
        sounds.add();
      } catch (error) {
        sounds.error();
        store.showError(errorMessageFrom(error, 'Could not add that pet to your bag'));
      }
    },
    async removeFromBag(pet) {
      try {
        await api.bag.delete(pet.id);
        await store.refreshBag();
        sounds.remove();
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Could not remove that pet from your bag'));
      }
    },
    checkout() {
      this.$router.push('/checkout');
    }
  }
};
</script>
