<template>
  <nav data-testid="nav" class="flex flex-wrap items-center gap-4">
    <router-link to="/shop" data-testid="nav-shop">Shop</router-link>
    <Logout v-if="store.loggedIn"/>
    <router-link v-else to="/" data-testid="nav-login">Login</router-link>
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
      store
    };
  }
};
</script>
