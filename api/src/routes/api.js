import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import multer from 'multer';
import config from '../config.js';
import * as datastore from '../datastore.js';
import pets, { findPet, PET_TYPES } from '../inventory.js';
import { authenticate, issueAccessToken, optionalAuth, verifyUrlSignature } from '../auth.js';
import { bestiaryLookup, SABOTAGE_MODES, searchCost } from '../load.js';
import { checkCanAddToBag, INSURANCE, orderView, placeOrder, SHIPPING } from '../checkout.js';
import { ah, escapeXml, HttpError, pick } from '../util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const imagesPath = path.join(__dirname, '../../../web/public/images');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1 } });

/* ------------------------------------------------------------------------------------------------------------ */
/* Helpers                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------ */

export function publicPet (pet) {
    const stock = datastore.stockRemaining(pet.id);
    const sale = pet.flashSale ? datastore.flashSaleState() : null;

    return {
        ...pet,
        stock,
        available: pet.flashSale ? sale.active && sale.stock > 0 : stock === null || stock > 0,
        ...(sale ? { flashSaleActive: sale.active, nextFlashSaleAt: sale.active ? null : sale.nextStartsAt } : {})
    };
}

function filterAndSortPets (query) {
    let result = pets;
    const q = query.q?.toLowerCase();
    const type = query.type?.toLowerCase();

    if (q) {
        result = result.filter(pet => pet.name.toLowerCase().includes(q) || pet.type.toLowerCase().includes(q));
    }

    if (type) {
        result = result.filter(pet => pet.type.toLowerCase() === type);
    }

    const sorters = {
        price_asc: (a, b) => a.price - b.price,
        price_desc: (a, b) => b.price - a.price,
        danger_desc: (a, b) => b.danger - a.danger || a.price - b.price,
        name: (a, b) => a.name.localeCompare(b.name)
    };

    if (query.sort) {
        if (!sorters[query.sort]) {
            throw new HttpError(400, `Unknown sort "${query.sort}"`, { allowed: Object.keys(sorters) });
        }

        result = [...result].sort(sorters[query.sort]);
    }

    return result.map(publicPet);
}

function inventoryXml (list) {
    const items = list.map(pet => [
        `  <pet id="${escapeXml(pet.id)}" available="${pet.available}">`,
        `    <name>${escapeXml(pet.name)}</name>`,
        `    <type>${escapeXml(pet.type)}</type>`,
        `    <price currency="gold">${pet.price}</price>`,
        `    <danger max="10">${pet.danger}</danger>`,
        `    <temperament>${escapeXml(pet.temperament)}</temperament>`,
        `    <stock>${pet.stock === null ? 'unlimited' : pet.stock}</stock>`,
        `    <image>${escapeXml(pet.image)}</image>`,
        '  </pet>'
    ].join('\n'));

    return `<?xml version="1.0" encoding="UTF-8"?>\n<inventory count="${list.length}">\n${items.join('\n')}\n</inventory>\n`;
}

function accountView (account) {
    return {
        username: account.username,
        handle: account.handle,
        gold: account.gold,
        isBot: account.isBot,
        createdAt: account.createdAt,
        pets: account.items.filter(item => !item.escapedAt).length,
        escapedPets: account.items.filter(item => item.escapedAt).length,
        dangerScore: datastore.dangerScore(account),
        orders: account.orderIds.length,
        activeQuestId: account.activeQuestId,
        sabotage: account.sabotage && Date.parse(account.sabotage.until) > Date.now() ? account.sabotage : null
    };
}

