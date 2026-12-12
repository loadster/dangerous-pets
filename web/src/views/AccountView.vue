<template>
  <div v-if="!store.loggedIn" class="space-y-4">
    <h2>Account</h2>
    <p><router-link to="/" class="underline">Log in</router-link> to see your account.</p>
  </div>
  <div v-else class="space-y-12" data-testid="account">
    <section class="flex flex-wrap gap-x-8 gap-y-4 items-end justify-between">
      <div>
        <h2 class="mt-0">Your Account</h2>
        <div>Known publicly as <span class="text-retro-gold" data-testid="account-handle">{{ store.account?.handle }}</span></div>
        <div class="muted">Danger score: <span data-testid="account-danger-score">{{ store.account?.dangerScore }}</span> · Orders: {{ store.account?.orders }}</div>
      </div>
      <div class="sm:text-right">
        <div class="muted">Gold</div>
        <div class="text-retro-large"><span class="text-retro-gold">@</span><span data-testid="gold-amount">{{ store.possessions.gold }}</span></div>
      </div>
    </section>

    <section class="space-y-4">
      <h2>Your Pets</h2>
      <p v-if="!store.possessions.items.length" class="muted" data-testid="no-pets">None yet! <router-link to="/shop" class="underline">Go get one.</router-link></p>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div v-for="pet in store.possessions.items" :key="pet.instanceId" class="panel p-4 space-y-3" :class="{ 'opacity-60': pet.escaped }" :data-testid="`my-pet-${pet.instanceId}`">
          <div class="flex gap-4 items-center">
            <img :src="pet.image" :alt="pet.name" width="64" height="64" class="w-16 h-16" :class="{ shake: pet.mood === 'hangry' }"/>
            <div>
              <div class="text-retro-gold" data-testid="my-pet-name">{{ pet.nickname || pet.name }}</div>
              <div v-if="pet.nickname" class="muted">{{ pet.name }}</div>
              <div class="muted">Adopted {{ new Date(pet.adoptedAt).toLocaleDateString() }}</div>
            </div>
          </div>
          <div v-if="pet.escaped" class="text-retro-red" data-testid="my-pet-escaped">ESCAPED! Start a <router-link to="/quests" class="underline">recapture quest</router-link>.</div>
          <template v-else>
            <div>
              <div class="flex justify-between"><span>Hunger</span><span data-testid="my-pet-mood">{{ pet.mood }}</span></div>
              <div class="meter"><div :class="pet.hunger >= 75 ? 'bg-retro-red' : pet.hunger >= 40 ? 'bg-retro-gold' : 'bg-retro-green'" :style="{ width: `${pet.hunger}%` }"></div></div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button class="px-2 py-1 flex-1 whitespace-nowrap" data-testid="feed-button" @click="feed(pet)">Feed (@10)</button>
              <button class="px-2 py-1 flex-1 whitespace-nowrap" data-testid="rename-button" @click="startRename(pet)">Rename</button>
              <button class="px-2 py-1 flex-1 whitespace-nowrap btn-danger" data-testid="release-button" @click="releaseTarget = pet">Release</button>
            </div>
            <form v-if="renaming === pet.instanceId" class="flex gap-2" @submit.prevent="rename(pet)">
              <input v-model="nickname" name="nickname" maxlength="40" class="grow px-1" placeholder="Mr. Bitey" data-testid="rename-input" aria-label="New nickname"/>
              <button type="submit" class="px-2" data-testid="rename-save">Save</button>
            </form>
          </template>
        </div>
      </div>
    </section>

    <section class="space-y-4" data-testid="sabotage-section">
      <h2>Sabotage</h2>
      <p class="muted">
        Break the store on purpose, but only for you. Every request made with your token misbehaves until you disarm it,
        so you can practice monitors, alerts, and validation rules without bothering anybody else.
      </p>
      <div v-if="store.account?.sabotage" class="border-2 border-retro-red p-3" data-testid="sabotage-armed">
        Armed: <span class="text-retro-red">{{ store.account.sabotage.mode }}</span> until {{ new Date(store.account.sabotage.until).toLocaleTimeString() }}
        <button class="px-2 ml-4" data-testid="sabotage-disarm" @click="disarm">Disarm</button>
      </div>
      <div v-else class="flex flex-wrap gap-4 items-end">
        <label class="flex flex-col flex-1 min-w-[14rem]">
          <span>Mode</span>
          <select v-model="sabotageMode" name="sabotageMode" class="w-full" data-testid="sabotage-mode">
            <option v-for="(description, mode) in sabotageModes" :key="mode" :value="mode">{{ mode }}: {{ description }}</option>
          </select>
        </label>
        <label class="flex flex-col">
          <span>Minutes</span>
          <input v-model.number="sabotageMinutes" type="number" min="1" max="1440" name="sabotageMinutes" class="w-24" data-testid="sabotage-minutes"/>
        </label>
        <button class="px-4 h-10 btn-danger" data-testid="sabotage-arm" @click="arm">Arm Sabotage</button>
      </div>
    </section>

    <section class="space-y-4" data-testid="api-section">
      <h2>API Access</h2>
      <p class="muted">Use your token with the <a href="/api-docs" class="underline">Dangerous Pets API</a>. Treat it like a (fake) password.</p>
      <div class="flex gap-2 items-stretch">
        <code class="border-2 border-white/40 px-2 py-1 min-h-[2.5rem] flex items-center break-all" data-testid="api-token">{{ showToken ? store.token : '••••••••••••••••••••••••••••••••' }}</code>
        <button class="px-4 shrink-0" data-testid="show-token" @click="showToken = !showToken">{{ showToken ? 'Hide' : 'Show' }}</button>
      </div>
    </section>

    <Modal :open="!!releaseTarget" :title="`Release your ${releaseTarget?.name}?`" confirm-label="Release it" cancel-label="Keep it" danger testid="release-modal" @confirm="release" @cancel="releaseTarget = null">
      <p>It will be released into the wild. You won't get any gold back, and the wild did not consent to this.</p>
    </Modal>
  </div>
