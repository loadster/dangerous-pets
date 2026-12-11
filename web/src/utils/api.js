import axios from "axios";

const base = process.env.VUE_APP_API_BASE || 'http://localhost:3001/api';

const http = axios.create({ baseURL: base });

const listeners = {
    response: [],
    unauthorized: []
};

function setAuthorization (token) {
    if (token) {
        http.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
        delete http.defaults.headers.common['Authorization'];
    }
}

// Every API response carries the store's panic level (and sometimes an escaped pet) in its headers
http.interceptors.response.use(response => {
    listeners.response.forEach(fn => fn(response.headers));

    return response;
}, error => {
    if (error.response) {
        listeners.response.forEach(fn => fn(error.response.headers));

        if (error.response.status === 401 && error.config?.headers?.Authorization) {
            listeners.unauthorized.forEach(fn => fn(error));
        }
    }

    return Promise.reject(error);
});

const data = promise => promise.then(response => response.data);

export default {
    base,
    http,
    onResponse (fn) {
        listeners.response.push(fn);
    },
    onUnauthorized (fn) {
        listeners.unauthorized.push(fn);
    },
    init (token) {
        setAuthorization(token);
    },
    async register (username, password, bot = false) {
        const response = await http.post('/register', { username, password, bot });

        setAuthorization(response.data.token);

        return response.data.token;
    },
    async login (username, password) {
        const response = await http.post('/login', { username, password });

        setAuthorization(response.data.token);

        return response.data.token;
    },
    async logout () {
        try {
            await http.post('/logout');
        } finally {
            setAuthorization(null);
        }
    },
    async purchase (options = {}) {
        return data(http.post('/orders', options));
    },
    account: {
        get: () => data(http.get('/account')),
        sabotage: (mode, minutes) => data(http.put('/account/sabotage', { mode, minutes })),
        disarm: () => data(http.delete('/account/sabotage')),
        sabotageModes: () => data(http.get('/sabotage'))
    },
    inventory: {
        list: (params = {}) => data(http.get('/inventory', { params })),
        search: (q, params = {}) => data(http.get('/inventory', { params: { ...params, q } })),
        types: () => data(http.get('/pet-types'))
    },
    pets: {
        get: id => data(http.get(`/pets/${id}`)),
        reviews: (id, page = 1, pageSize = 5) => data(http.get(`/pets/${id}/reviews`, { params: { page, pageSize } })),
        review: (id, rating, body) => data(http.post(`/pets/${id}/reviews`, { rating, body }))
    },
    flashSale: () => data(http.get('/flash-sale')),
    bag: {
        list: () => data(http.get('/bag')),
        add: id => data(http.post('/bag', { id })),
        delete: id => data(http.delete(`/bag/${id}`))
    },
    checkout: {
        shippingMethods: () => data(http.get('/shipping-methods')),
        insurancePlans: () => data(http.get('/insurance-plans')),
        signWaiver (signedBy, file) {
            if (file) {
                const form = new FormData();

                form.append('signedBy', signedBy);
                form.append('waiver', file);

                return data(http.post('/waivers', form));
            }

            return data(http.post('/waivers', { signedBy, accepted: true }));
        }
    },
    orders: {
        list: () => data(http.get('/orders')),
        get: id => data(http.get(`/orders/${id}`))
    },
    possessions: {
        get: () => data(http.get('/possessions')),
        rename: (instanceId, nickname) => data(http.patch(`/possessions/${instanceId}`, { nickname })),
        feed: instanceId => data(http.post(`/possessions/${instanceId}/feed`)),
        release: instanceId => data(http.delete(`/possessions/${instanceId}`))
    },
    quests: {
        list: () => data(http.get('/quests')),
        start: type => data(http.post('/quests', { type })),
        get: id => data(http.get(`/quests/${id}`))
    },
    leaderboard: (by = 'danger', limit = 20) => data(http.get('/leaderboard', { params: { by, limit } })),
    status: () => data(http.get('/status')),
    blackMarket: {
        credentials: () => data(http.get('/black-market/credentials')),
        // Signed requests deliberately skip the shared client, so they carry only the smuggler headers
        signedRequest: (method, path, headers, body) => data(axios({ method, url: `${base}${path.replace(/^\/api/, '')}`, headers, data: body }))
    }
}
