<template>
  <div v-if="!store.loggedIn" class="space-y-4">
    <h2>Checkout</h2>
    <p><router-link to="/" class="underline">Log in</router-link> first. We need to know who to blame.</p>
  </div>
  <div v-else-if="!store.bag.length && !placing" class="space-y-4" data-testid="checkout-empty">
    <h2>Checkout</h2>
    <p>Your bag is empty. <router-link to="/shop" class="underline" data-testid="checkout-shop-link">Go find something dangerous &rarr;</router-link></p>
  </div>
  <div v-else class="grid gap-8 lg:grid-cols-2 items-start" data-testid="checkout-screen">
    <div class="panel space-y-8 lg:sticky lg:top-8">
      <h2 class="mt-0">Checkout</h2>
      <div class="my-8" data-testid="checkout-pets-list">
        <h3 class="text-retro-h3-mobile mb-4">Pets in Your Bag:</h3>
        <div v-for="(pet, index) in store.bag" :key="`${pet.id}-${index}`" class="py-2 flex items-center gap-3" :data-testid="`checkout-pet-${pet.id}`">
          <img :src="pet.image" :alt="pet.name" width="40" height="40" class="w-10 h-10"/>
          <span>{{ pet.name }} - <span class="gold">@</span>{{ pet.price }}</span>
          <span v-if="pet.waiverRequired" class="badge border-retro-red text-retro-red">Waiver</span>
        </div>
      </div>
      <div data-testid="checkout-summary">
        <div class="flex justify-between my-3">
          <span>Your Gold:</span>
          <span><span class="text-retro-gold">@</span><span data-testid="checkout-current-gold">{{ store.possessions.gold }}</span></span>
        </div>
        <div class="flex justify-between my-3">
          <span>Pets:</span>
          <span data-testid="checkout-subtotal"><span class="text-retro-gold">@</span>{{ store.bagTotal }}</span>
        </div>
        <div class="flex justify-between my-3">
          <span>Shipping ({{ shippingName }}):</span>
          <span data-testid="checkout-shipping-cost"><span class="text-retro-gold">@</span>{{ shippingCost }}</span>
        </div>
        <div class="flex justify-between my-3">
          <span>Insurance ({{ insurance.name }}):</span>
          <span data-testid="checkout-insurance-cost"><span class="text-retro-gold">@</span>{{ insurance.cost }}</span>
        </div>
        <div class="flex justify-between my-3">
          <span>Total Cost:</span>
          <span data-testid="checkout-total-cost"><span class="text-retro-gold">@</span>{{ totalCost }}</span>
        </div>
        <div class="flex w-full justify-between mt-8 pt-4 border-t-2 border-white text-retro-xlarge">
          <span>Remaining Gold:</span>
          <span data-testid="checkout-remaining-gold" :class="{ 'text-retro-red': remaining < 0 }">
            <span class="text-retro-gold">@</span>{{ remaining }}
          </span>
        </div>
      </div>
    </div>

    <div class="space-y-8">
      <section class="space-y-2">
        <label for="shipping-select" class="block">Shipping method</label>
        <select id="shipping-select" v-model="shipping" name="shipping" class="w-full p-2" data-testid="shipping-select">
          <option v-for="method in shippingMethods" :key="method.method" :value="method.method">
            {{ method.name }} (@{{ method.cost }})
          </option>
        </select>
        <p class="muted">{{ shippingDescription }}</p>
      </section>

      <section class="space-y-2">
        <div>Pet insurance</div>
        <iframe
          src="/embed/insurance.html"
          title="Pet insurance from Fang &amp; Claw Mutual"
          class="w-full border-2 border-white bg-black block"
          :style="{ height: `${insuranceHeight}px` }"
          data-testid="insurance-iframe"
        ></iframe>
      </section>

      <section class="space-y-4 border-2 p-4" :class="waiverNeeded ? 'border-retro-red' : 'border-white/40'" data-testid="waiver-section">
        <h3 class="text-retro-h2 mt-0">Liability Waiver</h3>
        <p v-if="waiverNeeded" class="text-retro-red">Some of these pets require a signed waiver.</p>
        <p v-else class="muted">Optional for these pets. Recommended for your health.</p>
        <p class="muted">
          I understand that the pets are dangerous, that Dangerous Pets is not responsible for anything, and that
          there are no returns. Ever. <a href="/waiver.txt" target="_blank" class="underline" data-testid="waiver-download">Read the full waiver</a>.
        </p>
        <label class="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" v-model="waiverAccepted" name="waiverAccepted" data-testid="waiver-checkbox"/>
          I have read and accept the liability waiver
        </label>
        <label class="flex flex-col gap-1">
          <span>Signed by</span>
          <input v-model="signedBy" name="signedBy" placeholder="Your name (or an alias)" data-testid="waiver-signed-by"/>
        </label>
        <SignaturePad v-model:signed="signatureDrawn"/>
        <label class="flex flex-col gap-1">
          <span>Or upload a signed copy <span class="muted">(optional, 1 MB max)</span></span>
          <input type="file" ref="waiverFile" name="waiver" accept=".txt,.pdf,.png,.jpg,.jpeg" class="p-1" data-testid="waiver-file" @change="fileChosen"/>
        </label>
      </section>

      <div class="flex flex-col gap-3 md:flex-row md:gap-4">
        <button
          @click="confirmPurchase()"
          :disabled="placing"
          class="flex-1 p-4 text-retro-button-large cursor-pointer whitespace-nowrap bg-retro-green border-retro-green"
          data-testid="buy-pets-button"
        >
          Buy Pets
        </button>
        <button
          @click="cancelCheckout()"
          class="flex-1 p-4 text-retro-button-large cursor-pointer whitespace-nowrap bg-transparent"
          data-testid="cancel-checkout-button"
        >
          Nevermind
        </button>
      </div>
    </div>

    <div v-if="placing" class="fixed inset-0 z-[9000] bg-black/90 flex flex-col items-center justify-center gap-6 p-8 text-center" data-testid="containment-overlay" role="status">
      <img :src="store.bag[0]?.image || '/images/pocket_rex.png'" alt="" width="128" height="128" class="w-32 h-32 shake"/>
      <div class="text-retro-large text-retro-gold">{{ containmentSteps[containmentStep] }}</div>
      <div class="meter w-64"><div class="bg-retro-gold" :style="{ width: `${(containmentStep + 1) / containmentSteps.length * 100}%` }"></div></div>
    </div>
  </div>
