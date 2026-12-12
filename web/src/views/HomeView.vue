<template>
  <Shop v-if="store.loggedIn"/>
  <div v-else class="mx-auto max-w-screen-sm space-y-8">
    <p data-testid="demo-notice" class="border-2 border-retro-bronze p-4">
      Dangerous Pets is a fictional pet store that exists as a practice target for load testing
      with <a href="https://loadster.com/" class="underline">Loadster</a>. Registering is part of
      the fun, but it's not a real account: make up a throwaway username and password, and never
      use a password from a real account.
    </p>
    <div class="grid grid-cols-4 gap-4 justify-items-center">
      <img v-for="pet in samplePets" :key="pet.id" :src="`/images/${pet.id}.png`" :alt="pet.name"
           :title="pet.name" width="96" height="96" class="w-full max-w-[96px] h-auto"/>
    </div>
    <Register/>
    <Login/>
    <p class="muted">
      Or log in as one of the house bots, <span class="text-white">bot0001</span> through <span class="text-white">bot9999</span>,
      with the password <span class="text-white">dangerous</span>.
      <a href="/datasets/bot-accounts.csv" class="underline" data-testid="bot-dataset-link">Download them as a dataset.</a>
    </p>
    <p>
      <router-link to="/shop" class="underline" data-testid="browse-link">Just browsing? See the pets &rarr;</router-link>
    </p>
    <details class="border-2 border-white/40 p-4" data-testid="things-to-try">
      <summary class="cursor-pointer">Things to practice here</summary>
      <ul class="mt-4 space-y-2 list-disc pl-6">
        <li><strong>Browser scripts:</strong> register, shop, check out with a waiver, an insurance iframe, and a file upload.</li>
        <li><strong>API scripts:</strong> the <a href="/api-docs" class="underline">JSON API</a> with bearer tokens, JWTs, Basic auth, and HMAC signing.</li>
        <li><strong>Old-school forms:</strong> the <a href="/classic/" class="underline">Classic Store</a> with cookies, CSRF tokens, and redirects.</li>
        <li><strong>Load tests:</strong> slow searches, a checkout bottleneck, a flash sale, and a race condition that oversells.</li>
        <li><strong>Monitoring:</strong> <a href="/healthz" class="underline">/healthz</a>, <router-link to="/store-health" class="underline">Store Health</router-link>, and sabotage switches you can flip to test your alerts.</li>
      </ul>
    </details>
  </div>
</template>

<script>
import Register from '@/components/Register.vue';
import Login from '@/components/Login.vue';
import Shop from '@/components/Shop.vue';
import { store } from '@/store';

export default {
  components: {
    Register,
    Login,
    Shop
  },
  data() {
    return {
      store,
      samplePets: [
        { id: 'spiky_dragon', name: 'Spiky Dragon' },
        { id: 'rabid_raccoon', name: 'Rabid Raccoon' },
        { id: 'killer_bees', name: 'Killer Bees' },
        { id: 'cthulhu_hound', name: 'Cthulhu Hound' }
      ]
    };
  }
};
</script>