function requireBody (req) {
    return req.body || {};
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Accounts and tokens                                                                                          */
/* ------------------------------------------------------------------------------------------------------------ */

// Register an account with username and password
router.post('/register', ah(async (req, res) => {
    const { username, password, bot } = requireBody(req);

    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    if (typeof username !== 'string' || username.length < 3 || username.length > 50) {
        return res.status(400).json({ message: 'Username must be between 3 and 50 characters' });
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 100) {
        return res.status(400).json({ message: 'Password must be between 6 and 100 characters' });
    }

    try {
        const account = await datastore.createAccount(username, password, { isBot: bot === true || bot === 'true' || bot === 'on' });
        const token = await datastore.createSession(account);

        return res.status(201).json({ message: 'Account created!', token, handle: account.handle });
    } catch (err) {
        return res.status(409).json({ message: err.message });
    }
}));

// Log in to an existing account by username and password
router.post('/login', ah(async (req, res) => {
    const { username, password } = requireBody(req);

    if (!username || !password) {
        return res.status(400).json({ message: 'Username and password are required' });
    }

    const account = await datastore.findAccountByUsernameAndPassword(String(username), String(password));

    if (!account) {
        return res.status(401).json({ message: 'Invalid credentials!' });
    }

    const token = await datastore.createSession(account);
    const body = { message: 'Login successful!', token };

    if (account.toppedUp) {
        account.toppedUp = false;
        body.notice = 'The Bot Benevolent Fund topped up your gold.';
    }

    res.status(200).json(body);
}));

// End the session so the token stops working
router.post('/logout', authenticate, ah(async (req, res) => {
    await datastore.deleteSession(req.token);

    res.json({ message: 'Logged out. The pets will miss you.' });
}));

// OAuth2-style token endpoint: short-lived JWT access tokens and rotating refresh tokens
router.post('/token', ah(async (req, res) => {
    const body = requireBody(req);
    const grantType = body.grant_type;
    let account, sessionToken;

    if (grantType === 'password') {
        if (!body.username || !body.password) {
            return res.status(400).json({ error: 'invalid_request', message: 'username and password are required' });
        }

        account = await datastore.findAccountByUsernameAndPassword(String(body.username), String(body.password));

        if (!account) {
            return res.status(400).json({ error: 'invalid_grant', message: 'Invalid credentials!' });
        }

        sessionToken = await datastore.createSession(account);
    } else if (grantType === 'refresh_token') {
        const entry = body.refresh_token && datastore.consumeRefreshToken(String(body.refresh_token));
        const session = entry && await datastore.getSession(entry.sessionToken);

        if (!session) {
            return res.status(400).json({ error: 'invalid_grant', message: 'That refresh token is invalid, expired, or already used. Refresh tokens work once.' });
        }

        account = session.account;
        sessionToken = entry.sessionToken;
    } else {
        return res.status(400).json({ error: 'unsupported_grant_type', message: 'grant_type must be "password" or "refresh_token"' });
    }

    res.set('Cache-Control', 'no-store');
    res.json({
        access_token: issueAccessToken(account, sessionToken),
        token_type: 'Bearer',
        expires_in: config.jwtTtlSeconds,
        refresh_token: datastore.createRefreshToken(sessionToken),
        scope: 'shop'
    });
}));

router.get('/account', authenticate, (req, res) => {
    res.json(accountView(req.account));
});

router.get('/sabotage', (req, res) => {
    res.json({
        message: 'Sabotage your own requests with an X-Sabotage header, a ?sabotage= query parameter, or PUT /api/account/sabotage.',
        modes: SABOTAGE_MODES
    });
});

router.put('/account/sabotage', authenticate, (req, res) => {
    const { mode, minutes = 60 } = requireBody(req);

    if (!SABOTAGE_MODES[mode]) {
        return res.status(422).json({ message: `Unknown sabotage mode "${mode}"`, modes: SABOTAGE_MODES });
    }

    const duration = Math.min(Math.max(Number(minutes) || 60, 1), 24 * 60);

    req.account.sabotage = { mode, until: new Date(Date.now() + duration * 60000).toISOString() };

    res.json({ message: `Sabotage armed: ${SABOTAGE_MODES[mode]}. It applies to every request with your token.`, sabotage: req.account.sabotage });
});

router.delete('/account/sabotage', authenticate, (req, res) => {
    req.account.sabotage = null;

    res.json({ message: 'Sabotage disarmed. Everything is (relatively) normal again.' });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Catalog                                                                                                      */
/* ------------------------------------------------------------------------------------------------------------ */

// List all items available (public, so anonymous shoppers and monitors can browse)
router.get('/inventory', ah(async (req, res) => {
    if (req.query.q) {
        await searchCost();
    }

    let list = filterAndSortPets(req.query);

    if (req.accepts(['json', 'xml']) === 'xml') {
        return res.type('application/xml').send(inventoryXml(list));
    }

    // Pagination is opt-in, so the response stays a plain array either way
    if (req.query.page || req.query.pageSize) {
        const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 6, 1), 50);
        const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
        const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), totalPages);
        const link = (p) => {
            const params = new URLSearchParams({ ...req.query, page: p, pageSize });

            return `</api/inventory?${params}>`;
        };
        const links = [`${link(1)}; rel="first"`, `${link(totalPages)}; rel="last"`];

        if (page > 1) {
            links.push(`${link(page - 1)}; rel="prev"`);
        }

        if (page < totalPages) {
            links.push(`${link(page + 1)}; rel="next"`);
        }

        res.set('X-Total-Count', String(list.length));
        res.set('Link', links.join(', '));

        list = list.slice((page - 1) * pageSize, page * pageSize);
    }

    res.json(list);
}));

