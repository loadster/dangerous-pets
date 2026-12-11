import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '@/views/HomeView.vue';
import ShopView from '@/views/ShopView.vue';
import NotFoundView from '@/views/NotFoundView.vue';

const routes = [
    { path: '/', name: 'home', component: HomeView, meta: { title: 'A Load Testing Playground from Loadster' } },
    { path: '/shop', name: 'shop', component: ShopView, meta: { title: 'Pets For Sale' } },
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
