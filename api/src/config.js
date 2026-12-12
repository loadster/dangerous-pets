import crypto from 'crypto';

function number(name, fallback) {
    const value = Number(process.env[name]);

    return Number.isFinite(value) && process.env[name] !== '' && process.env[name] !== undefined ? value : fallback;
}

function flag(name, fallback) {
    const value = process.env[name];

    if (value === undefined || value === '') {
        return fallback;
    }

    return !['false', '0', 'off', 'no'].includes(value.toLowerCase());
}

/**
 * Every knob in the store, tunable with environment variables so you can make a private instance behave
 * exactly the way your demo or documentation screenshot needs.
 */
export default {
    port: number('PORT', 3001),
    canonicalHost: process.env.CANONICAL_HOST,

    // Simulated slowness: every API request waits base + perRequest * (requests in flight), up to max
    simulateLoad: flag('SIMULATE_LOAD', true),
    loadBaseMs: number('LOAD_BASE_MS', 50),
    loadPerRequestMs: number('LOAD_PER_REQUEST_MS', 20),
    loadMaxMs: number('LOAD_MAX_MS', 6300),

    // Simulated failures under heavy load (503s past the threshold, and the occasional 500)
    simulateErrors: flag('SIMULATE_ERRORS', true),
    overloadThreshold: number('OVERLOAD_THRESHOLD', 300),

    // Checkout funnels through a single vault lock. Too long a line and the vault jams (503).
    vaultHoldMs: number('VAULT_HOLD_MS', 25),
    vaultMaxQueue: number('VAULT_MAX_QUEUE', 250),

    // Limited-stock pets have a check-then-act race condition that oversells them under load.
    // Set FIX_RACE_CONDITION=true to see what the fixed version looks like.
    fixRaceCondition: flag('FIX_RACE_CONDITION', false),
    restockMinutes: number('RESTOCK_MINUTES', 10),

    // A flash sale on the Golden Pocket Rex starts every so often, for spike testing
    flashSaleEveryMinutes: number('FLASH_SALE_EVERY_MINUTES', 60),
    flashSaleDurationMinutes: number('FLASH_SALE_DURATION_MINUTES', 10),
    flashSaleStock: number('FLASH_SALE_STOCK', 10),

    // Pets get hungry, and a pet left at 100% hunger escapes
    minutesUntilStarving: number('MINUTES_UNTIL_STARVING', 60),

    // Auth
    jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
    jwtTtlSeconds: number('JWT_TTL_SECONDS', 300),
    staffUsername: process.env.STAFF_USERNAME || 'zookeeper',
    staffPassword: process.env.STAFF_PASSWORD || 'feedthebees',
    seedPassword: process.env.SEED_PASSWORD || 'dangerous',
    seedAccountCount: number('SEED_ACCOUNT_COUNT', 9999),
    urlSigningSecret: process.env.URL_SIGNING_SECRET || crypto.randomBytes(32).toString('hex'),

    startingGold: number('STARTING_GOLD', 5000),
    version: process.env.APP_VERSION || '2.0.0'
};
