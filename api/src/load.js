import { performance } from 'perf_hooks';
import config from './config.js';
import pets from './inventory.js';
import { resolveSession } from './auth.js';
import * as metrics from './metrics.js';
import { HttpError, pick, randomBetween, sleep } from './util.js';

/*
 * The store has a few different bottlenecks on purpose, so a load test has something interesting to find:
 *
 *   - Everything slows down as more requests are in flight at once (like a saturated thread pool)
 *   - Searching is extra slow and gets worse under load (like an unindexed full-text query)
 *   - Pet details come from a cache that expires, so some requests are fast and some aren't
 *   - Checkout funnels through a single vault lock, so purchases queue up, and past a point the vault jams
 *   - Past the overload threshold, a growing share of requests fail with 503s, plus the rare 500
 *
 * On top of that, anyone can sabotage their own requests to practice monitoring and alerting, without
 * breaking the store for everybody else.
 */

export const SABOTAGE_MODES = {
    slow: 'Adds 3 seconds to every response',
    sluggish: 'Adds 800 milliseconds to every response',
    jittery: 'Adds a random 0-2 seconds to every response',
    flaky: 'Fails half of all requests with a 500',
    error: 'Fails every request with a 500',
    down: 'Fails every request with a 503, as if the store were down',
    timeout: 'Hangs for 65 seconds, then gives up with a 504',
    garbage: 'Responds 200 OK with a corrupt JSON body (a good reason to validate more than the status code)',
    teapot: 'Responds 418, because one of the pets is a teapot now'
};

// Seeing and disarming your own sabotage always works, or you could lock yourself out
const SABOTAGE_EXEMPT = ['/api/account', '/api/account/sabotage'];

function sabotageFor (req) {
    const explicit = req.get('X-Sabotage') || req.query.sabotage;

    if (explicit) {
        return String(explicit).toLowerCase();
    }

    // Sabotage can also be switched on for a whole account, for browser scripts that can't set headers
    if (req.headers.authorization) {
        const { session } = resolveSession(req);
        const sabotage = session?.account?.sabotage;

        if (sabotage && Date.parse(sabotage.until) > Date.now()) {
            return sabotage.mode;
        }
    }

    return null;
}

function sendError (res, status, message, headers = {}) {
    res.set(headers);

    if (res.req.originalUrl.startsWith('/api')) {
        res.status(status).json({ message });
    } else {
        res.status(status).type('text/html').send(`<html><body><h1>${status}</h1><p>${message}</p></body></html>`);
    }
}

/**
 * Applies sabotage to a request. Returns true if it already sent a response.
 */
export async function applySabotage (req, res, mode) {
    if (!mode) {
        return false;
    }

    if (!SABOTAGE_MODES[mode]) {
        res.status(400).json({ message: `Unknown sabotage mode "${mode}"`, modes: SABOTAGE_MODES });
        return true;
    }

    res.set('X-Sabotaged', mode);

    switch (mode) {
        case 'slow':
            await sleep(3000);
            return false;
        case 'sluggish':
            await sleep(800);
            return false;
        case 'jittery':
            await sleep(randomBetween(0, 2000));
            return false;
        case 'flaky':
            if (Math.random() < 0.5) {
                sendError(res, 500, 'Sabotaged: this request flaked out (X-Sabotage: flaky)');
                return true;
            }

            return false;
        case 'error':
            sendError(res, 500, 'Sabotaged: something broke on purpose (X-Sabotage: error)');
            return true;
        case 'down':
            sendError(res, 503, 'Sabotaged: the store is down (X-Sabotage: down)', { 'Retry-After': '30' });
            return true;
        case 'timeout':
            await sleep(65000);
            sendError(res, 504, 'Sabotaged: gave up waiting (X-Sabotage: timeout)');
            return true;
        case 'garbage':
            res.status(200).type('application/json').send('{"pets": [{"id": "bearded_tiger", "name": "Bearded Ti');
            return true;
        case 'teapot':
            sendError(res, 418, 'I\'m a teapot. Also a dragon. It\'s complicated. (X-Sabotage: teapot)');
            return true;
    }

    return false;
}

