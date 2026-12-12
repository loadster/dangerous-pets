<template>
  <div class="space-y-8" data-testid="black-market">
    <div>
      <h2 class="text-retro-red">☠ The Black Market</h2>
      <p class="muted">
        Contraband pets, no questions asked. The smugglers don't take bearer tokens: every request is signed with
        HMAC-SHA256, right here in your browser. Watch the signatures go by below.
      </p>
    </div>

    <p v-if="!store.loggedIn"><router-link to="/" class="underline">Log in</router-link> first. The smugglers need to know who you are. Sort of.</p>

    <template v-else>
      <div v-if="!credentials">
        <button class="px-4 py-1 btn-danger" data-testid="get-smuggler-key" @click="connect">Knock three times</button>
      </div>

      <template v-else>
        <div class="border-2 border-white/40 p-4 space-y-1" data-testid="smuggler-credentials">
          <div>Smuggler key: <code data-testid="smuggler-key">{{ credentials.keyId }}</code></div>
          <div>Secret: <code>{{ credentials.secret.slice(0, 6) }}••••••••••</code> <span class="muted">(never sent over the wire)</span></div>
        </div>

        <div class="grid gap-4 md:grid-cols-3">
          <div v-for="pet in listings" :key="pet.id" class="panel border-retro-red p-4 flex flex-col items-center gap-2 text-center" :data-testid="`contraband-${pet.id}`">
            <img :src="pet.image" :alt="pet.name" width="128" height="128" class="w-32 h-32 mx-auto"/>
            <div class="text-retro-red">{{ pet.name }}</div>
            <p class="muted my-0">{{ pet.description }}</p>
            <div class="mt-auto pt-2"><span class="text-retro-gold">@</span>{{ pet.price }}</div>
            <button class="px-2 btn-danger" :disabled="buying" :data-testid="`buy-contraband-${pet.id}`" @click="buy(pet)">Buy (no receipt)</button>
          </div>
        </div>

        <div v-if="lastRequest" class="border-2 border-dashed border-white/40 p-4 space-y-2" data-testid="signature-debug">
          <div class="text-retro-gold">Last signed request</div>
          <div class="muted">String to sign:</div>
          <pre class="whitespace-pre-wrap break-all border-l-4 border-retro-bronze pl-2" data-testid="string-to-sign">{{ lastRequest.stringToSign }}</pre>
          <div class="muted">Headers:</div>
          <pre class="whitespace-pre-wrap break-all border-l-4 border-retro-bronze pl-2">{{ lastRequest.headerText }}</pre>
        </div>
      </template>
    </template>
  </div>
</template>

<script>
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

async function hmacHex(secret, message) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));

  return [...new Uint8Array(signature)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export default {
  data() {
    return {
      store,
      credentials: null,
      listings: [],
      lastRequest: null,
      buying: false
    };
  },
  methods: {
    async signed(method, path, body) {
      const timestamp = String(Date.now());
      const raw = body ? JSON.stringify(body) : '';
      const stringToSign = `${method}\n${path}\n${timestamp}\n${raw}`;
      const signature = await hmacHex(this.credentials.secret, stringToSign);
      const headers = {
        'X-Smuggler-Key': this.credentials.keyId,
        'X-Timestamp': timestamp,
        'X-Signature': signature,
        ...(raw ? { 'Content-Type': 'application/json' } : {})
      };

      this.lastRequest = {
        stringToSign,
        headerText: Object.entries(headers).map(([name, value]) => `${name}: ${value}`).join('\n')
      };

      return api.blackMarket.signedRequest(method, path, headers, raw || undefined);
    },
    async connect() {
      try {
        this.credentials = await api.blackMarket.credentials();

        const result = await this.signed('GET', '/api/black-market/listings');

        this.listings = result.listings;
        sounds.roar();
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Nobody answered the door.'));
      }
    },
    async buy(pet) {
      this.buying = true;

      try {
        const result = await this.signed('POST', '/api/black-market/purchase', { id: pet.id });

        sounds.purchase();
        store.showNotice(result.message);
        await store.refreshPossessions();
      } catch (err) {
        sounds.error();
        store.showError(errorMessageFrom(err, 'The deal fell through.'));
      } finally {
        this.buying = false;
      }
    }
  }
};
</script>
