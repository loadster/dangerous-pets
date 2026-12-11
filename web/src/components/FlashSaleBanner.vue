<template>
  <div v-if="sale" class="border-2 p-3 flex flex-wrap items-center justify-between gap-4" :class="sale.active ? 'border-retro-gold' : 'border-white/40'" data-testid="flash-sale-banner">
    <div class="flex items-center gap-4 flex-1 min-w-0 basis-56">
      <img src="/images/golden_pocket_rex.png" alt="Golden Pocket Rex" width="48" height="48" class="w-12 h-12" :class="{ shake: sale.active }"/>
      <div v-if="sale.active">
        <span class="text-retro-gold blink">FLASH SALE!</span>
        Golden Pocket Rex, <span class="text-retro-gold">@{{ sale.price }}</span> <span class="line-through muted">@{{ sale.listPrice }}</span>.
        <span data-testid="flash-sale-stock">{{ sale.stock }}</span> left. Ends in <span data-testid="flash-sale-countdown">{{ countdown }}</span>.
      </div>
      <div v-else>
        Next Golden Pocket Rex flash sale in <span class="text-retro-gold" data-testid="flash-sale-countdown">{{ countdown }}</span>.
        Only {{ sale.capacity }} will be sold. Probably.
      </div>
    </div>
    <router-link to="/pets/golden_pocket_rex" class="underline" data-testid="flash-sale-link">See it &rarr;</router-link>
  </div>
</template>

<script>
import api from '@/utils/api';

export default {
  data() {
    return {
      sale: null,
      now: Date.now(),
      timer: null
    };
  },
  computed: {
    countdown() {
      const target = Date.parse(this.sale.active ? this.sale.endsAt : this.sale.nextStartsAt);
      const seconds = Math.max(0, Math.floor((target - this.now) / 1000));
      const minutes = Math.floor(seconds / 60);

      return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
    }
  },
  async created() {
    await this.load();

    this.timer = setInterval(async () => {
      this.now = Date.now();

      // Refresh when the sale starts or ends
      if (this.sale && this.countdown === '0:00') {
        await this.load();
      }
    }, 1000);
  },
  unmounted() {
    clearInterval(this.timer);
  },
  methods: {
    async load() {
      try {
        this.sale = await api.flashSale();
      } catch (err) {
        // Not worth bothering anyone about
      }
    }
  }
};
</script>
