<template>
  <div class="space-y-2">
    <canvas
      ref="canvas"
      width="640"
      height="160"
      class="block w-full h-auto aspect-[4/1] border-2 border-dashed border-white bg-black cursor-crosshair touch-none"
      data-testid="signature-pad"
      aria-label="Draw your signature"
      @pointerdown="start"
      @pointermove="draw"
      @pointerup="stop"
      @pointerleave="stop"
    ></canvas>
    <div class="flex items-center gap-4">
      <span class="muted">{{ signed ? 'Signed. No take-backs.' : 'Sign above with your mouse or finger.' }}</span>
      <button v-if="signed" class="px-2" data-testid="signature-clear" @click="clear">Clear</button>
    </div>
  </div>
</template>

<script>
export default {
  emits: ['update:signed'],
  data() {
    return {
      drawing: false,
      signed: false
    };
  },
  methods: {
    point(event) {
      const rect = this.$refs.canvas.getBoundingClientRect();

      return {
        x: (event.clientX - rect.left) * (this.$refs.canvas.width / rect.width),
        y: (event.clientY - rect.top) * (this.$refs.canvas.height / rect.height)
      };
    },
    start(event) {
      this.drawing = true;

      const { x, y } = this.point(event);
      const context = this.$refs.canvas.getContext('2d');

      context.strokeStyle = '#ffd700';
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(x, y);
    },
    draw(event) {
      if (!this.drawing) {
        return;
      }

      const { x, y } = this.point(event);
      const context = this.$refs.canvas.getContext('2d');

      context.lineTo(x, y);
      context.stroke();

      if (!this.signed) {
        this.signed = true;
        this.$emit('update:signed', true);
      }
    },
    stop() {
      this.drawing = false;
    },
    clear() {
      this.$refs.canvas.getContext('2d').clearRect(0, 0, this.$refs.canvas.width, this.$refs.canvas.height);
      this.signed = false;
      this.$emit('update:signed', false);
    }
  }
};
</script>
