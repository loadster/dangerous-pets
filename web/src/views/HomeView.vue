<template>
  <Shop v-if="store.loggedIn"/>
  <div v-else class="mx-auto max-w-screen-sm space-y-8">
    <p data-testid="demo-notice" class="border-2 border-retro-bronze p-4">
      Dangerous Pets is a fictional pet store that exists as a practice target for load testing
      with <a href="https://loadster.com/" class="underline">Loadster</a>. Registering is part of
      the fun, but it's not a real account: make up a throwaway username and password, and never
      use a password from a real account.
    </p>
    <div class="flex justify-between gap-4">
      <img v-for="pet in samplePets" :key="pet.id" :src="`/images/${pet.id}.png`" :alt="pet.name"
           :title="pet.name" width="96" height="96" class="sm:w-24 sm:h-24 w-16 h-16"/>
    </div>
    <Register/>
    <Login/>
    <p>
      <router-link to="/shop" class="underline" data-testid="browse-link">Just browsing? See the pets &rarr;</router-link>
    </p>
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
