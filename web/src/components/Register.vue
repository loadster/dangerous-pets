<template>
  <div data-testid="register-form" class="space-y-2">
    <h2>Register</h2>
    <input
        v-model="username"
        placeholder="Username"
        data-testid="register-username"
        name="username"
        class="mr-2 md:w-full md:mr-0 md:p-2"
    />
    <input
        type="password"
        v-model="password"
        placeholder="Password"
        data-testid="register-password"
        name="password"
        class="mr-2 md:w-full md:mr-0 md:p-2"
    />
    <button
        class="min-w-[120px] md:w-full md:min-w-0 md:p-3"
        @click="register"
        data-testid="register-submit"
    >
      Register
    </button>
  </div>
</template>

<script>
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  emits: ['register'],
  data() {
    return {
      username: '',
      password: ''
    };
  },
  methods: {
    async register() {
      try {
        const token = await api.register(this.username, this.password);

        store.setToken(token);
        await store.refreshAll();

        this.$emit('register', token);

        if (this.$route.path !== '/') {
          this.$router.push('/');
        }
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Registration failed'));
      }
    }
  }
};
</script>
