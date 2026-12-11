<template>
  <div id="app" data-testid="app" class="p-12 lg:p-8 md:p-6 sm:p-4 max-w-screen-xl mx-auto">
    <Toast :message="store.errorMessage"/>
    <header class="flex flex-wrap items-baseline justify-between gap-4 mb-8">
      <router-link to="/" class="no-underline">
        <h1 data-testid="app-title" class="mb-0">Dangerous Pets</h1>
      </router-link>
      <NavBar/>
    </header>
    <main>
      <router-view/>
    </main>
    <footer class="muted mt-16 space-x-2">
      <span>A load testing playground from <a href="https://loadster.com/" class="underline">Loadster</a>.</span>
      <span>Accounts are fake, the gold is imaginary, and the pets are dangerous.</span>
      <a href="https://github.com/loadster/dangerous-pets" class="underline">Source on GitHub</a>
    </footer>
  </div>
</template>

<script>
import NavBar from '@/components/NavBar.vue';
import Toast from '@/components/Toast.vue';
import { store } from '@/store';

export default {
  components: {
    NavBar,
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
        await store.refreshPossessions();
      } catch (err) {
        // Only a rejected token logs you out; a hiccup in the network shouldn't
        if (err.response?.status === 401) {
          store.setToken(null);
        }
      }
    }
  }
};
</script>