router.get('/inventory.xml', ah(async (req, res) => {
    if (req.query.q) {
        await searchCost();
    }

    res.type('application/xml').send(inventoryXml(filterAndSortPets(req.query)));
}));

router.get('/pet-types', (req, res) => {
    res.json(PET_TYPES);
});

// Feeling lucky? Redirects to a random pet, so there's something to capture from the Location header.
router.get('/pets/random', (req, res) => {
    res.redirect(302, `/api/pets/${pick(pets).id}`);
});

router.get('/pets/:id', ah(async (req, res) => {
    const pet = findPet(req.params.id);

    if (!pet) {
        return res.status(404).json({ message: `No pet called "${req.params.id}". It may have escaped.` });
    }

    res.set('X-Cache', await bestiaryLookup(pet.id));
    res.json({
        ...publicPet(pet),
        reviews: datastore.reviewSummary(pet.id),
        links: {
            self: `/api/pets/${pet.id}`,
            reviews: `/api/pets/${pet.id}/reviews`,
            image: pet.image
        }
    });
}));

router.get('/pets/:id/reviews', optionalAuth, (req, res) => {
    const pet = findPet(req.params.id);

    if (!pet) {
        return res.status(404).json({ message: `No pet called "${req.params.id}".` });
    }

    const published = datastore.publishedReviews(pet.id);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 5, 1), 50);
    const totalPages = Math.max(1, Math.ceil(published.length / pageSize));
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const url = p => `/api/pets/${pet.id}/reviews?page=${p}&pageSize=${pageSize}`;
    const next = page < totalPages ? url(page + 1) : null;
    const prev = page > 1 ? url(page - 1) : null;
    const links = [next && `<${next}>; rel="next"`, prev && `<${prev}>; rel="prev"`].filter(Boolean);

    if (links.length) {
        res.set('Link', links.join(', '));
    }

    res.json({
        petId: pet.id,
        page,
        pageSize,
        total: published.length,
        totalPages,
        ...datastore.reviewSummary(pet.id),
        yourPendingReviews: page === 1 ? datastore.pendingReviewsFor(req.account, pet.id) : [],
        reviews: published.slice((page - 1) * pageSize, page * pageSize),
        next,
        prev
    });
});

