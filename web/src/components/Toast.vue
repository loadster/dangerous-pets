<template>
  <div
    v-if="message"
    class="fixed top-3 md:top-5 left-1/2 -translate-x-1/2 bg-retro-red-dark border-2 border-retro-red text-white px-4 py-2.5 md:px-8 md:py-4 z-[9999] animate-slide-in w-max max-w-[calc(100%-24px)] md:max-w-[600px] text-center"
    data-testid="error-toast"
  >
    {{ message }}
  </div>
</template>

<script>
export default {
  props: {
    message: {
      type: String,
      default: ''
    }
  }
};
</script>
