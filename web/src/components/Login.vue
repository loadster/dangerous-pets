<template>
  <div data-testid="login-form" class="space-y-2">
    <h2>Login</h2>
    <input
      v-model="username"
      placeholder="Username"
      data-testid="login-username"
      name="username"
      class="mr-2 md:w-full md:mr-0 md:p-2"
    />
    <input
      type="password"
      v-model="password"
      placeholder="Password"
      data-testid="login-password"
      name="password"
      class="mr-2 md:w-full md:mr-0 md:p-2"
    />
    <button
      class="min-w-[120px] md:w-full md:min-w-0 md:p-3"
      @click="login"
      data-testid="login-submit"
    >
      Login
    </button>
  </div>
</template>

<script>
import api from '@/utils/api';
import { store, errorMessageFrom } from '@/store';

export default {
  emits: ['login'],
  data() {
    return {
      username: '',
      password: ''
    };
  },
  methods: {
    async login() {
      try {
        const token = await api.login(this.username, this.password);

        store.setToken(token);
        await store.refreshAll();

        this.$emit('login', token);

        if (this.$route.path !== '/') {
          this.$router.push('/');
        }
      } catch (error) {
        store.showError(errorMessageFrom(error, 'Login failed'));
      }
    }
  }
};
</script>
