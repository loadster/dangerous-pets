import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { store } from './store'
import './assets/styles/tailwind.css'

store.init();

createApp(App).use(router).mount('#app')