</template>

<script>
import Modal from '@/components/Modal.vue';
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    Modal
  },
  data() {
    return {
      store,
      renaming: null,
      nickname: '',
      releaseTarget: null,
      sabotageModes: {},
      sabotageMode: 'slow',
      sabotageMinutes: 15,
      showToken: false,
      refreshTimer: null
    };
  },
  async created() {
    if (!store.loggedIn) {
      return;
    }

    await this.refresh();

    try {
      this.sabotageModes = (await api.account.sabotageModes()).modes;
    } catch (err) {
      // Fine without it
    }

    // Hunger creeps up, so keep the meters honest
    this.refreshTimer = setInterval(() => store.refreshPossessions().catch(() => {}), 30000);
  },
  unmounted() {
    clearInterval(this.refreshTimer);
  },
  methods: {
    async refresh() {
      try {
        await Promise.all([store.refreshAccount(), store.refreshPossessions()]);
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Could not load your account.'));
      }
    },
    async feed(pet) {
      try {
        const result = await api.possessions.feed(pet.instanceId);

        sounds.coin();
        store.showNotice(result.message);
        await store.refreshPossessions();
      } catch (err) {
        sounds.error();
        store.showError(errorMessageFrom(err, 'It refused to eat.'));
      }
    },
    startRename(pet) {
      this.renaming = pet.instanceId;
      this.nickname = pet.nickname || '';
    },
    async rename(pet) {
      try {
        await api.possessions.rename(pet.instanceId, this.nickname);
        this.renaming = null;
        await store.refreshPossessions();
      } catch (err) {
        store.showError(errorMessageFrom(err, 'It did not like that name.'));
      }
    },
    async release() {
      const pet = this.releaseTarget;

      this.releaseTarget = null;

      try {
        const result = await api.possessions.release(pet.instanceId);

        sounds.roar();
        store.showNotice(result.message);
        await this.refresh();
      } catch (err) {
        store.showError(errorMessageFrom(err, 'It refused to leave.'));
      }
    },
    async arm() {
      try {
        const result = await api.account.sabotage(this.sabotageMode, this.sabotageMinutes);

        store.showNotice(result.message);
        await store.refreshAccount();
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Could not arm sabotage.'));
      }
    },
    async disarm() {
      try {
        await api.account.disarm();
        await store.refreshAccount();
        store.showNotice('Sabotage disarmed.');
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Could not disarm sabotage.'));
      }
    }
  }
};
</script>
