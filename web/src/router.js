import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '@/views/HomeView.vue';
import ShopView from '@/views/ShopView.vue';
import NotFoundView from '@/views/NotFoundView.vue';

// Each page is its own chunk, so browser bots load a little more JavaScript as they move around
const routes = [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'A Load Testing Playground from Loadster' } },
    { path: '/shop', name: 'shop', component: ShopView, meta: { title: 'Pets For Sale' } },
    { path: '/pets/:id', name: 'pet', component: () => import('@/views/PetView.vue'), meta: { title: 'Pet' } },
    { path: '/checkout', name: 'checkout', component: () => import('@/views/CheckoutView.vue'), meta: { title: 'Checkout' } },
    { path: '/orders', name: 'orders', component: () => import('@/views/OrdersView.vue'), meta: { title: 'Your Orders' } },
    { path: '/orders/:id', name: 'order', component: () => import('@/views/OrderView.vue'), meta: { title: 'Order' } },
    { path: '/account', name: 'account', component: () => import('@/views/AccountView.vue'), meta: { title: 'Your Account' } },
    { path: '/quests', name: 'quests', component: () => import('@/views/QuestsView.vue'), meta: { title: 'Quests' } },
    { path: '/leaderboard', name: 'leaderboard', component: () => import('@/views/LeaderboardView.vue'), meta: { title: 'Leaderboard' } },
    { path: '/store-health', name: 'store-health', component: () => import('@/views/StoreHealthView.vue'), meta: { title: 'Store Health' } },
    { path: '/black-market', name: 'black-market', component: () => import('@/views/BlackMarketView.vue'), meta: { title: 'The Black Market' } },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundView, meta: { title: 'Page Eaten' } }
];

const router = createRouter({
    history: createWebHistory(),
    routes,
    scrollBehavior () {
        return { top: 0 };
    }
});

router.afterEach(to => {
    document.title = `Dangerous Pets | ${to.meta.title || 'Dangerous Pets'}`;
});

export default router;
