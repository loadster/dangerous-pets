<template>
  <div class="space-y-6" data-testid="orders">
    <h2>Your Orders</h2>
    <p v-if="!store.loggedIn"><router-link to="/" class="underline">Log in</router-link> to see your orders.</p>
    <p v-else-if="loaded && !orders.length" class="muted" data-testid="no-orders">No orders yet. Your fingers are all still attached.</p>
    <table v-else-if="orders.length" class="w-full text-left border-collapse">
      <thead>
        <tr class="border-b-2 border-white">
          <th class="py-2">Order</th>
          <th>Placed</th>
          <th>Pets</th>
          <th>Status</th>
          <th class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="order in orders" :key="order.id" class="border-b-2 border-white/20" :data-testid="`order-row-${order.number}`">
          <td class="py-2"><router-link :to="`/orders/${order.id}`" class="underline">{{ order.number }}</router-link></td>
          <td>{{ new Date(order.createdAt).toLocaleString() }}</td>
          <td>{{ order.items.length }}</td>
          <td>{{ order.status.replace('_', ' ') }}</td>
          <td class="text-right"><span class="text-retro-gold">@</span>{{ order.total }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  data() {
    return {
      store,
      orders: [],
      loaded: false
    };
  },
  async created() {
    if (!store.loggedIn) {
      return;
    }

    try {
      this.orders = await api.orders.list();
    } catch (err) {
      store.showError(errorMessageFrom(err, 'Could not load your orders.'));
    } finally {
      this.loaded = true;
    }
  }
};
</script>
