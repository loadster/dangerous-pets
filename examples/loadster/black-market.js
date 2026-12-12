/*
 * Buys contraband from the Black Market, which only accepts requests signed with HMAC-SHA256.
 * This is a Loadster Code Block: paste it into a code step in a Protocol script, or play it from the CLI:
 *
 *   loadster play -f ./examples/loadster/black-market.js
 *
 * Each request is signed over "METHOD\nPATH\nTIMESTAMP\nBODY" with the smuggler secret, and sends the
 * X-Smuggler-Key, X-Timestamp, and X-Signature headers.
 */

const BASE_URL = 'https://dangerouspetstore.dev';
const username = `bot${String((bot.getBotNumber() % 9999) + 1).padStart(4, '0')}`;

let token;
let smuggler;

// Log in as a house bot
http.post(`${BASE_URL}/api/login`, JSON.stringify({ username, password: 'dangerous' }), {
    headers: { 'Content-Type': 'application/json' },
    validators: [
        response => {
            token = response.json().token;

            return response.status === 200 && !!token;
        }
    ]
});

// Get smuggler credentials with the ordinary bearer token
http.get(`${BASE_URL}/api/black-market/credentials`, {
    headers: { Authorization: `Bearer ${token}` },
    validators: [
        response => {
            smuggler = response.json();

            return !!smuggler.keyId && !!smuggler.secret;
        }
    ]
});

function signedHeaders (method, path, body) {
    const timestamp = String(Date.now());
    const stringToSign = `${method}\n${path}\n${timestamp}\n${body || ''}`;

    return {
        'Content-Type': 'application/json',
        'X-Smuggler-Key': smuggler.keyId,
        'X-Timestamp': timestamp,
        'X-Signature': crypto.hmacsha256hex(stringToSign, smuggler.secret)
    };
}

// Browse the listings
let listings = [];

http.get(`${BASE_URL}/api/black-market/listings`, {
    headers: signedHeaders('GET', '/api/black-market/listings'),
    validators: [
        response => {
            listings = response.json().listings || [];

            return response.status === 200 && listings.length > 0;
        }
    ]
});

// Buy the cheapest thing on offer. The body we sign must be exactly the body we send.
const cheapest = listings.slice().sort((a, b) => a.price - b.price)[0];
const body = JSON.stringify({ id: cheapest.id });

http.post(`${BASE_URL}/api/black-market/purchase`, body, {
    headers: signedHeaders('POST', '/api/black-market/purchase', body),
    validators: [
        response => response.status === 201
    ]
});

console.log(`${username} bought a ${cheapest.name} from the Black Market`);
