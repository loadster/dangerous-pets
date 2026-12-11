<template>
  <div id="shop" data-testid="shop" class="flex flex-col gap-16 xl:gap-8 md:flex-row-reverse md:gap-8 sm:gap-6 w-full">
    <template v-if="!showCheckout">
      <div class="grow">
        <h2>Pets For Sale</h2>
        <div class="py-2 text-right">
          <input
            v-model="query"
            @input="refresh"
            placeholder="Search"
            data-testid="search-input"
            name="search"
            class="w-full md:w-48 px-1"
          />
        </div>
        <div class="grid grid-cols-1 border-8 border-retro-bronze xl:grid-cols-3 md:grid-cols-2" data-testid="inventory">
          <div
            v-for="pet in inventory"
            :key="pet.id"
            class="bg-black border-8 border-retro-bronze p-8 flex flex-col xl:flex-row justify-center gap-4 whitespace-nowrap items-center"
            :data-testid="`inventory-item-${pet.id}`"
          >
            <img
              :src="`/images/${pet.id}.png`"
              :title="pet.name"
              width="128"
              height="128"
              :alt="pet.name"
              class="md:self-center sm:w-24 sm:h-24"
            />
            <div>
              {{ pet.name }}<br/>
              <div>
                <span class="text-retro-gold">@</span>{{ pet.price }}<br/>
              </div>
              <button
                @click="addToBag(pet)"
                :data-testid="`add-to-bag-${pet.id}`"
                class="px-2 mt-2"
              >
                Add to Bag
              </button>
            </div>
          </div>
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
    </template>

    <template v-else>
      <div class="mx-auto border-8 border-retro-bronze p-6" data-testid="checkout-screen">
        <h2 class="mt-0">Checkout</h2>
        <div class="bg-black my-8" data-testid="checkout-summary">
          <div class="flex justify-between my-4 md:my-3">
            <span>Your Gold:</span>
            <span>
              <span class="text-retro-gold">@</span>
              <span data-testid="checkout-current-gold">
                {{ store.possessions.gold }}
              </span>
            </span>
          </div>
          <div class="flex justify-between my-4 md:my-3">
            <span>Total Cost:</span>
            <span data-testid="checkout-total-cost">
              <span class="text-retro-gold">@</span>{{ store.bagTotal }}
            </span>
          </div>
          <div class="flex w-full justify-between my-4 mt-8 pt-4 border-t-2 border-white text-retro-xlarge">
            <span>Remaining Gold:</span>
            <span data-testid="checkout-remaining-gold">
              <span class="text-retro-gold">@</span>{{ store.possessions.gold - store.bagTotal }}
            </span>
          </div>
        </div>

        <div class="my-8" data-testid="checkout-pets-list">
          <h3 class="text-retro-h3 mb-4 sm:text-retro-h3-mobile">Pets in Your Bag:</h3>
          <div
            v-for="(pet, index) in store.bag"
            :key="`${pet.id}-${index}`"
            class="py-2"
            :data-testid="`checkout-pet-${pet.id}`"
          >
            {{ pet.name }} - <span class="gold">@</span>{{ pet.price }}
          </div>
        </div>

        <div class="flex gap-4 mt-12 md:flex-col md:gap-3 md:mt-6">
          <button
            @click="confirmPurchase()"
            class="flex-1 p-4 text-retro-button-large cursor-pointer whitespace-nowrap bg-retro-green border-retro-green md:w-full md:p-3 md:text-retro-button-mobile sm:p-2.5 sm:text-retro-button-mobile-sm"
            data-testid="buy-pets-button"
          >
            Buy Pets
          </button>
          <button
            @click="cancelCheckout()"
            class="flex-1 p-4 text-retro-button-large cursor-pointer whitespace-nowrap bg-transparent md:w-full md:p-3 md:text-retro-button-mobile sm:p-2.5 sm:text-retro-button-mobile-sm"
            data-testid="cancel-checkout-button"
          >
            Nevermind
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script>
import Possessions from "@/components/Possessions.vue";
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    Possessions
  },
  data() {
    return {
      store,
      inventory: [],
      query: '',
      searchSequence: 0,
      showCheckout: false
    };
  },
  async created() {
    try {
      this.inventory = await api.inventory.list();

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

      try {
        const results = this.query ? await api.inventory.search(this.query) : await api.inventory.list();

        if (sequence === this.searchSequence) {
          this.inventory = results;
        }
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Search failed!'));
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
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Could not add that pet to your bag'));
      }
    },
    async removeFromBag(pet) {
      try {
        await api.bag.delete(pet.id);
        await store.refreshBag();
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Could not remove that pet from your bag'));
      }
    },
    checkout() {
      this.showCheckout = true;
    },
    async confirmPurchase() {
      try {
        await api.purchase();
        this.showCheckout = false;
        await store.refreshAll();
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Purchase failed!'));
      }
    },
    cancelCheckout() {
      this.showCheckout = false;
    }
  }
};
</script>
