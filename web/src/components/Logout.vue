<template>
  <div>
    <button @click="logout" class="logout px-2 py-0.5" data-testid="logout-button">Logout</button>
  </div>
</template>

<script>
import { store } from '@/store';

export default {
  emits: ['logout'],
  methods: {
    async logout() {
      await store.logout();

      this.$emit('logout', null);
      this.$router.push('/');
    }
  }
};
</script>
