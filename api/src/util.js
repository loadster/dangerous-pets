import crypto from 'crypto';

const TOKEN_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function sleep (ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export function randomToken (length = 32) {
    const bytes = crypto.randomBytes(length);
    let token = '';

    for (let i = 0; i < length; i++) {
        token += TOKEN_CHARS.charAt(bytes[i] % TOKEN_CHARS.length);
    }

    return token;
}

export function randomId (prefix, length = 12) {
    return `${prefix}_${randomToken(length)}`;
}

export function randomBetween (min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

export function pick (array) {
    return array[Math.floor(Math.random() * array.length)];
}

/**
 * A small seeded PRNG, so seeded reviews and the Bot of the Day are stable across restarts.
 */
export function seededRandom (seed) {
    let h = 1779033703 ^ String(seed).length;

    for (let i = 0; i < String(seed).length; i++) {
        h = Math.imul(h ^ String(seed).charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }

    return function () {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;

        return (h >>> 0) / 4294967296;
    };
}

const HANDLE_ADJECTIVES = [
    'Reckless', 'Fearless', 'Bandaged', 'Twitchy', 'Unbothered', 'Singed', 'Sleepless', 'Lucky', 'Doomed',
    'Gleeful', 'Itchy', 'Bitten', 'Brave', 'Frazzled', 'Uninsured', 'Optimistic', 'Scorched', 'Nine-Fingered'
];

const HANDLE_NOUNS = [
    'Ratwrangler', 'Dragonsitter', 'Beekeeper', 'Houndwalker', 'Raccoon Whisperer', 'Keeper', 'Tamer',
    'Handler', 'Zookeeper', 'Snackgiver', 'Poodle Groomer', 'Rex Rancher', 'Ram Rider', 'Doge Trainer'
];

/**
 * Shoppers show up in public places (the leaderboard, reviews) under a generated handle instead of the
 * username they typed, so nobody can put anything rude on the leaderboard.
 */
export function generateHandle (random = Math.random) {
    const adjective = HANDLE_ADJECTIVES[Math.floor(random() * HANDLE_ADJECTIVES.length)];
    const noun = HANDLE_NOUNS[Math.floor(random() * HANDLE_NOUNS.length)];
    const number = 1000 + Math.floor(random() * 9000);

    return `${adjective} ${noun} #${number}`;
}

export function escapeHtml (value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function escapeXml (value) {
    return escapeHtml(value);
}

export function timingSafeEqual (a, b) {
    const bufferA = Buffer.from(String(a));
    const bufferB = Buffer.from(String(b));

    return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
}

/**
 * Wraps an async Express handler so a rejected promise reaches the error handler instead of hanging.
 */
export function ah (fn) {
    return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/**
 * An error that carries an HTTP status and optional extra fields for the JSON body.
 */
export class HttpError extends Error {
    constructor (status, message, extra = {}, headers = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
        this.headers = headers;
    }
}
