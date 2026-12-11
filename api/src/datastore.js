import bcrypt from 'bcrypt';
import config from './config.js';
import pets, { findPet } from './inventory.js';
import { generateHandle, randomId, randomToken, seededRandom } from './util.js';

/*
 * Everything lives in memory and disappears when the store restarts. Each collection is capped and evicts its
 * oldest entries first, so a long load test can't run the store out of memory.
 */

const MAX_ACCOUNTS = 100000;
const MAX_SESSIONS = 100000;
const MAX_ORDERS = 200000;
const MAX_WAIVERS = 50000;
const MAX_REFRESH_TOKENS = 100000;
const MAX_QUESTS = 50000;
const MAX_IDEMPOTENCY_KEYS_PER_ACCOUNT = 50;
const MAX_ORDERS_PER_ACCOUNT = 100;
const MAX_PENDING_REVIEWS = 20000;

const SEEDED_USERNAME = /^bot\d{4}$/;

const accountsByUsername = new Map();
const accountsById = new Map();
const sessions = new Map();
const orders = new Map();
const orderIdsByNumber = new Map();
const waivers = new Map();
const refreshTokens = new Map();
const smugglerKeys = new Map();
const quests = new Map();
const pendingReviews = new Map();

let nextAccountId = 1;
let nextOrderNumber = 10000;
let seededPasswordHash = null;

export const counters = {
    startedAt: Date.now(),
    ordersPlaced: 0,
    petsSold: 0,
    goldSpent: 0,
    contrabandSold: 0,
    questsStarted: 0,
    questsSucceeded: 0,
    questsFailed: 0,
    petsEscaped: 0,
    petsReleased: 0,
    reviewsSubmitted: 0,
    selfDeclaredBots: 0,
    selfDeclaredHumans: 0
};