</template>

<script>
import SignaturePad from '@/components/SignaturePad.vue';
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    SignaturePad
  },
  data() {
    return {
      store,
      shippingMethods: [{ method: 'hand_delivery', name: 'Hand Delivery', cost: 0, description: '' }],
      shipping: 'hand_delivery',
      insuranceHeight: 300,
      insurance: { plan: 'none', name: 'No Insurance', cost: 0 },
      waiverAccepted: false,
      signedBy: '',
      signatureDrawn: false,
      waiverFile: null,
      placing: false,
      containmentStep: 0,
      containmentTimer: null,
      containmentSteps: [
        'Sedating your pets...',
        'Checking the enclosures...',
        'Unlocking the vault...',
        'Counting the gold...',
        'Applying the sticker...'
      ]
    };
  },
  computed: {
    selectedShipping() {
      return this.shippingMethods.find(method => method.method === this.shipping) || this.shippingMethods[0];
    },
    shippingName() {
      return this.selectedShipping.name;
    },
    shippingCost() {
      return this.selectedShipping.cost;
    },
    shippingDescription() {
      return this.selectedShipping.description;
    },
    totalCost() {
      return store.bagTotal + this.shippingCost + this.insurance.cost;
    },
    remaining() {
      return store.possessions.gold - this.totalCost;
    },
    waiverNeeded() {
      return store.bag.some(pet => pet.waiverRequired);
    }
  },
  async created() {
    window.addEventListener('message', this.onMessage);

    if (!store.loggedIn) {
      return;
    }

    try {
      const [methods] = await Promise.all([api.checkout.shippingMethods(), store.refreshAll()]);

      this.shippingMethods = methods;
    } catch (err) {
      store.showError(errorMessageFrom(err, 'Could not load checkout.'));
    }
  },
  unmounted() {
    window.removeEventListener('message', this.onMessage);
    clearInterval(this.containmentTimer);
  },
  methods: {
    onMessage(event) {
      // The insurance widget lives in an iframe and tells us what was picked
      if (event.origin !== window.location.origin) {
        return;
      }

      if (event.data?.type === 'insurance-selected') {
        this.insurance = { plan: event.data.plan, name: event.data.name, cost: event.data.cost };
      } else if (event.data?.type === 'insurance-resize' && Number.isFinite(event.data.height)) {
        // Plus the iframe's 2px border on each side
        this.insuranceHeight = Math.min(Math.ceil(event.data.height) + 4, 800);
      }
    },
    fileChosen(event) {
      this.waiverFile = event.target.files?.[0] || null;
    },
    async confirmPurchase() {
      if (this.waiverNeeded && !this.waiverAccepted && !this.waiverFile) {
        sounds.error();
        store.showError('Please accept the liability waiver (or upload a signed copy) first.');
        return;
      }

      this.placing = true;
      this.containmentStep = 0;
      this.containmentTimer = setInterval(() => {
        this.containmentStep = Math.min(this.containmentStep + 1, this.containmentSteps.length - 1);
      }, 300);

      try {
        const options = { shipping: this.shipping, insurance: this.insurance.plan };
        const signedBy = this.signedBy || (this.signatureDrawn ? 'Signed by hand' : 'Anonymous Keeper');

        if (this.waiverFile) {
          const waiver = await api.checkout.signWaiver(signedBy, this.waiverFile);

          options.waiverId = waiver.waiverId;
        } else if (this.waiverAccepted) {
          options.waiver = { accepted: true, signedBy };
        }

        const result = await api.purchase(options);

        sounds.purchase();
        await store.refreshAll();
        this.$router.push(`/orders/${result.orderId}`);
      } catch (err) {
        sounds.error();
        store.showError(errorMessageFrom(err, 'Purchase failed!'));
        await store.refreshAll().catch(() => {});
      } finally {
        clearInterval(this.containmentTimer);
        this.placing = false;
      }
    },
    cancelCheckout() {
      this.$router.push('/shop');
    }
  }
};
</script>
