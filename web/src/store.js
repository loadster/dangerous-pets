import { reactive } from 'vue';
import api from '@/utils/api';

/**
 * A tiny shared store for the logged-in shopper: their token, bag, and possessions.
 */
export const store = reactive({
    token: null,
    bag: [],
    possessions: {
        gold: 0,
        items: []
    },
    errorMessage: '',

    get loggedIn () {
        return !!this.token;
    },

    get bagTotal () {
        return this.bag.reduce((sum, pet) => sum + (pet.price || 0), 0);
    },

    init () {
        this.token = localStorage.getItem('token');

        api.init(this.token);
    },

    setToken (token) {
        this.token = token;

        api.init(token);

        if (token) {
            localStorage.setItem('token', token);
        } else {
            localStorage.removeItem('token');

            this.bag = [];
            this.possessions = { gold: 0, items: [] };
        }
    },

    async logout () {
        try {
            await api.logout();
        } catch (err) {
            // The session may already be gone on the server, which is fine
        }

        this.setToken(null);
    },

    async refreshBag () {
        this.bag = await api.bag.list();
    },

    async refreshPossessions () {
        this.possessions = await api.possessions.get();
    },

    async refreshAll () {
        await Promise.all([this.refreshBag(), this.refreshPossessions()]);
    },

    showError (message) {
        this.errorMessage = message;

        clearTimeout(this.errorTimer);

        this.errorTimer = setTimeout(() => {
            this.errorMessage = '';
        }, 5000);
    }
});

export function errorMessageFrom (err, fallback) {
    return err?.response?.data?.message || fallback;
}