router.post('/pets/:id/reviews', authenticate, (req, res) => {
    const pet = findPet(req.params.id);

    if (!pet) {
        return res.status(404).json({ message: `No pet called "${req.params.id}".` });
    }

    const { rating, body } = requireBody(req);
    const errors = [];
    const stars = Number(rating);

    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
        errors.push({ field: 'rating', message: 'Rating must be a whole number from 1 to 5' });
    }

    if (typeof body !== 'string' || body.trim().length < 3 || body.length > 500) {
        errors.push({ field: 'body', message: 'Review must be between 3 and 500 characters' });
    }

    if (errors.length) {
        return res.status(422).json({ message: 'That review has problems', errors });
    }

    const review = datastore.submitReview(req.account, pet.id, { rating: stars, body: body.trim() });

    res.status(201)
        .location(`/api/pets/${pet.id}/reviews`)
        .json({ message: 'Thanks! Your review is awaiting moderation by the Plague Rat. Only you can see it for now.', review });
});

router.get('/flash-sale', (req, res) => {
    const sale = datastore.flashSaleState();

    res.json({ ...sale, pet: publicPet(findPet(sale.petId)) });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Bag and checkout                                                                                             */
/* ------------------------------------------------------------------------------------------------------------ */

// View the bag
router.get('/bag', authenticate, (req, res) => {
    res.json(req.session.bag);
});

// Add an item to the bag
router.post('/bag', authenticate, (req, res) => {
    const id = requireBody(req).id;
    const item = findPet(id);

    if (!item) {
        return res.status(404).json({ message: 'Item not found' });
    }

    try {
        checkCanAddToBag(item, req.session.bag);
    } catch (err) {
        return res.status(err.status || 409).json({ message: err.message, ...err.extra });
    }

    req.session.bag.push(item);
    res.json(req.session.bag);
});

// Empty the bag
router.delete('/bag', authenticate, (req, res) => {
    req.session.bag.splice(0);
    res.json(req.session.bag);
});

// Remove an item from the bag
router.delete('/bag/:id', authenticate, (req, res) => {
    const id = req.params.id || '';
    const index = req.session.bag.findIndex(item => item.id === id);

    if (index > -1) {
        req.session.bag.splice(index, 1);
        res.json(req.session.bag);
    } else {
        res.status(404).json({ message: 'Item not found in bag' });
    }
});

router.get('/shipping-methods', (req, res) => {
    res.json(Object.entries(SHIPPING).map(([method, details]) => ({ method, ...details })));
});

router.get('/insurance-plans', (req, res) => {
    res.json(Object.entries(INSURANCE).map(([plan, details]) => ({ plan, ...details })));
});

// Purchase the items in the bag with gold. POST /api/purchase is the original; POST /api/orders is the same thing.
const purchase = ah(async (req, res) => {
    const account = req.account;
    const idempotencyKey = req.get('Idempotency-Key');

    if (idempotencyKey) {
        const previous = datastore.getIdempotentResponse(account, idempotencyKey);

        if (previous?.inFlight) {
            return res.status(409).json({ message: 'A request with this Idempotency-Key is still being processed.' });
        }

        if (previous) {
            res.set('Idempotent-Replayed', 'true');

            if (previous.location) {
                res.location(previous.location);
            }

            return res.status(previous.status).json(previous.body);
        }

        datastore.setIdempotentResponse(account, idempotencyKey, { inFlight: true });
    }

    try {
        const body = requireBody(req);
        const { order, adopted } = await placeOrder(account, req.session.bag, {
            shipping: body.shipping,
            insurance: body.insurance,
            waiver: body.waiver,
            waiverId: body.waiverId
        });

        const location = `/api/orders/${order.id}`;
        const response = {
            status: 'success',
            message: `Order ${order.number} placed! Your pets are being sedated for shipping.`,
            orderId: order.id,
            orderNumber: order.number,
            total: order.total,
            goldRemaining: account.gold,
            pets: adopted.map(pet => datastore.petView(pet)),
            warnings: order.warnings,
            order: orderView(order)
        };

        if (idempotencyKey) {
            datastore.setIdempotentResponse(account, idempotencyKey, { status: 201, body: response, location });
        }

        res.status(201).location(location).json(response);
    } catch (err) {
        if (idempotencyKey) {
            datastore.setIdempotentResponse(account, idempotencyKey, null);
            account.idempotency.delete(idempotencyKey);
        }

        throw err;
    }
});

router.post('/purchase', authenticate, purchase);
router.post('/orders', authenticate, purchase);

router.get('/orders', authenticate, (req, res) => {
    res.json(datastore.accountOrders(req.account).map(orderView));
});

router.get('/orders/:id/certificate.svg', (req, res) => {
    const order = datastore.findOrder(req.params.id);
    const path = `/api/orders/${req.params.id}/certificate.svg`;

    if (!order || !verifyUrlSignature(path, req.query.sig)) {
        return res.status(403).type('text/plain').send('This certificate link is invalid. Get a fresh one from your order.');
    }

    res.type('image/svg+xml').set('Cache-Control', 'private, max-age=3600').send(certificateSvg(order));
});

router.get('/orders/:id', authenticate, (req, res) => {
    const order = datastore.findOrder(req.params.id);

    if (!order || order.accountId !== req.account.id) {
        return res.status(404).json({ message: 'Order not found' });
    }

    res.json(orderView(order));
});

router.delete('/orders/:id', authenticate, (req, res) => {
    const order = datastore.findOrder(req.params.id);

    if (!order || order.accountId !== req.account.id) {
        return res.status(404).json({ message: 'Order not found' });
    }

    res.status(410).json({ message: 'No returns. Ever. It says so in the waiver.', orderNumber: order.number });
});

// Sign a liability waiver, either as JSON or by uploading a signed copy (multipart/form-data, field "waiver")
router.post('/waivers', authenticate, upload.single('waiver'), (req, res) => {
    const body = requireBody(req);
    const signedBy = String(body.signedBy || '').trim().slice(0, 100);

    if (!signedBy) {
        return res.status(422).json({ message: 'signedBy is required. Someone has to take responsibility.', errors: [{ field: 'signedBy', message: 'Required' }] });
    }

    if (!req.file && !(body.accepted === true || body.accepted === 'true' || body.accepted === 'on')) {
        return res.status(422).json({ message: 'Either upload a signed waiver file or set accepted to true.', errors: [{ field: 'accepted', message: 'Required' }] });
    }

    // Only a fingerprint of the file is kept, never its contents
    const waiver = datastore.createWaiver(req.account, {
        signedBy,
        file: req.file ? {
            filename: req.file.originalname,
            contentType: req.file.mimetype,
            size: req.file.size,
            sha256: crypto.createHash('sha256').update(req.file.buffer).digest('hex')
        } : null
    });

    res.status(201).location(`/api/waivers/${waiver.id}`).json({
        message: 'Waiver signed. We are no longer responsible for anything.',
        waiverId: waiver.id,
        waiver: { ...waiver, accountId: undefined }
    });
});

router.get('/waivers/:id', authenticate, (req, res) => {
    const waiver = datastore.findWaiver(req.params.id);

    if (!waiver || waiver.accountId !== req.account.id) {
        return res.status(404).json({ message: 'Waiver not found' });
    }

    res.json({ ...waiver, accountId: undefined });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Possessions (your pets)                                                                                      */
/* ------------------------------------------------------------------------------------------------------------ */

// List possessions
router.get('/possessions', authenticate, (req, res) => {
    const account = req.account;
    const now = Date.now();

    res.json({
        gold: account.gold || 0,
        items: (account.items || []).map(item => datastore.petView(item, now))
    });
});

function ownedPet (req, res) {
    const pet = datastore.findOwnedPet(req.account, req.params.instanceId);

    if (!pet) {
        res.status(404).json({ message: 'You don\'t own a pet with that id' });
    }

    return pet;
}

router.patch('/possessions/:instanceId', authenticate, (req, res) => {
    const pet = ownedPet(req, res);

    if (!pet) {
        return;
    }

    const nickname = requireBody(req).nickname;

    if (typeof nickname !== 'string' || nickname.trim().length < 1 || nickname.length > 40) {
        return res.status(422).json({ message: 'Nickname must be between 1 and 40 characters', errors: [{ field: 'nickname', message: 'Invalid length' }] });
    }

    pet.nickname = nickname.trim();

    res.json(datastore.petView(pet));
});

const FEEDING_COST = 10;

router.post('/possessions/:instanceId/feed', authenticate, (req, res) => {
    const pet = ownedPet(req, res);

    if (!pet) {
        return;
    }

    const view = datastore.petView(pet);

    if (view.escaped) {
        return res.status(409).json({ message: `Your ${pet.name} has escaped. Start a recapture quest to get it back.` });
    }

    if (req.account.gold < FEEDING_COST) {
        return res.status(409).json({ message: `Feeding costs ${FEEDING_COST} gold, and you're broke. Try a quest.` });
    }

    req.account.gold -= FEEDING_COST;
    pet.lastFedAt = Date.now();

    res.json({ message: `Fed your ${pet.name}. It seems... satisfied. For now.`, goldRemaining: req.account.gold, pet: datastore.petView(pet) });
});

router.delete('/possessions/:instanceId', authenticate, (req, res) => {
    const pet = ownedPet(req, res);

    if (!pet) {
        return;
    }

    datastore.releasePet(req.account, pet.instanceId);

    res.json({ message: `You released your ${pet.name} into the wild. The wild did not consent to this.` });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Quests (asynchronous jobs that earn gold)                                                                    */
/* ------------------------------------------------------------------------------------------------------------ */

router.get('/quests', optionalAuth, (req, res) => {
    const active = req.account?.activeQuestId && datastore.findQuest(req.account.activeQuestId);

    res.json({
        available: datastore.QUESTS.map(({ failChance, failMessage, ...quest }) => ({ ...quest, risk: failChance >= 0.2 ? 'high' : failChance > 0 ? 'some' : 'none' })),
        active: active ? datastore.questView(active) : null
    });
});

router.post('/quests', authenticate, (req, res) => {
    const account = req.account;
    const type = requireBody(req).type;
    const definition = datastore.QUESTS.find(quest => quest.type === type);

    if (!definition) {
        return res.status(422).json({ message: `Unknown quest type "${type}"`, allowed: datastore.QUESTS.map(quest => quest.type) });
    }

    const active = account.activeQuestId && datastore.findQuest(account.activeQuestId);

    if (active) {
        const view = datastore.questView(active);

        if (view.status === 'pending' || view.status === 'in_progress') {
            const retryAfter = Math.max(1, Math.ceil((Date.parse(view.estimatedCompletionAt) - Date.now()) / 1000));

            return res.status(429).set('Retry-After', String(retryAfter)).json({
                message: 'You\'re already on a quest. One disaster at a time.',
                activeQuest: view
            });
        }
    }

    if (definition.requiresEscapedPet && !account.items.some(item => datastore.petView(item).escaped)) {
        return res.status(409).json({ message: 'None of your pets have escaped. Yet.' });
    }

    const quest = datastore.startQuest(account, definition);

    res.status(202)
        .location(`/api/quests/${quest.id}`)
        .set('Retry-After', '1')
        .json({ message: `Quest accepted: ${definition.name}. Check back for the outcome.`, ...datastore.questView(quest) });
});

router.get('/quests/:id', authenticate, (req, res) => {
    const quest = datastore.findQuest(req.params.id);

    if (!quest || quest.accountId !== req.account.id) {
        return res.status(404).json({ message: 'Quest not found' });
    }

    const view = datastore.questView(quest);

    if (view.status === 'pending' || view.status === 'in_progress') {
        res.set('Retry-After', '1');
    }

    res.json({ ...view, goldNow: req.account.gold });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Leaderboard                                                                                                  */
/* ------------------------------------------------------------------------------------------------------------ */

router.get('/leaderboard', optionalAuth, (req, res) => {
    const sorters = {
        danger: (a, b) => b.dangerScore - a.dangerScore || b.pets - a.pets,
        gold: (a, b) => b.gold - a.gold,
        pets: (a, b) => b.pets - a.pets || b.dangerScore - a.dangerScore
    };
    const by = req.query.by || 'danger';

    if (!sorters[by]) {
        return res.status(400).json({ message: `Unknown leaderboard "${by}"`, allowed: Object.keys(sorters) });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const sorted = [...datastore.leaderboardEntries()].sort(sorters[by]);
    const yourIndex = req.account ? sorted.findIndex(entry => entry.handle === req.account.handle) : -1;

    res.json({
        by,
        keepers: sorted.length,
        entries: sorted.slice(0, limit).map((entry, index) => ({ rank: index + 1, ...entry })),
        you: req.account ? { handle: req.account.handle, rank: yourIndex >= 0 ? yourIndex + 1 : null } : null,
        botOfTheDay: datastore.botOfTheDay()
    });
});

/* ------------------------------------------------------------------------------------------------------------ */
/* Adoption certificates                                                                                        */
/* ------------------------------------------------------------------------------------------------------------ */

const imageCache = new Map();

function imageDataUri (image) {
    if (!imageCache.has(image)) {
        try {
            const data = fs.readFileSync(path.join(imagesPath, path.basename(image)));

            imageCache.set(image, `data:image/png;base64,${data.toString('base64')}`);
        } catch (err) {
            imageCache.set(image, '');
        }
    }

    return imageCache.get(image);
}

function certificateSvg (order) {
    const items = order.items.slice(0, 8);
    const size = items.length > 4 ? 96 : 140;
    const gap = 16;
    const rowWidth = items.length * size + (items.length - 1) * gap;
    const startX = (800 - rowWidth) / 2;
    const images = items.map((item, i) =>
        `<image href="${imageDataUri(item.image)}" x="${startX + i * (size + gap)}" y="260" width="${size}" height="${size}" style="image-rendering: pixelated"/>`
    ).join('\n    ');
    const names = order.items.map(item => item.name).join(', ');
    const date = new Date(order.createdAt).toDateString();
    const skulls = '☠'.repeat(Math.min(10, Math.max(...order.items.map(item => item.danger || 0))));

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600" font-family="monospace">
  <rect width="800" height="600" fill="#000"/>
  <rect x="16" y="16" width="768" height="568" fill="none" stroke="#ad7d2d" stroke-width="8"/>
  <rect x="32" y="32" width="736" height="536" fill="none" stroke="#ffd700" stroke-width="2" stroke-dasharray="6 6"/>
  <text x="400" y="100" fill="#ffd700" font-size="40" text-anchor="middle" font-weight="bold">CERTIFICATE OF ADOPTION</text>
  <text x="400" y="145" fill="#fff" font-size="18" text-anchor="middle">This certifies that the keeper of order ${escapeXml(order.number)}</text>
  <text x="400" y="175" fill="#fff" font-size="18" text-anchor="middle">has knowingly and willingly taken possession of:</text>
  <text x="400" y="225" fill="#ffd700" font-size="${names.length > 60 ? 14 : 20}" text-anchor="middle">${escapeXml(names.length > 110 ? names.slice(0, 107) + '...' : names)}</text>
  <g>
    ${images}
  </g>
  <text x="400" y="460" fill="#ff4444" font-size="22" text-anchor="middle">DANGER: ${skulls}</text>
  <text x="400" y="500" fill="#fff" font-size="14" text-anchor="middle">Waiver: ${order.waiver.accepted ? `signed${order.waiver.signedBy ? ` by ${escapeXml(order.waiver.signedBy)}` : ''}` : 'NOT SIGNED. Godspeed.'}</text>
  <text x="400" y="530" fill="#888" font-size="14" text-anchor="middle">Issued ${escapeXml(date)} by Dangerous Pets. No returns. Ever.</text>
</svg>
`;
}

export default router;