/**
 * Express middleware for every API and Classic storefront request.
 */
export async function loadSimulation (req, res, next) {
    const startedAt = performance.now();

    metrics.requestStarted();

    // Count each request out exactly once, whether it finished or the client gave up first
    let counted = false;
    const done = finished => {
        if (!counted) {
            counted = true;
            metrics.requestEnded(performance.now() - startedAt, finished ? res.statusCode : 0);
        }
    };

    res.on('finish', () => done(true));
    res.on('close', () => done(res.writableFinished));

    const inFlight = metrics.live.inFlight;
    const panic = metrics.panic(inFlight);

    res.set('X-Pet-Panic', panic.level);

    if (panic.level === 'rampage' && Math.random() < 0.1) {
        res.set('X-Escaped-Pet', pick(pets).name);
    }

    if (config.simulateLoad) {
        const delay = config.loadBaseMs + Math.min(inFlight * config.loadPerRequestMs, config.loadMaxMs);

        res.set('Server-Timing', `queue;desc="Waiting behind ${inFlight - 1} other requests";dur=${delay}`);

        await sleep(delay);
    }

    if (!SABOTAGE_EXEMPT.includes(req.path) && !SABOTAGE_EXEMPT.includes(req.originalUrl.split('?')[0])) {
        if (await applySabotage(req, res, sabotageFor(req))) {
            return;
        }
    }

    if (config.simulateErrors) {
        const threshold = config.overloadThreshold;
        const current = metrics.live.inFlight;

        if (current > threshold && Math.random() < Math.min(0.4, (current - threshold) / 1500)) {
            return sendError(res, 503, 'Too many dangerous animals in the building. Please try again shortly.', { 'Retry-After': '2' });
        }

        if (current > threshold / 2 && Math.random() < 0.002) {
            return sendError(res, 500, 'A Plague Rat chewed through a cable. Please try again.');
        }
    }

    next();
}

/**
 * Searching pretends to be an unindexed full-text query: slow, and slower under load.
 */
export async function searchCost () {
    if (config.simulateLoad) {
        await sleep(150 + randomBetween(0, 150) + Math.min(metrics.live.inFlight * 3, 3000));
    }
}

const bestiaryCache = new Map();
const BESTIARY_TTL_MS = 30 * 1000;

/**
 * Pet details come from "the bestiary", fronted by a cache with a 30 second TTL. Misses are slow.
 */
export async function bestiaryLookup (petId) {
    const now = Date.now();
    const expiresAt = bestiaryCache.get(petId);

    if (expiresAt && expiresAt > now) {
        return 'HIT';
    }

    if (config.simulateLoad) {
        await sleep(250 + randomBetween(0, 100));
    }

    bestiaryCache.set(petId, Date.now() + BESTIARY_TTL_MS);

    return 'MISS';
}

let vaultTail = Promise.resolve();
let vaultWaiting = 0;
let vaultJams = 0;

/**
 * Runs fn while holding the one and only vault lock. Every checkout goes through here, one at a time.
 */
export async function withVaultLock (fn) {
    if (vaultWaiting >= config.vaultMaxQueue) {
        vaultJams++;

        throw new HttpError(503, 'The vault is jammed! Too many pets checking out at once. Try again shortly.',
            { vaultQueue: vaultWaiting }, { 'Retry-After': '5' });
    }

    vaultWaiting++;

    const previous = vaultTail;
    let release;

    vaultTail = new Promise(resolve => {
        release = resolve;
    });

    await previous;

    vaultWaiting--;

    try {
        const result = await fn();

        if (config.vaultHoldMs > 0) {
            await sleep(config.vaultHoldMs);
        }

        return result;
    } finally {
        release();
    }
}

export function vaultStatus () {
    return {
        queue: vaultWaiting,
        maxQueue: config.vaultMaxQueue,
        jams: vaultJams
    };
}