function cap (map, max) {
    while (map.size > max) {
        map.delete(map.keys().next().value);
    }
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Accounts                                                                                                     */
/* ------------------------------------------------------------------------------------------------------------ */

export function isSeededUsername (username) {
    const match = SEEDED_USERNAME.test(username || '');

    return match && Number(username.slice(3)) >= 1 && Number(username.slice(3)) <= config.seedAccountCount;
}

function newAccount (username, passwordHash, { isBot = false, seeded = false } = {}) {
    const id = nextAccountId++;
    const account = {
        id,
        username,
        password: passwordHash,
        handle: seeded ? `House Bot ${username.slice(3)}` : generateHandle(),
        gold: config.startingGold,
        items: [],
        orderIds: [],
        createdAt: new Date().toISOString(),
        isBot: isBot || seeded,
        seeded,
        sabotage: null,
        smuggler: null,
        activeQuestId: null,
        idempotency: new Map()
    };

    accountsByUsername.set(username, account);
    accountsById.set(id, account);

    if (accountsByUsername.size > MAX_ACCOUNTS) {
        const oldest = accountsByUsername.values().next().value;

        accountsByUsername.delete(oldest.username);
        accountsById.delete(oldest.id);
    }

    return account;
}

export async function createAccount (username, password, { isBot = false } = {}) {
    if (isSeededUsername(username)) {
        throw new Error('That name is reserved for the house bots. Log in as one with the password "dangerous", or pick another name!');
    }

    if (accountsByUsername.has(username)) {
        throw new Error('Username taken!');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Check again, since another request might have registered the same name while we were hashing
    if (accountsByUsername.has(username)) {
        throw new Error('Username taken!');
    }

    if (isBot) {
        counters.selfDeclaredBots++;
    } else {
        counters.selfDeclaredHumans++;
    }

    return newAccount(username, hashedPassword, { isBot });
}

/**
 * Logs in by username and password. The house bots (bot0001 through bot9999) spring into existence the first
 * time someone logs in as one, and get their gold topped up when they're running low.
 */
export async function findAccountByUsernameAndPassword (username, password) {
    let account = accountsByUsername.get(username);

    if (!account && isSeededUsername(username)) {
        if (!seededPasswordHash) {
            seededPasswordHash = await bcrypt.hash(config.seedPassword, 10);
        }

        if (await bcrypt.compare(password, seededPasswordHash)) {
            account = accountsByUsername.get(username) || newAccount(username, seededPasswordHash, { seeded: true });
        }

        return account || null;
    }

    if (!account) {
        return null;
    }

    const isValid = await bcrypt.compare(password, account.password);

    if (isValid && account.seeded && account.gold < 1000) {
        account.gold = config.startingGold;
        account.toppedUp = true;
    }

    return isValid ? account : null;
}

export function findAccountById (id) {
    return accountsById.get(id);
}

export function allAccounts () {
    return accountsByUsername.values();
}

export function accountCount () {
    return accountsByUsername.size;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Sessions                                                                                                     */
/* ------------------------------------------------------------------------------------------------------------ */

export async function createSession (account) {
    const token = randomToken(32);

    sessions.set(token, {
        token,
        account,
        bag: [],
        createdAt: Date.now()
    });

    cap(sessions, MAX_SESSIONS);

    return token;
}

export async function getSession (token) {
    return sessions.get(token);
}

export function peekSession (token) {
    return token ? sessions.get(token) : undefined;
}

export async function deleteSession (token) {
    sessions.delete(token);
}

export function sessionCount () {
    return sessions.size;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Refresh tokens (for the JWT flow)                                                                            */
/* ------------------------------------------------------------------------------------------------------------ */

export function createRefreshToken (sessionToken) {
    const refreshToken = `rt_${randomToken(40)}`;

    refreshTokens.set(refreshToken, { sessionToken, createdAt: Date.now() });
    cap(refreshTokens, MAX_REFRESH_TOKENS);

    return refreshToken;
}

/**
 * Refresh tokens rotate: each one works exactly once.
 */
export function consumeRefreshToken (refreshToken) {
    const entry = refreshTokens.get(refreshToken);

    refreshTokens.delete(refreshToken);

    return entry;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Stock and flash sales                                                                                        */
/* ------------------------------------------------------------------------------------------------------------ */

const stock = new Map();

for (const pet of pets) {
    if (pet.limited) {
        stock.set(pet.id, { remaining: pet.capacity, capacity: pet.capacity, oversold: 0, restockedAt: Date.now() });
    }
}

const flashSale = {
    windowId: null,
    manualStartsAt: null,
    manualEndsAt: null,
    remaining: config.flashSaleStock,
    sold: 0,
    oversold: 0
};

export function restock () {
    const now = Date.now();

    for (const entry of stock.values()) {
        entry.remaining = entry.capacity;
        entry.restockedAt = now;
    }
}

setInterval(restock, config.restockMinutes * 60 * 1000).unref();

export function flashSaleState (now = Date.now()) {
    const everyMs = config.flashSaleEveryMinutes * 60 * 1000;
    const durationMs = config.flashSaleDurationMinutes * 60 * 1000;
    const windowStart = Math.floor(now / everyMs) * everyMs;
    const scheduledActive = now - windowStart < durationMs;
    const manualActive = flashSale.manualEndsAt && now < flashSale.manualEndsAt;

    let startsAt, endsAt, windowId;

    if (manualActive) {
        startsAt = flashSale.manualStartsAt;
        endsAt = flashSale.manualEndsAt;
        windowId = `manual-${startsAt}`;
    } else if (scheduledActive) {
        startsAt = windowStart;
        endsAt = windowStart + durationMs;
        windowId = `scheduled-${windowStart}`;
    }

    // Each new sale starts with a fresh batch of Golden Pocket Rexes
    if (windowId && windowId !== flashSale.windowId) {
        flashSale.windowId = windowId;
        flashSale.remaining = config.flashSaleStock;
        flashSale.sold = 0;
        flashSale.oversold = 0;
    }

    const nextStartsAt = windowStart + everyMs;

    return {
        active: !!(manualActive || scheduledActive),
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
        nextStartsAt: new Date(nextStartsAt).toISOString(),
        petId: 'golden_pocket_rex',
        price: findPet('golden_pocket_rex').price,
        listPrice: findPet('golden_pocket_rex').listPrice,
        stock: Math.max(0, flashSale.remaining),
        capacity: config.flashSaleStock,
        sold: flashSale.sold,
        oversold: flashSale.oversold
    };
}

export function startFlashSale (minutes = config.flashSaleDurationMinutes) {
    const now = Date.now();

    flashSale.manualStartsAt = now;
    flashSale.manualEndsAt = now + minutes * 60 * 1000;

    return flashSaleState(now);
}

/**
 * Returns how many of a pet are left, or null if it's unlimited.
 */
export function stockRemaining (petId) {
    const pet = findPet(petId);

    if (pet?.flashSale) {
        const sale = flashSaleState();

        return sale.active ? sale.stock : 0;
    }

    const entry = stock.get(petId);

    return entry ? Math.max(0, entry.remaining) : null;
}

/**
 * Takes pets out of stock. This deliberately doesn't check whether there's enough left: the caller checked a
 * moment ago, before it awaited something else, which is exactly the bug that oversells under load.
 */
export function takeFromStock (petId, count) {
    const pet = findPet(petId);
    const entry = pet?.flashSale ? flashSale : stock.get(petId);

    if (!entry) {
        return;
    }

    entry.remaining -= count;

    if (pet.flashSale) {
        flashSale.sold += count;
    }

    if (entry.remaining < 0) {
        entry.oversold += Math.min(count, -entry.remaining);
    }
}

export function stockReport () {
    const report = {};

    for (const [petId, entry] of stock.entries()) {
        report[petId] = {
            remaining: Math.max(0, entry.remaining),
            capacity: entry.capacity,
            oversold: entry.oversold,
            restockedAt: new Date(entry.restockedAt).toISOString()
        };
    }

    const sale = flashSaleState();

    report.golden_pocket_rex = {
        remaining: sale.active ? sale.stock : 0,
        capacity: sale.capacity,
        oversold: flashSale.oversold,
        flashSaleActive: sale.active
    };

    return report;
}

export function totalOversold () {
    let total = flashSale.oversold;

    for (const entry of stock.values()) {
        total += entry.oversold;
    }

    return total;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Owned pets                                                                                                   */
/* ------------------------------------------------------------------------------------------------------------ */

export function adoptPet (account, pet) {
    const now = Date.now();
    const instance = {
        id: pet.id,
        name: pet.name,
        type: pet.type,
        price: pet.price,
        danger: pet.danger,
        image: pet.image,
        contraband: !!pet.contraband,
        instanceId: randomId('pet', 10),
        nickname: null,
        adoptedAt: new Date(now).toISOString(),
        lastFedAt: now,
        escapedAt: null
    };

    account.items.push(instance);

    return instance;
}

/**
 * Hunger goes from 0 to 100 over MINUTES_UNTIL_STARVING. A pet that hits 100 escapes.
 */
export function petView (instance, now = Date.now()) {
    const starvingMs = config.minutesUntilStarving * 60 * 1000;
    const elapsed = now - instance.lastFedAt;
    const hunger = Math.min(100, Math.floor(elapsed / starvingMs * 100));

    if (hunger >= 100 && !instance.escapedAt) {
        instance.escapedAt = new Date(instance.lastFedAt + starvingMs).toISOString();
        counters.petsEscaped++;
    }

    const { lastFedAt, ...rest } = instance;

    return {
        ...rest,
        lastFedAt: new Date(lastFedAt).toISOString(),
        hunger,
        mood: instance.escapedAt ? 'escaped' : hunger >= 75 ? 'hangry' : hunger >= 40 ? 'peckish' : 'content',
        escaped: !!instance.escapedAt
    };
}

export function findOwnedPet (account, instanceId) {
    return account.items.find(item => item.instanceId === instanceId);
}

export function releasePet (account, instanceId) {
    const index = account.items.findIndex(item => item.instanceId === instanceId);

    if (index < 0) {
        return null;
    }

    counters.petsReleased++;

    return account.items.splice(index, 1)[0];
}

export function dangerScore (account) {
    return account.items.filter(item => !item.escapedAt).reduce((sum, item) => sum + (item.danger || 0), 0);
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Orders                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------ */

export function createOrder (account, details) {
    const number = `DP-${nextOrderNumber++}`;
    const order = {
        id: randomId('ord', 16),
        number,
        accountId: account.id,
        createdAt: new Date().toISOString(),
        ...details
    };

    orders.set(order.id, order);
    orderIdsByNumber.set(number, order.id);

    if (orders.size > MAX_ORDERS) {
        const oldest = orders.values().next().value;

        orders.delete(oldest.id);
        orderIdsByNumber.delete(oldest.number);
    }

    account.orderIds.push(order.id);

    if (account.orderIds.length > MAX_ORDERS_PER_ACCOUNT) {
        account.orderIds.shift();
    }

    counters.ordersPlaced++;
    counters.petsSold += details.items.length;
    counters.goldSpent += details.total;

    return order;
}

export function findOrder (idOrNumber) {
    return orders.get(idOrNumber) || orders.get(orderIdsByNumber.get(idOrNumber));
}

/**
 * Orders move along on their own as time passes.
 */
export function orderStatus (order, now = Date.now()) {
    const age = now - Date.parse(order.createdAt);

    if (age < 30 * 1000) {
        return { status: 'contained', description: 'Your pets are being sedated and crated.' };
    } else if (age < 3 * 60 * 1000) {
        return { status: 'in_transit', description: `In transit by ${order.shipping.name}. Stand clear of the vehicle.` };
    }

    return { status: 'delivered', description: 'Delivered. The courier is recovering nicely.' };
}

export function accountOrders (account) {
    return account.orderIds.map(id => orders.get(id)).filter(Boolean).reverse();
}

export function orderCount () {
    return orders.size;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Idempotency keys                                                                                             */
/* ------------------------------------------------------------------------------------------------------------ */

export function getIdempotentResponse (account, key) {
    return account.idempotency.get(key);
}

export function setIdempotentResponse (account, key, entry) {
    account.idempotency.set(key, entry);
    cap(account.idempotency, MAX_IDEMPOTENCY_KEYS_PER_ACCOUNT);
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Waivers                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------ */

export function createWaiver (account, details) {
    const waiver = {
        id: randomId('wvr', 12),
        accountId: account.id,
        createdAt: new Date().toISOString(),
        ...details
    };

    waivers.set(waiver.id, waiver);
    cap(waivers, MAX_WAIVERS);

    return waiver;
}

export function findWaiver (id) {
    return waivers.get(id);
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Smuggler keys (for the HMAC-signed Black Market API)                                                         */
/* ------------------------------------------------------------------------------------------------------------ */

export function smugglerCredentials (account) {
    if (!account.smuggler) {
        account.smuggler = {
            keyId: `smg_${randomToken(16)}`,
            secret: randomToken(40)
        };

        smugglerKeys.set(account.smuggler.keyId, account);
    }

    return account.smuggler;
}

export function findAccountBySmugglerKey (keyId) {
    const account = smugglerKeys.get(keyId);

    // The account might have been evicted since
    return account && accountsById.get(account.id) === account ? account : null;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Quests                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------ */

export const QUESTS = [
    {
        type: 'muck_out_the_dragon_stall',
        name: 'Muck Out the Dragon Stall',
        description: 'Somebody has to. Bring a shovel and a fire extinguisher.',
        durationMs: 4000,
        reward: 150,
        failChance: 0
    },
    {
        type: 'feed_the_killer_bees',
        name: 'Feed the Killer Bees',
        description: 'Deliver one (1) flower to the hive and leave quickly.',
        durationMs: 3000,
        reward: 100,
        failChance: 0.1,
        failMessage: 'You were stung 400 times. No gold, but what a story.'
    },
    {
        type: 'groom_the_pampered_poodle',
        name: 'Groom the Pampered Poodle',
        description: 'It wants the usual. Nobody knows what the usual is.',
        durationMs: 5000,
        reward: 200,
        failChance: 0.2,
        failMessage: 'The poodle did not like the cut. Neither will your insurance company.'
    },
    {
        type: 'walk_the_cthulhu_hound',
        name: 'Walk the Cthulhu Hound',
        description: 'A brisk stroll through several adjacent dimensions.',
        durationMs: 6000,
        reward: 250,
        failChance: 0.25,
        failMessage: 'The hound walked you. Into the void. You came back; your gold did not.'
    },
    {
        type: 'recapture_an_escaped_pet',
        name: 'Recapture an Escaped Pet',
        description: 'One of your pets got hungry and left. Go get it, and maybe feed it this time.',
        durationMs: 8000,
        reward: 50,
        failChance: 0,
        requiresEscapedPet: true
    }
];

export function startQuest (account, definition) {
    const quest = {
        id: randomId('qst', 12),
        type: definition.type,
        name: definition.name,
        accountId: account.id,
        startedAt: Date.now(),
        durationMs: definition.durationMs,
        willSucceed: Math.random() >= definition.failChance,
        settled: false,
        outcome: null
    };

    quests.set(quest.id, quest);
    cap(quests, MAX_QUESTS);

    account.activeQuestId = quest.id;
    counters.questsStarted++;

    return quest;
}

export function findQuest (id) {
    return quests.get(id);
}

/**
 * Works out where a quest stands, and pays out the reward the first time anyone looks after it finishes.
 */
export function questView (quest, now = Date.now()) {
    const definition = QUESTS.find(q => q.type === quest.type);
    const elapsed = now - quest.startedAt;
    const progress = Math.min(100, Math.floor(elapsed / quest.durationMs * 100));
    let status;

    if (elapsed < quest.durationMs * 0.1) {
        status = 'pending';
    } else if (elapsed < quest.durationMs) {
        status = 'in_progress';
    } else {
        status = quest.willSucceed ? 'succeeded' : 'failed';
    }

    if ((status === 'succeeded' || status === 'failed') && !quest.settled) {
        quest.settled = true;

        const account = accountsById.get(quest.accountId);

        if (account) {
            if (account.activeQuestId === quest.id) {
                account.activeQuestId = null;
            }

            if (status === 'succeeded') {
                account.gold += definition.reward;
                quest.outcome = `Success! You earned ${definition.reward} gold.`;
                counters.questsSucceeded++;

                if (definition.requiresEscapedPet) {
                    const escaped = account.items.find(item => item.escapedAt);

                    if (escaped) {
                        escaped.escapedAt = null;
                        escaped.lastFedAt = now;
                        quest.outcome = `Success! You recaptured your ${escaped.name} and earned ${definition.reward} gold.`;
                    }
                }
            } else {
                quest.outcome = definition.failMessage;
                counters.questsFailed++;
            }
        }
    }

    return {
        id: quest.id,
        type: quest.type,
        name: quest.name,
        status,
        progress,
        startedAt: new Date(quest.startedAt).toISOString(),
        estimatedCompletionAt: new Date(quest.startedAt + quest.durationMs).toISOString(),
        reward: status === 'succeeded' ? definition.reward : status === 'failed' ? 0 : null,
        outcome: quest.outcome
    };
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Reviews                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------ */

const REVIEW_TEMPLATES = [
    [5, 'Lost two fingers. 5 stars. Would lose two more.'],
    [4, 'The {name} ate my couch, then my other couch. Very loyal, though.'],
    [5, 'Arrived in an armored crate. The crate did not survive. Neither did the porch.'],
    [3, 'Exactly as described. Unfortunately.'],
    [5, 'My landlord moved out. Ten out of ten, rent-free living.'],
    [4, 'Wanted a lap pet. Now I am the lap pet.'],
    [2, 'The waiver was very thorough. I should have read it.'],
    [5, 'Kids love it. Kids fear it. Kids respect it.'],
    [4, 'Customer service was very helpful from behind a very thick door.'],
    [5, 'Had to change my name and move to another country. Worth it.'],
    [3, 'Ordered one. Received one. There are now seven.'],
    [1, 'It is fine. Everything is fine. Please send help.'],
    [4, 'Gentle as a lamb, if the lamb were on fire.'],
    [5, 'The neighbors stopped complaining about my music. The neighbors stopped.'],
    [2, 'Fed it after midnight. Do not feed it after midnight.'],
    [3, 'Insurance did not cover this. Insurance does not cover anything anymore.'],
    [4, 'My cat has filed for emancipation.'],
    [3, 'Five stars for the {name}, one star for the cleanup.'],
    [5, 'I can never go back to goldfish.'],
    [4, 'Sleeps 20 hours a day. The other 4 are a nightmare.'],
    [5, 'Best purchase of my life, and I once bought a volcano.'],
    [1, 'Escaped during unboxing. Still out there. If you see it, run.'],
    [4, 'Ate the delivery driver\'s clipboard. Signed for itself.'],
    [5, 'Took it to the dog park. There is no dog park anymore.'],
    [3, 'A bit much for an apartment. A bit much for a continent, honestly.']
];

const reviewsByPet = new Map();

for (const pet of pets) {
    const random = seededRandom(pet.id);
    const count = 6 + Math.floor(random() * 14);
    const reviews = [];

    for (let i = 0; i < count; i++) {
        const [rating, template] = REVIEW_TEMPLATES[Math.floor(random() * REVIEW_TEMPLATES.length)];
        const daysAgo = Math.floor(random() * 400) + i;

        reviews.push({
            id: `rev_${pet.id}_${i + 1}`,
            petId: pet.id,
            rating,
            body: template.replace('{name}', pet.name),
            author: generateHandle(random),
            verifiedOwner: random() > 0.3,
            status: 'published',
            createdAt: new Date(Date.UTC(2026, 0, 1) - daysAgo * 86400000).toISOString()
        });
    }

    reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    reviewsByPet.set(pet.id, reviews);
}

export function publishedReviews (petId) {
    return reviewsByPet.get(petId) || [];
}

/**
 * New reviews go into a moderation queue that the Plague Rat never gets around to, so only the author ever
 * sees them. That keeps the public pages free of whatever people type in during load tests.
 */
export function submitReview (account, petId, { rating, body }) {
    const review = {
        id: randomId('rev', 12),
        petId,
        rating,
        body,
        author: account.handle,
        accountId: account.id,
        verifiedOwner: account.items.some(item => item.id === petId),
        status: 'pending_moderation',
        createdAt: new Date().toISOString()
    };

    const key = `${account.id}:${petId}`;
    const list = pendingReviews.get(key) || [];

    list.unshift(review);
    list.splice(10);
    pendingReviews.delete(key);
    pendingReviews.set(key, list);
    cap(pendingReviews, MAX_PENDING_REVIEWS);

    counters.reviewsSubmitted++;

    return review;
}

export function pendingReviewsFor (account, petId) {
    return account ? (pendingReviews.get(`${account.id}:${petId}`) || []) : [];
}

export function reviewSummary (petId) {
    const reviews = publishedReviews(petId);
    const total = reviews.reduce((sum, review) => sum + review.rating, 0);

    return {
        count: reviews.length,
        average: reviews.length ? Math.round(total / reviews.length * 10) / 10 : null
    };
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Leaderboard                                                                                                  */
/* ------------------------------------------------------------------------------------------------------------ */

let leaderboardCache = { at: 0, entries: [] };

export function leaderboardEntries () {
    const now = Date.now();

    if (now - leaderboardCache.at > 5000) {
        const entries = [];

        for (const account of accountsByUsername.values()) {
            if (account.items.length === 0 && account.gold === config.startingGold) {
                continue;
            }

            entries.push({
                handle: account.handle,
                dangerScore: dangerScore(account),
                pets: account.items.filter(item => !item.escapedAt).length,
                escapedPets: account.items.filter(item => item.escapedAt).length,
                gold: account.gold,
                isBot: account.isBot,
                memberSince: account.createdAt
            });
        }

        leaderboardCache = { at: now, entries };
    }

    return leaderboardCache.entries;
}

/**
 * One self-declared bot gets the honor each day, chosen by a seed so it doesn't change on every refresh.
 */
export function botOfTheDay () {
    const bots = leaderboardEntries().filter(entry => entry.isBot);

    if (!bots.length) {
        return null;
    }

    const day = new Date().toISOString().slice(0, 10);
    const random = seededRandom(day);

    return bots[Math.floor(random() * bots.length)];
}

export default {
    createAccount,
    findAccountByUsernameAndPassword,
    createSession,
    getSession,
    deleteSession
};
