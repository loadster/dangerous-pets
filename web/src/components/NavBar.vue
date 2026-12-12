<template>
  <nav data-testid="nav" class="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2">
    <router-link to="/shop" class="nav-link" data-testid="nav-shop">Shop</router-link>
    <router-link to="/quests" class="nav-link" data-testid="nav-quests">Quests</router-link>
    <router-link to="/leaderboard" class="nav-link" data-testid="nav-leaderboard">Leaderboard</router-link>
    <div
      class="relative"
      data-testid="nav-more"
      @mouseenter="moreOpen = true"
      @mouseleave="moreOpen = false"
    >
      <button
        class="border-0 p-0 hover:text-retro-gold"
        aria-haspopup="true"
        :aria-expanded="moreOpen"
        data-testid="nav-more-button"
        @click="moreOpen = !moreOpen"
      >More ▾</button>
      <div
        v-if="moreOpen"
        class="absolute right-0 top-full z-30 border-2 border-white bg-black p-3 flex flex-col gap-2 whitespace-nowrap"
        role="menu"
        data-testid="nav-more-menu"
        @click="moreOpen = false"
      >
        <router-link to="/store-health" class="nav-link" role="menuitem" data-testid="nav-store-health">Store Health</router-link>
        <router-link to="/orders" v-if="store.loggedIn" class="nav-link" role="menuitem" data-testid="nav-orders">Your Orders</router-link>
        <a href="/api-docs" class="nav-link" role="menuitem" data-testid="nav-api-docs">API Docs</a>
        <a href="/classic/" class="nav-link" role="menuitem" data-testid="nav-classic">Classic Store (1999)</a>
        <router-link to="/black-market" class="nav-link text-retro-red" role="menuitem" data-testid="nav-black-market">☠ Black Market</router-link>
      </div>
    </div>
    <template v-if="store.loggedIn">
      <router-link to="/account" class="nav-link" data-testid="nav-account">Account</router-link>
      <router-link to="/checkout" class="nav-link" data-testid="nav-bag">
        Bag<span v-if="store.bag.length" class="text-retro-gold"> ({{ store.bag.length }})</span>
      </router-link>
      <Logout/>
    </template>
    <router-link v-else to="/" class="nav-link" data-testid="nav-login">Login</router-link>
  </nav>
</template>

<script>
import Logout from '@/components/Logout.vue';
import { store } from '@/store';

export default {
  components: {
    Logout
  },
  data() {
    return {
      store,
      moreOpen: false
    };
  }
};
</script>
