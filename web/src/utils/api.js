import axios from "axios";

const base = process.env.VUE_APP_API_BASE || 'http://localhost:3001/api';

const http = axios.create({ baseURL: base });

function setAuthorization (token) {
    if (token) {
        http.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
        delete http.defaults.headers.common['Authorization'];
    }
}

export default {
    http,
    init (token) {
        setAuthorization(token);
    },
    async register (username, password) {
        const response = await http.post('/register', { username, password });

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
    async purchase () {
        const response = await http.post('/purchase', {});

        return response.data.status;
    },
    inventory: {
        async list () {
            const response = await http.get('/inventory');

            return response.data;
        },
        async search (q) {
            const response = await http.get('/inventory', { params: { q } });

            return response.data;
        }
    },
    bag: {
        async list () {
            const response = await http.get('/bag');

            return response.data;
        },
        async add (id) {
            const response = await http.post('/bag', { id });

            return response.data;
        },
        async delete (id) {
            const response = await http.delete(`/bag/${id}`);

            return response.data;
        }
    },
    possessions: {
        async get () {
            const response = await http.get('/possessions');

            return response.data;
        }
    }
}
