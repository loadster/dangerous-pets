<template>
  <div class="relative">
    <canvas
      ref="canvas"
      width="720"
      height="300"
      class="w-full border-8 border-retro-bronze bg-black pixelated"
      data-testid="pet-pen"
      role="img"
      :aria-label="`The pet pen. The pets are ${level}.`"
    ></canvas>
    <div class="absolute top-2 left-4 text-retro-gold" data-testid="pet-pen-label">{{ caption }}</div>
  </div>
</template>

<script>
const PET_IDS = ['bearded_tiger', 'carnivorous_ram', 'spiky_dragon', 'cthulhu_hound', 'pampered_poodle', 'killer_bees',
  'plague_rat', 'pocket_rex', 'rabid_raccoon', 'mad_doge', 'zombie_dragon', 'vampire_rat'];

const SPEED = { calm: 0.25, restless: 0.9, agitated: 2.2, rampage: 4.5 };

/**
 * A little simulation of the pets in their pen, drawn on a canvas. It's real client-side work for a browser
 * bot to chew on, and it tells you at a glance how hard the store is being hit.
 */
export default {
  props: {
    level: { type: String, default: 'calm' },
    score: { type: Number, default: 0 }
  },
  data() {
    return {
      frame: null,
      sprites: [],
      images: {},
      reducedMotion: false
    };
  },
  computed: {
    caption() {
      return {
        calm: 'zzz... the pets are napping',
        restless: 'the pets are pacing',
        agitated: 'the pets are rattling the fence!',
        rampage: 'THEY\'RE GETTING OUT!'
      }[this.level] || '';
    }
  },
  mounted() {
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    for (const id of PET_IDS) {
      const image = new Image();

      image.src = `/images/${id}.png`;
      this.images[id] = image;
    }

    this.sprites = PET_IDS.map((id, i) => ({
      id,
      x: 60 + (i % 6) * 110,
      y: 90 + Math.floor(i / 6) * 110,
      dx: Math.random() - 0.5,
      dy: Math.random() - 0.5,
      escaped: false,
      phase: Math.random() * Math.PI * 2
    }));

    this.tick();
  },
  unmounted() {
    cancelAnimationFrame(this.frame);
  },
  methods: {
    tick() {
      this.step();
      this.draw();
      this.frame = requestAnimationFrame(this.tick);
    },
    step() {
      const speed = (SPEED[this.level] || SPEED.calm) * (this.reducedMotion ? 0.2 : 1);
      const width = 720, height = 300, size = 56, fence = 24;
      const escapees = this.level === 'rampage' ? Math.ceil(this.sprites.length * 0.4) : 0;

      this.sprites.forEach((sprite, index) => {
        sprite.phase += 0.05 * speed;

        // Wander, with a little nudge in a new direction now and then
        if (Math.random() < 0.02 * speed) {
          sprite.dx += (Math.random() - 0.5) * speed;
          sprite.dy += (Math.random() - 0.5) * speed;
        }

        const magnitude = Math.hypot(sprite.dx, sprite.dy) || 1;

        sprite.dx = sprite.dx / magnitude * speed;
        sprite.dy = sprite.dy / magnitude * speed;
        sprite.x += sprite.dx;
        sprite.y += sprite.dy;

        sprite.escaped = index < escapees;

        const min = sprite.escaped ? -size : fence;
        const maxX = sprite.escaped ? width + size : width - fence - size;
        const maxY = sprite.escaped ? height + size : height - fence - size;

        if (sprite.x < min || sprite.x > maxX) {
          sprite.dx *= -1;
          sprite.x = Math.max(min, Math.min(maxX, sprite.x));
        }

        if (sprite.y < min || sprite.y > maxY) {
          sprite.dy *= -1;
          sprite.y = Math.max(min, Math.min(maxY, sprite.y));
        }
      });
    },
    draw() {
      const canvas = this.$refs.canvas;

      if (!canvas) {
        return;
      }

      const context = canvas.getContext('2d');
      const size = 56;

      context.imageSmoothingEnabled = false;
      context.fillStyle = '#000';
      context.fillRect(0, 0, canvas.width, canvas.height);

      // The fence, which gets dented as things get worse
      context.strokeStyle = this.level === 'rampage' ? '#ff0000' : '#ad7d2d';
      context.lineWidth = 4;
      context.setLineDash(this.level === 'rampage' ? [18, 14] : this.level === 'agitated' ? [30, 4] : []);
      context.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
      context.setLineDash([]);

      for (const sprite of this.sprites) {
        const image = this.images[sprite.id];
        const bob = Math.sin(sprite.phase) * (this.level === 'calm' ? 1 : 3);

        if (image?.complete && image.naturalWidth) {
          context.drawImage(image, sprite.x, sprite.y + bob, size, size);
        }

        if (this.level === 'calm' && Math.sin(sprite.phase * 0.3) > 0.6) {
          context.fillStyle = '#ffffff';
          context.font = '16px VT, monospace';
          context.fillText('z', sprite.x + size - 6, sprite.y + 8);
        }

        if (sprite.escaped) {
          context.fillStyle = '#ff0000';
          context.font = '18px VT, monospace';
          context.fillText('!', sprite.x + size / 2, sprite.y - 4);
        }
      }
    }
  }
};
</script>
