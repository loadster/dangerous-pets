import { reactive } from 'vue';
import api from '@/utils/api';

const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';

/**
 * A tiny shared store for the shopper: their token, bag, possessions, and the store's mood.
 */
export const store = reactive({
    token: null,
    bag: [],
    possessions: {
        gold: 0,
        items: []
    },
    account: null,
    errorMessage: '',
    noticeMessage: '',
    panic: 'calm',
    escapedPet: null,
    sound: false,

    // Loadster's bots (and most automation) announce themselves one way or another
    isBot: (typeof navigator !== 'undefined' && navigator.webdriver) || /HeadlessChrome|Loadster|Playwright|bot\b/i.test(userAgent),

    get loggedIn () {
        return !!this.token;
    },

    get bagTotal () {
        return this.bag.reduce((sum, pet) => sum + (pet.price || 0), 0);
    },

    init () {
        this.token = localStorage.getItem('token');
        this.sound = localStorage.getItem('sound') === 'on';

        api.init(this.token);

        api.onResponse(headers => {
            if (headers['x-pet-panic']) {
                this.panic = headers['x-pet-panic'];
            }

            if (headers['x-escaped-pet'] && !this.escapedPet) {
                this.escapedPet = headers['x-escaped-pet'];

                setTimeout(() => {
                    this.escapedPet = null;
                }, 6000);
            }
        });

        api.onUnauthorized(() => {
            if (this.token) {
                this.setToken(null);
                this.showError('Your session ended. Please log in again.');
            }
        });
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
            this.account = null;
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

    async refreshAccount () {
        this.account = await api.account.get();
    },

    async refreshAll () {
        await Promise.all([this.refreshBag(), this.refreshPossessions()]);
    },

    toggleSound () {
        this.sound = !this.sound;
        localStorage.setItem('sound', this.sound ? 'on' : 'off');
    },

    showError (message) {
        this.errorMessage = message;

        clearTimeout(this.errorTimer);

        this.errorTimer = setTimeout(() => {
            this.errorMessage = '';
        }, 5000);
    },

    showNotice (message) {
        this.noticeMessage = message;

        clearTimeout(this.noticeTimer);

        this.noticeTimer = setTimeout(() => {
            this.noticeMessage = '';
        }, 4000);
    }
});

export function errorMessageFrom (err, fallback) {
    return err?.response?.data?.message || fallback;
}
