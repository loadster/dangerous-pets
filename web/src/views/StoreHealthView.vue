<template>
  <div class="space-y-8" data-testid="store-health">
    <div class="flex flex-wrap justify-between items-baseline gap-4">
      <h2>Store Health</h2>
      <span class="muted" data-testid="stream-state">{{ connected ? '● live' : '○ reconnecting...' }}</span>
    </div>
    <p class="muted">
      This page streams the store's vital signs every second. Point a load test at the store and watch the pets react.
    </p>

    <div v-if="status" class="space-y-8">
      <div class="panel space-y-3" :class="{ shake: status.panic.level === 'rampage' }">
        <div class="flex flex-wrap justify-between gap-4">
          <span>Pet Panic: <span class="uppercase" :class="panicColor" data-testid="panic-level">{{ status.panic.level }}</span></span>
          <span :class="panicColor">{{ status.panic.message }}</span>
        </div>
        <div class="meter h-6"><div :class="panicBar" :style="{ width: `${status.panic.score}%` }" data-testid="panic-meter"></div></div>
      </div>

      <PetPen :level="status.panic.level" :score="status.panic.score"/>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="border-2 border-white/40 p-4" data-testid="stat-in-flight">
          <div class="muted">In flight</div>
          <div class="text-retro-large">{{ status.inFlight }}</div>
          <div class="muted">peak {{ status.peakInFlight }}</div>
        </div>
        <div class="border-2 border-white/40 p-4" data-testid="stat-rps">
          <div class="muted">Requests/sec</div>
          <div class="text-retro-large">{{ status.requestsPerSecond }}</div>
          <div class="muted">{{ status.requestsLastMinute }} last minute</div>
        </div>
        <div class="border-2 border-white/40 p-4" data-testid="stat-latency">
          <div class="muted">Latency</div>
          <div class="text-retro-large">{{ status.latencyMs.p50 }} / {{ status.latencyMs.p95 }}<span class="text-retro-base">ms</span></div>
          <div class="muted">p50 / p95 · p99 {{ status.latencyMs.p99 }}ms</div>
        </div>
        <div class="border-2 p-4" :class="status.errorRate > 0.01 ? 'border-retro-red' : 'border-white/40'" data-testid="stat-errors">
          <div class="muted">Error rate</div>
          <div class="text-retro-large" :class="{ 'text-retro-red': status.errorRate > 0.01 }">{{ (status.errorRate * 100).toFixed(1) }}%</div>
          <div class="muted">last minute</div>
        </div>
      </div>

      <div class="space-y-2">
        <div class="muted">Requests per second, last 60 seconds</div>
        <svg viewBox="0 0 600 120" class="w-full h-32 border-2 border-white/40" preserveAspectRatio="none" role="img" aria-label="Throughput history" data-testid="throughput-chart">
          <g v-for="(point, index) in status.history" :key="point.at">
            <rect :x="index * 10 + 1" :y="120 - barHeight(point.requests)" width="8" :height="barHeight(point.requests)" fill="#ad7d2d"/>
            <rect v-if="point.errors" :x="index * 10 + 1" :y="120 - barHeight(point.errors)" width="8" :height="barHeight(point.errors)" fill="#ff0000"/>
          </g>
        </svg>
      </div>

      <div class="grid gap-4 md:grid-cols-3">
        <div class="border-2 border-white/40 p-4 space-y-1" data-testid="stat-vault">
          <div class="text-retro-gold">The Vault</div>
          <div>Checkouts waiting: {{ status.vault.queue }} / {{ status.vault.maxQueue }}</div>
          <div>Jams: <span :class="{ 'text-retro-red': status.vault.jams }">{{ status.vault.jams }}</span></div>
        </div>
        <div class="border-2 p-4 space-y-1" :class="status.oversold ? 'border-retro-red' : 'border-white/40'" data-testid="stat-oversold">
          <div class="text-retro-gold">Limited Stock</div>
          <div v-for="(entry, petId) in status.stock" :key="petId">{{ petName(petId) }}: {{ entry.remaining }}/{{ entry.capacity }}</div>
          <div :class="{ 'text-retro-red': status.oversold }">Oversold: <span data-testid="oversold-count">{{ status.oversold }}</span>
            <span v-if="status.oversold"> (we have some explaining to do)</span></div>
        </div>
        <div class="border-2 border-white/40 p-4 space-y-1" data-testid="stat-totals">
          <div class="text-retro-gold">Since the store opened</div>
          <div>Keepers: {{ status.totals.accounts }} ({{ status.totals.selfDeclaredBots }} bots, {{ status.totals.selfDeclaredHumans }} humans)</div>
          <div>Orders: {{ status.totals.ordersPlaced }} · Pets sold: {{ status.totals.petsSold }}</div>
          <div>Pets escaped: {{ status.totals.petsEscaped }} · Contraband: {{ status.totals.contrabandSold }}</div>
          <div class="muted">Up {{ uptime }}</div>
        </div>
      </div>
    </div>
    <div v-else class="muted">Taking the store's pulse...</div>
  </div>
</template>

<script>
import PetPen from '@/components/PetPen.vue';
import api from '@/utils/api';

const NAMES = {
  albino_killer_bees: 'Albino Killer Bees',
  shadow_cthulhu_hound: 'Shadow Cthulhu Hound',
  frost_zombie_dragon: 'Frost Zombie Dragon',
  golden_pocket_rex: 'Golden Pocket Rex'
};

export default {
  components: {
    PetPen
  },
  data() {
    return {
      status: null,
      connected: false,
      source: null
    };
  },
  computed: {
    panicColor() {
      return { calm: 'text-retro-green', restless: 'text-white', agitated: 'text-retro-gold', rampage: 'text-retro-red' }[this.status.panic.level];
    },
    panicBar() {
      return { calm: 'bg-retro-green', restless: 'bg-white', agitated: 'bg-retro-gold', rampage: 'bg-retro-red' }[this.status.panic.level];
    },
    peak() {
      return Math.max(5, ...this.status.history.map(point => point.requests));
    },
    uptime() {
      const seconds = this.status.uptimeSeconds;
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor(seconds % 3600 / 60);

      return hours ? `${hours}h ${minutes}m` : `${minutes}m ${seconds % 60}s`;
    }
  },
  mounted() {
    // Server-Sent Events: one long-lived connection that the server pushes updates down
    this.source = new EventSource(`${api.base}/status/stream`);
    this.source.addEventListener('status', event => {
      this.status = JSON.parse(event.data);
      this.connected = true;
    });
    this.source.onerror = () => {
      this.connected = false;
    };
  },
  unmounted() {
    this.source?.close();
  },
  methods: {
    barHeight(value) {
      return value ? Math.max(2, value / this.peak * 116) : 0;
    },
    petName(petId) {
      return NAMES[petId] || petId;
    }
  }
};
</script>
