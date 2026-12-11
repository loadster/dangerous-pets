<template>
  <div id="app" data-testid="app" class="p-12 lg:p-8 md:p-6 sm:p-4 max-w-screen-xl mx-auto">
    <Toast :message="store.errorMessage"/>
    <header class="flex flex-wrap items-baseline justify-between gap-4 mb-8">
      <router-link to="/" class="no-underline">
        <h1 data-testid="app-title" class="mb-0">Dangerous Pets</h1>
      </router-link>
      <NavBar/>
    </header>
    <StatusBanners/>
    <main>
      <router-view/>
    </main>
    <footer class="muted mt-16 flex flex-wrap gap-x-4 gap-y-2">
      <span>A load testing playground from <a href="https://loadster.com/" class="underline">Loadster</a>.</span>
      <span>Accounts are fake, the gold is imaginary, and the pets are dangerous.</span>
      <a href="/api-docs" class="underline">API Docs</a>
      <a href="/classic/" class="underline">Classic Store</a>
      <a href="https://github.com/loadster/dangerous-pets" class="underline">Source on GitHub</a>
      <button class="border-0 p-0 underline" data-testid="sound-toggle" @click="store.toggleSound()">Sound: {{ store.sound ? 'on' : 'off' }}</button>
    </footer>
  </div>
</template>

<script>
import NavBar from '@/components/NavBar.vue';
import StatusBanners from '@/components/StatusBanners.vue';
import Toast from '@/components/Toast.vue';
import { store } from '@/store';

export default {
  components: {
    NavBar,
    StatusBanners,
    Toast
  },
  data() {
    return {
      store
    };
  },
  async mounted() {
    if (store.token) {
      try {
        await store.refreshAll();
      } catch (err) {
        // A rejected token is handled by the API client; a network hiccup shouldn't log you out
      }
    }
  }
};
</script>
