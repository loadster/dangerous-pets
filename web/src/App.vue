<template>
  <div id="app" data-testid="app" class="p-4 sm:p-6 md:p-8 max-w-screen-xl mx-auto">
    <Toast :message="store.errorMessage"/>
    <header class="flex flex-wrap items-baseline justify-between gap-4 mb-8">
      <router-link to="/" class="no-underline">
        <h1 data-testid="app-title" class="mb-0">Dangerous Pets</h1>
      </router-link>
      <NavBar/>
    </header>
    <StatusBanners/>
    <main class="min-h-[50vh]">
      <router-view/>
    </main>
    <footer class="muted mt-16 pt-6 border-t-2 border-white/20 flex flex-wrap justify-between gap-x-8 gap-y-4">
      <div>
        A load testing playground from <a href="https://loadster.com/" class="underline">Loadster</a>.
        Accounts are fake, the gold is imaginary, and the pets are dangerous.
      </div>
      <nav class="flex flex-wrap gap-x-4 gap-y-2" aria-label="Footer">
        <a href="/api-docs" class="underline whitespace-nowrap">API Docs</a>
        <a href="/classic/" class="underline whitespace-nowrap">Classic Store</a>
        <a href="https://github.com/loadster/dangerous-pets" class="underline whitespace-nowrap">Source on GitHub</a>
        <button class="border-0 p-0 underline whitespace-nowrap" data-testid="sound-toggle" @click="store.toggleSound()">Sound: {{ store.sound ? 'on' : 'off' }}</button>
      </nav>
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
