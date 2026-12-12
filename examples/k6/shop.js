import http from 'k6/http';
import { check, group, sleep } from 'k6';

/*
 * A k6 version of the shopping journey, for trying Loadster's k6 importer (Scripts → Create Script → Import Script).
 * Run it with k6 itself too: k6 run examples/k6/shop.js
 */

export const options = {
    vus: 10,
    duration: '1m',
    thresholds: {
        http_req_failed: ['rate<0.05'],
        http_req_duration: ['p(95)<2000']
    }
};

const BASE_URL = __ENV.BASE_URL || 'https://dangerouspetstore.dev';

export default function () {
    const username = `bot${String((__VU % 9999) + 1).padStart(4, '0')}`;
    let token;

    group('log in', () => {
        const res = http.post(`${BASE_URL}/api/login`, JSON.stringify({ username, password: 'dangerous' }), {
            headers: { 'Content-Type': 'application/json' }
        });

        check(res, { 'logged in': r => r.status === 200 });
        token = res.json('token');
    });

    const auth = { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };

    group('browse', () => {
        const res = http.get(`${BASE_URL}/api/inventory?q=dragon`);

        check(res, { 'found dragons': r => r.status === 200 && r.json('#') > 0 });
        sleep(1);
    });

    group('adopt', () => {
        http.post(`${BASE_URL}/api/bag`, JSON.stringify({ id: 'mad_doge' }), auth);

        const res = http.post(`${BASE_URL}/api/orders`, JSON.stringify({ shipping: 'hand_delivery', insurance: 'none' }), auth);

        check(res, {
            'order placed': r => r.status === 201,
            'has an order number': r => /^DP-\d+$/.test(r.json('orderNumber'))
        });
    });

    sleep(2);
}
