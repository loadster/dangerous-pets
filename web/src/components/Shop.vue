<template>
  <div id="shop" data-testid="shop" class="flex flex-col gap-16 xl:gap-8 md:flex-row-reverse md:gap-8 sm:gap-6 w-full">
    <div class="grow space-y-4">
      <h2>Pets For Sale</h2>
      <FlashSaleBanner/>
      <div class="flex flex-wrap items-end justify-end gap-4 py-2">
        <label class="flex flex-col">
          <span class="muted">Type</span>
          <select v-model="type" @change="refresh" name="type" data-testid="type-filter" class="px-1">
            <option value="">All types</option>
            <option v-for="t in types" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <label class="flex flex-col">
          <span class="muted">Sort by</span>
          <select v-model="sort" @change="refresh" name="sort" data-testid="sort-select" class="px-1">
            <option value="">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="danger_desc">Most dangerous</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label class="flex flex-col grow md:grow-0">
          <span class="muted">Search</span>
          <input
            v-model="query"
            @input="refresh"
            placeholder="Search"
            data-testid="search-input"
            name="search"
            type="search"
            class="w-full md:w-48 px-1"
          />
        </label>
      </div>
      <div v-if="searching" class="muted" data-testid="search-spinner">Rummaging through the cages...</div>
      <div class="grid grid-cols-1 border-8 border-retro-bronze xl:grid-cols-3 md:grid-cols-2" data-testid="inventory">
        <PetCard v-for="pet in inventory" :key="pet.id" :pet="pet" @add="addToBag"/>
      </div>
      <div v-if="!inventory.length && !searching" class="muted" data-testid="no-results">
        No pets match that. They may be hiding.
      </div>
    </div>
    <div v-if="store.loggedIn" class="flex flex-col justify-between min-w-[240px] md:order-[-1]">
      <div>
        <h2>Your Bag</h2>
        <div class="my-16 xl:my-8 md:my-6 md:w-full space-y-4" data-testid="bag">
          <div
            v-for="(pet, index) in store.bag"
            :key="`${pet.id}-${index}`"
            :data-testid="`bag-item-${pet.id}`"
          >
            <div>
              {{ pet.name }} - <span class="text-retro-gold">@</span>{{ pet.price }}
            </div>
            <button
              @click="removeFromBag(pet)"
              :data-testid="`remove-from-bag-${pet.id}`"
              class="px-1"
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

      if (store.loggedIn) {
        await store.refreshAll();
      }
    } catch (error) {
      store.showError(errorMessageFrom(error, 'The pets are hiding. Try again in a moment.'));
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
