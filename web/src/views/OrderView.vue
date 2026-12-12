<template>
  <div v-if="order" class="grid gap-8 lg:grid-cols-[2fr_1fr] items-start" data-testid="order-receipt">
    <div class="panel space-y-6">
      <p class="text-retro-gold mt-0">Thank you for your purchase! Your pets are on their way. Lock your doors.</p>
      <h2 class="mt-0">Order <span data-testid="order-number">{{ order.number }}</span></h2>
      <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
        <dt class="muted">Status</dt>
        <dd><span class="badge border-retro-gold text-retro-gold" data-testid="order-status">{{ statusLabel }}</span> <span class="muted">{{ order.description }}</span></dd>
        <dt class="muted">Placed</dt><dd>{{ new Date(order.createdAt).toLocaleString() }}</dd>
        <dt class="muted">Shipping</dt><dd>{{ order.shipping.name }} (@{{ order.shipping.cost }})</dd>
        <dt class="muted">Insurance</dt><dd>{{ order.insurance.name }} (@{{ order.insurance.cost }})</dd>
        <dt class="muted">Waiver</dt><dd data-testid="order-waiver">{{ order.waiver.accepted ? `Signed${order.waiver.signedBy ? ` by ${order.waiver.signedBy}` : ''}` : 'Not signed' }}</dd>
      </dl>
      <div class="space-y-2" data-testid="order-items">
        <div v-for="(item, index) in order.items" :key="`${item.id}-${index}`" class="flex items-center gap-3" :data-testid="`order-item-${item.id}`">
          <img :src="item.image" :alt="item.name" width="48" height="48" class="w-12 h-12"/>
          <span class="grow">{{ item.name }}</span>
          <span><span class="text-retro-gold">@</span>{{ item.price }}</span>
        </div>
      </div>
      <div class="flex justify-between border-t-2 border-white pt-4 text-retro-xlarge">
        <span>Total:</span>
        <span data-testid="order-total"><span class="text-retro-gold">@</span>{{ order.total }}</span>
      </div>
      <ul v-if="order.warnings.length" class="space-y-1 text-retro-red" data-testid="order-warnings">
        <li v-for="warning in order.warnings" :key="warning">⚠ {{ warning }}</li>
      </ul>
      <div class="flex flex-wrap items-center gap-4">
        <a :href="order.links.certificate" target="_blank" rel="noopener" class="badge border-white p-2 no-underline hover:text-retro-gold" data-testid="certificate-link">
          📜 Adoption Certificate (opens in a new tab)
        </a>
        <button class="px-3 py-2" data-testid="return-order-button" @click="returnOrder">Return these pets</button>
        <router-link to="/shop" class="underline" data-testid="continue-shopping">Keep shopping</router-link>
      </div>
    </div>
    <Possessions :gold="store.possessions.gold" :pets="store.possessions.items"/>
    <Modal :open="returnModal" title="Returns Policy" confirm-label="I understand" cancel-label="Close" testid="returns-modal" @confirm="returnModal = false" @cancel="returnModal = false">
      <p data-testid="returns-message">{{ returnMessage }}</p>
    </Modal>
  </div>
  <div v-else-if="missing" class="space-y-4" data-testid="order-not-found">
    <h2>Order not found</h2>
    <p><router-link to="/orders" class="underline">See your orders</router-link></p>
  </div>
  <div v-else class="muted">Finding your receipt...</div>
</template>

<script>
import Modal from '@/components/Modal.vue';
import Possessions from '@/components/Possessions.vue';
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    Modal,
    Possessions
  },
  data() {
    return {
      store,
      order: null,
      missing: false,
      returnModal: false,
      returnMessage: ''
    };
  },
  computed: {
    statusLabel() {
      return { contained: 'Contained', in_transit: 'In Transit', delivered: 'Delivered' }[this.order.status] || this.order.status;
    }
  },
  async created() {
    if (!store.loggedIn) {
      this.missing = true;
      return;
    }

    try {
      [this.order] = await Promise.all([api.orders.get(this.$route.params.id), store.refreshPossessions()]);
      document.title = `Dangerous Pets | Order ${this.order.number}`;
    } catch (err) {
      this.missing = true;
    }
  },
  methods: {
    async returnOrder() {
      try {
        await api.http.delete(`/orders/${this.order.id}`);
      } catch (err) {
        // A 410 Gone is the expected answer here
        this.returnMessage = errorMessageFrom(err, 'No returns.');
        this.returnModal = true;
      }
    }
  }
};
</script>
