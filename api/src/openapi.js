import config from './config.js';
import { SABOTAGE_MODES } from './load.js';
import { INSURANCE, SHIPPING } from './checkout.js';
import { QUESTS } from './datastore.js';

/*
 * An OpenAPI 3 description of the store's JSON API, served at /api/openapi.json and browsable at /api-docs.
 */

const ref = name => ({ $ref: `#/components/schemas/${name}` });
const json = schema => ({ content: { 'application/json': { schema } } });
const response = (description, schema) => (schema ? { description, ...json(schema) } : { description });
const message = description => response(description, ref('Message'));

const bearer = [{ bearerAuth: [] }];
const optionalBearer = [{}, { bearerAuth: [] }];

const sabotageParameter = {
    name: 'X-Sabotage',
    in: 'header',
    required: false,
    description: 'Deliberately break this one request, to practice validation and monitoring.',
    schema: { type: 'string', enum: Object.keys(SABOTAGE_MODES) }
};

const errors = {
    401: message('Missing, invalid, or expired token'),
    503: message('The store is overloaded (or sabotaged). See Retry-After.')
};

function op (tag, summary, { description, security, parameters = [], body, responses }) {
    return {
        tags: [tag],
        summary,
        ...(description ? { description } : {}),
        ...(security ? { security } : { security: [] }),
        parameters: [...parameters, sabotageParameter],
        ...(body ? { requestBody: { required: true, ...body } } : {}),
        responses
    };
}

const pathParam = (name, description, example) => ({ name, in: 'path', required: true, description, schema: { type: 'string', example } });
const queryParam = (name, description, schema) => ({ name, in: 'query', required: false, description, schema });

export function buildOpenApiSpec (serverUrl) {
    return {
        openapi: '3.0.3',
        info: {
            title: 'Dangerous Pets API',
            version: config.version,
            description: 'A fictional pet store for practicing load testing, API testing, and monitoring with Loadster. ' +
                'Accounts are fake, the gold is imaginary, and the pets are dangerous. Never use a real password.\n\n' +
                'Things to try: capture the token from register or login, capture an orderId from a purchase, follow the ' +
                'redirect from /pets/random, poll an asynchronous quest, sign Black Market requests with HMAC, and sabotage ' +
                'your own requests with the X-Sabotage header.',
            license: { name: 'MIT' }
        },
        servers: [{ url: serverUrl }],
        tags: [
            { name: 'Accounts', description: 'Register, log in, and get tokens' },
            { name: 'Catalog', description: 'Browse the pets (no login needed)' },
            { name: 'Bag', description: 'Your shopping bag' },
            { name: 'Orders', description: 'Checkout, orders, and liability waivers' },
            { name: 'Pets', description: 'The pets you own. Feed them, or they escape.' },
            { name: 'Quests', description: 'Asynchronous jobs that earn gold' },
            { name: 'Community', description: 'Reviews and the leaderboard' },
            { name: 'Black Market', description: 'Contraband pets. Requests must be HMAC-signed.' },
            { name: 'Staff', description: 'HTTP Basic auth (zookeeper / feedthebees)' },
            { name: 'Status', description: 'Store health and live metrics' }
        ],
        paths: {
            '/register': {
                post: op('Accounts', 'Register a new account', {
                    description: 'Returns an opaque bearer token. Usernames bot0001 through bot9999 are reserved for the house bots.',
                    body: json({ type: 'object', required: ['username', 'password'], properties: {
                        username: { type: 'string', minLength: 3, maxLength: 50, example: 'reckless-keeper-42' },
                        password: { type: 'string', minLength: 6, maxLength: 100, example: 'not-a-real-password' },
                        bot: { type: 'boolean', description: 'Are you a robot? Honesty is appreciated.', example: true }
                    } }),
                    responses: {
                        201: response('Account created', ref('TokenResponse')),
                        400: message('Invalid username or password'),
                        409: message('Username taken')
                    }
                })
            },
            '/login': {
                post: op('Accounts', 'Log in', {
                    description: 'The house bots (bot0001 to bot9999) all use the password "dangerous". Download them as a dataset from /datasets/bot-accounts.csv.',
                    body: json({ type: 'object', required: ['username', 'password'], properties: {
                        username: { type: 'string', example: 'bot0001' },
                        password: { type: 'string', example: 'dangerous' }
                    } }),
                    responses: {
                        200: response('Logged in', ref('TokenResponse')),
                        401: message('Invalid credentials')
                    }
                })
            },
            '/logout': {
                post: op('Accounts', 'Log out and invalidate the token', { security: bearer, responses: { 200: message('Logged out'), 401: errors[401] } })
            },
            '/token': {
                post: op('Accounts', 'Get a JWT access token and refresh token', {
                    description: `OAuth2-style token endpoint. Access tokens are JWTs that expire after ${config.jwtTtlSeconds} seconds. ` +
                        'Refresh tokens rotate: each one works exactly once.',
                    body: {
                        content: {
                            'application/json': { schema: ref('TokenRequest') },
                            'application/x-www-form-urlencoded': { schema: ref('TokenRequest') }
                        }
                    },
                    responses: {
                        200: response('Tokens issued', ref('JwtTokens')),
                        400: response('Invalid grant', { type: 'object', properties: { error: { type: 'string' }, message: { type: 'string' } } })
                    }
                })
            },
            '/account': {
                get: op('Accounts', 'Get your account', { security: bearer, responses: { 200: response('Your account', ref('Account')), 401: errors[401] } })
            },
            '/account/sabotage': {
                put: op('Accounts', 'Sabotage every request made with your token', {
                    description: 'Useful for browser scripts and monitors, which can\'t easily add an X-Sabotage header. Expires automatically.',
                    security: bearer,
                    body: json({ type: 'object', required: ['mode'], properties: {
                        mode: { type: 'string', enum: Object.keys(SABOTAGE_MODES) },
                        minutes: { type: 'integer', default: 60, minimum: 1, maximum: 1440 }
                    } }),
                    responses: { 200: message('Sabotage armed'), 422: message('Unknown mode') }
                }),
                delete: op('Accounts', 'Disarm sabotage', { security: bearer, responses: { 200: message('Sabotage disarmed') } })
            },
            '/sabotage': {
                get: op('Status', 'List the sabotage modes', { responses: { 200: response('Sabotage modes', { type: 'object' }) } })
            },
            '/inventory': {
                get: op('Catalog', 'List or search the pets for sale', {
                    description: 'Searching with q is deliberately slow. Pagination is opt-in: pass page or pageSize to get Link and X-Total-Count headers. ' +
                        'Send Accept: application/xml for XML.',
                    parameters: [
                        queryParam('q', 'Search by name or type (slow!)', { type: 'string', example: 'dragon' }),
                        queryParam('type', 'Filter by type', { type: 'string', example: 'Reptile' }),
                        queryParam('sort', 'Sort order', { type: 'string', enum: ['price_asc', 'price_desc', 'danger_desc', 'name'] }),
                        queryParam('page', 'Page number (opt-in pagination)', { type: 'integer', minimum: 1 }),
                        queryParam('pageSize', 'Page size (opt-in pagination)', { type: 'integer', minimum: 1, maximum: 50 })
                    ],
                    responses: {
                        200: {
                            description: 'Pets for sale',
                            headers: {
                                'X-Total-Count': { schema: { type: 'integer' }, description: 'Only when paginating' },
                                Link: { schema: { type: 'string' }, description: 'Only when paginating' }
                            },
                            content: {
                                'application/json': { schema: { type: 'array', items: ref('Pet') } },
                                'application/xml': { schema: { type: 'string' } }
                            }
                        }
                    }
                })
            },
            '/inventory.xml': {
                get: op('Catalog', 'List the pets as XML', {
                    parameters: [queryParam('q', 'Search', { type: 'string' })],
                    responses: { 200: { description: 'An XML inventory', content: { 'application/xml': { schema: { type: 'string' } } } } }
                })
            },
            '/pets/random': {
                get: op('Catalog', 'Redirect to a random pet', {
                    description: 'Feeling lucky? Responds 302 with a Location header you can capture.',
                    responses: { 302: { description: 'Redirect', headers: { Location: { schema: { type: 'string', example: '/api/pets/spiky_dragon' } } } } }
                })
            },
            '/pets/{id}': {
                get: op('Catalog', 'Get one pet', {
                    description: 'Served from a cache with a 30 second TTL. Check X-Cache for HIT or MISS; misses are slow.',
                    parameters: [pathParam('id', 'Pet id', 'spiky_dragon')],
                    responses: {
                        200: { description: 'The pet', headers: { 'X-Cache': { schema: { type: 'string', enum: ['HIT', 'MISS'] } } }, ...json(ref('PetDetail')) },
                        404: message('No such pet')
                    }
                })
            },
            '/pets/{id}/reviews': {
                get: op('Community', 'List reviews of a pet (paginated)', {
                    security: optionalBearer,
                    parameters: [
                        pathParam('id', 'Pet id', 'pocket_rex'),
                        queryParam('page', 'Page number', { type: 'integer', default: 1 }),
                        queryParam('pageSize', 'Page size', { type: 'integer', default: 5, maximum: 50 })
                    ],
                    responses: { 200: response('A page of reviews', ref('ReviewPage')) }
                }),
                post: op('Community', 'Review a pet', {
                    description: 'Reviews go to a moderation queue the Plague Rat never gets to, so only you see yours.',
                    security: bearer,
                    parameters: [pathParam('id', 'Pet id', 'pocket_rex')],
                    body: json({ type: 'object', required: ['rating', 'body'], properties: {
                        rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
                        body: { type: 'string', minLength: 3, maxLength: 500, example: 'Lost two fingers. Would buy again.' }
                    } }),
                    responses: { 201: response('Review submitted', { type: 'object' }), 422: response('Validation errors', ref('ValidationErrors')) }
                })
            },
            '/flash-sale': {
                get: op('Catalog', 'Check the Golden Pocket Rex flash sale', {
                    description: `A flash sale starts every ${config.flashSaleEveryMinutes} minutes and lasts ${config.flashSaleDurationMinutes}. Great for spike tests.`,
                    responses: { 200: response('Flash sale state', ref('FlashSale')) }
                })
            },
            '/bag': {
                get: op('Bag', 'View your bag', { security: bearer, responses: { 200: response('Your bag', { type: 'array', items: ref('Pet') }), 401: errors[401] } }),
                post: op('Bag', 'Add a pet to your bag', {
                    security: bearer,
                    body: json({ type: 'object', required: ['id'], properties: { id: { type: 'string', example: 'mad_doge' } } }),
                    responses: { 200: response('Your bag', { type: 'array', items: ref('Pet') }), 404: message('No such pet'), 409: message('Sold out, or not on sale right now') }
                }),
                delete: op('Bag', 'Empty your bag', { security: bearer, responses: { 200: response('Your (empty) bag', { type: 'array', items: ref('Pet') }) } })
            },
            '/bag/{id}': {
                delete: op('Bag', 'Remove one of a pet from your bag', {
                    security: bearer,
                    parameters: [pathParam('id', 'Pet id', 'mad_doge')],
                    responses: { 200: response('Your bag', { type: 'array', items: ref('Pet') }), 404: message('Not in your bag') }
                })
            },
            '/shipping-methods': {
                get: op('Orders', 'List shipping methods', { responses: { 200: response('Shipping methods', { type: 'array', items: { type: 'object' } }) } })
            },
            '/insurance-plans': {
                get: op('Orders', 'List insurance plans', { responses: { 200: response('Insurance plans', { type: 'array', items: { type: 'object' } }) } })
            },
            '/purchase': {
                post: op('Orders', 'Buy everything in your bag (the original endpoint)', {
                    description: 'Same as POST /orders.',
                    security: bearer,
                    parameters: [{ name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string' } }],
                    body: json(ref('PurchaseRequest')),
                    responses: purchaseResponses()
                })
            },
            '/orders': {
                get: op('Orders', 'List your orders', { security: bearer, responses: { 200: response('Your orders', { type: 'array', items: ref('Order') }) } }),
                post: op('Orders', 'Buy everything in your bag', {
                    description: 'Checkout takes a single global vault lock, so purchases queue under load. Limited-stock pets have a race condition ' +
                        'that oversells them under concurrency. Send an Idempotency-Key header to make retries safe.',
                    security: bearer,
                    parameters: [{ name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string' } }],
                    body: json(ref('PurchaseRequest')),
                    responses: purchaseResponses()
                })
            },
            '/orders/{id}': {
                get: op('Orders', 'Get an order by id or number', {
                    security: bearer,
                    parameters: [pathParam('id', 'Order id (ord_...) or number (DP-10000)', 'DP-10000')],
                    responses: { 200: response('The order', ref('Order')), 404: message('Not found') }
                }),
                delete: op('Orders', 'Return an order', {
                    security: bearer,
                    parameters: [pathParam('id', 'Order id or number', 'DP-10000')],
                    responses: { 410: message('No returns. Ever.') }
                })
            },
            '/orders/{id}/certificate.svg': {
                get: op('Orders', 'Download an adoption certificate', {
                    description: 'A signed URL, so it works in a new tab without an Authorization header. Get the link from an order\'s links.certificate.',
                    parameters: [pathParam('id', 'Order id', 'ord_abc'), { name: 'sig', in: 'query', required: true, schema: { type: 'string' } }],
                    responses: { 200: { description: 'An SVG certificate', content: { 'image/svg+xml': { schema: { type: 'string' } } } }, 403: { description: 'Bad signature' } }
                })
            },
            '/waivers': {
                post: op('Orders', 'Sign a liability waiver', {
                    description: 'Send JSON with accepted: true, or upload a signed copy as multipart/form-data in a field named "waiver" (1 MB max). ' +
                        'Then pass the waiverId when you check out. Pets with waiverRequired need one.',
                    security: bearer,
                    body: {
                        content: {
                            'application/json': { schema: { type: 'object', required: ['signedBy', 'accepted'], properties: {
                                signedBy: { type: 'string', example: 'A. Brave Keeper' }, accepted: { type: 'boolean', example: true }
                            } } },
                            'multipart/form-data': { schema: { type: 'object', required: ['signedBy', 'waiver'], properties: {
                                signedBy: { type: 'string' }, waiver: { type: 'string', format: 'binary' }
                            } } }
                        }
                    },
                    responses: { 201: response('Waiver signed', { type: 'object', properties: { waiverId: { type: 'string' } } }), 422: response('Validation errors', ref('ValidationErrors')) }
                })
            },
            '/possessions': {
                get: op('Pets', 'List your gold and pets', { security: bearer, responses: { 200: response('Your possessions', ref('Possessions')) } })
            },
            '/possessions/{instanceId}': {
                patch: op('Pets', 'Nickname one of your pets', {
                    security: bearer,
                    parameters: [pathParam('instanceId', 'Your pet\'s instanceId', 'pet_abc')],
                    body: json({ type: 'object', required: ['nickname'], properties: { nickname: { type: 'string', example: 'Mr. Bitey' } } }),
                    responses: { 200: response('Your pet', ref('OwnedPet')), 422: response('Validation errors', ref('ValidationErrors')) }
                }),
                delete: op('Pets', 'Release a pet into the wild', {
                    security: bearer,
                    parameters: [pathParam('instanceId', 'Your pet\'s instanceId', 'pet_abc')],
                    responses: { 200: message('Released') }
                })
            },
            '/possessions/{instanceId}/feed': {
                post: op('Pets', 'Feed one of your pets (10 gold)', {
                    description: `Pets get hungrier over ${config.minutesUntilStarving} minutes, and escape when they hit 100% hunger.`,
                    security: bearer,
                    parameters: [pathParam('instanceId', 'Your pet\'s instanceId', 'pet_abc')],
                    responses: { 200: response('Fed', { type: 'object' }), 409: message('Escaped, or you\'re broke') }
                })
            },
            '/quests': {
                get: op('Quests', 'List quests', { security: optionalBearer, responses: { 200: response('Available quests and your active one', { type: 'object' }) } }),
                post: op('Quests', 'Start a quest', {
                    description: 'Quests run asynchronously: this responds 202 Accepted with a Location to poll. One quest at a time; ' +
                        'starting another while one runs gets a 429 with Retry-After.',
                    security: bearer,
                    body: json({ type: 'object', required: ['type'], properties: { type: { type: 'string', enum: QUESTS.map(quest => quest.type) } } }),
                    responses: {
                        202: { description: 'Quest accepted', headers: { Location: { schema: { type: 'string' } }, 'Retry-After': { schema: { type: 'integer' } } }, ...json(ref('Quest')) },
                        429: message('Already on a quest'),
                        422: message('Unknown quest type')
                    }
                })
            },
            '/quests/{id}': {
                get: op('Quests', 'Check on a quest', {
                    description: 'Poll until status is succeeded or failed. The reward is paid when the quest finishes.',
                    security: bearer,
                    parameters: [pathParam('id', 'Quest id', 'qst_abc')],
                    responses: { 200: response('The quest', ref('Quest')), 404: message('Not found') }
                })
            },
            '/leaderboard': {
                get: op('Community', 'The most dangerous collections', {
                    security: optionalBearer,
                    parameters: [
                        queryParam('by', 'Ranking', { type: 'string', enum: ['danger', 'gold', 'pets'], default: 'danger' }),
                        queryParam('limit', 'How many', { type: 'integer', default: 10, maximum: 100 })
                    ],
                    responses: { 200: response('The leaderboard', { type: 'object' }) }
                })
            },
            '/black-market/credentials': {
                get: op('Black Market', 'Get your smuggler key and secret', { security: bearer, responses: { 200: response('Credentials', { type: 'object' }) } })
            },
            '/black-market/listings': {
                get: op('Black Market', 'See the contraband', {
                    security: [{ smugglerSignature: [] }],
                    parameters: smugglerHeaders(),
                    responses: { 200: response('Listings', { type: 'object' }), 401: message('Bad or missing signature') }
                })
            },
            '/black-market/purchase': {
                post: op('Black Market', 'Buy contraband directly (no bag)', {
                    security: [{ smugglerSignature: [] }],
                    parameters: smugglerHeaders(),
                    body: json({ type: 'object', required: ['id'], properties: { id: { type: 'string', example: 'bootleg_spiky_dragon' } } }),
                    responses: { 201: response('Purchased', { type: 'object' }), 401: message('Bad or missing signature'), 409: message('Not enough gold') }
                })
            },
            '/staff/report': {
                get: op('Staff', 'Sales and stock report', { security: [{ staffBasic: [] }], responses: { 200: response('Report', { type: 'object' }), 401: message('Staff only') } })
            },
            '/staff/restock': {
                post: op('Staff', 'Restock the rare pets', { security: [{ staffBasic: [] }], responses: { 200: message('Restocked') } })
            },
            '/staff/flash-sale': {
                post: op('Staff', 'Start a flash sale right now', {
                    security: [{ staffBasic: [] }],
                    body: json({ type: 'object', properties: { minutes: { type: 'integer', default: config.flashSaleDurationMinutes } } }),
                    responses: { 200: message('Flash sale started') }
                })
            },
            '/status': {
                get: op('Status', 'Store health and live metrics', {
                    description: 'Also available as a Server-Sent Events stream at /api/status/stream. For a plain liveness check, use /healthz.',
                    responses: { 200: response('Status', { type: 'object' }) }
                })
            }
        },
        components: {
            securitySchemes: {
                bearerAuth: { type: 'http', scheme: 'bearer', description: 'An opaque token from /register or /login, or a JWT from /token' },
                staffBasic: { type: 'http', scheme: 'basic', description: 'zookeeper / feedthebees' },
                smugglerSignature: { type: 'apiKey', in: 'header', name: 'X-Signature', description: 'HMAC-SHA256 of "METHOD\\nPATH\\nTIMESTAMP\\nBODY"' }
            },
            schemas: {
                Message: { type: 'object', properties: { message: { type: 'string' } } },
                ValidationErrors: { type: 'object', properties: { message: { type: 'string' }, errors: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } } } },
                TokenResponse: { type: 'object', properties: { message: { type: 'string' }, token: { type: 'string', example: 'WYSAoZ6iRdBPSXfE56qmiRRTCX6u3h1E' } } },
                TokenRequest: { type: 'object', required: ['grant_type'], properties: {
                    grant_type: { type: 'string', enum: ['password', 'refresh_token'] },
                    username: { type: 'string', example: 'bot0001' },
                    password: { type: 'string', example: 'dangerous' },
                    refresh_token: { type: 'string' }
                } },
                JwtTokens: { type: 'object', properties: {
                    access_token: { type: 'string' }, token_type: { type: 'string', example: 'Bearer' }, expires_in: { type: 'integer', example: config.jwtTtlSeconds },
                    refresh_token: { type: 'string' }, scope: { type: 'string' }
                } },
                Account: { type: 'object', properties: {
                    username: { type: 'string' }, handle: { type: 'string', example: 'Reckless Ratwrangler #4821' }, gold: { type: 'integer' },
                    isBot: { type: 'boolean' }, pets: { type: 'integer' }, dangerScore: { type: 'integer' }, orders: { type: 'integer' }
                } },
                Pet: { type: 'object', properties: {
                    id: { type: 'string', example: 'spiky_dragon' }, name: { type: 'string' }, type: { type: 'string' }, price: { type: 'integer' },
                    danger: { type: 'integer', minimum: 1, maximum: 10 }, temperament: { type: 'string' }, diet: { type: 'string' },
                    description: { type: 'string' }, image: { type: 'string' }, limited: { type: 'boolean' }, flashSale: { type: 'boolean' },
                    waiverRequired: { type: 'boolean' }, stock: { type: 'integer', nullable: true, description: 'null means unlimited' }, available: { type: 'boolean' }
                } },
                PetDetail: { allOf: [ref('Pet'), { type: 'object', properties: { reviews: { type: 'object', properties: { count: { type: 'integer' }, average: { type: 'number' } } } } }] },
                OwnedPet: { type: 'object', properties: {
                    instanceId: { type: 'string' }, id: { type: 'string' }, name: { type: 'string' }, nickname: { type: 'string', nullable: true },
                    hunger: { type: 'integer', minimum: 0, maximum: 100 }, mood: { type: 'string', enum: ['content', 'peckish', 'hangry', 'escaped'] }, escaped: { type: 'boolean' }
                } },
                Possessions: { type: 'object', properties: { gold: { type: 'integer' }, items: { type: 'array', items: ref('OwnedPet') } } },
                PurchaseRequest: { type: 'object', description: 'Everything is optional, for backward compatibility.', properties: {
                    shipping: { type: 'string', enum: Object.keys(SHIPPING), default: 'hand_delivery' },
                    insurance: { type: 'string', enum: Object.keys(INSURANCE), default: 'none' },
                    waiver: { type: 'object', properties: { accepted: { type: 'boolean' }, signedBy: { type: 'string' } } },
                    waiverId: { type: 'string', description: 'From POST /waivers' }
                } },
                PurchaseResponse: { type: 'object', properties: {
                    status: { type: 'string', example: 'success' }, orderId: { type: 'string' }, orderNumber: { type: 'string', example: 'DP-10042' },
                    total: { type: 'integer' }, goldRemaining: { type: 'integer' }, warnings: { type: 'array', items: { type: 'string' } }, order: ref('Order')
                } },
                Order: { type: 'object', properties: {
                    id: { type: 'string' }, number: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' },
                    status: { type: 'string', enum: ['contained', 'in_transit', 'delivered'] }, total: { type: 'integer' },
                    items: { type: 'array', items: { type: 'object' } }, links: { type: 'object', properties: { self: { type: 'string' }, certificate: { type: 'string' } } }
                } },
                ReviewPage: { type: 'object', properties: {
                    page: { type: 'integer' }, totalPages: { type: 'integer' }, total: { type: 'integer' }, average: { type: 'number' },
                    reviews: { type: 'array', items: { type: 'object' } }, next: { type: 'string', nullable: true }
                } },
                FlashSale: { type: 'object', properties: {
                    active: { type: 'boolean' }, startsAt: { type: 'string', nullable: true }, endsAt: { type: 'string', nullable: true },
                    nextStartsAt: { type: 'string' }, stock: { type: 'integer' }, price: { type: 'integer' }
                } },
                Quest: { type: 'object', properties: {
                    id: { type: 'string' }, type: { type: 'string' }, status: { type: 'string', enum: ['pending', 'in_progress', 'succeeded', 'failed'] },
                    progress: { type: 'integer' }, reward: { type: 'integer', nullable: true }, outcome: { type: 'string', nullable: true }
                } }
            }
        }
    };
}

function smugglerHeaders () {
    return [
        { name: 'X-Smuggler-Key', in: 'header', required: true, schema: { type: 'string' } },
        { name: 'X-Timestamp', in: 'header', required: true, schema: { type: 'string', example: String(Date.UTC(2026, 0, 1)) } },
        { name: 'X-Signature', in: 'header', required: true, schema: { type: 'string' } }
    ];
}

function purchaseResponses () {
    return {
        201: { description: 'Order placed', headers: { Location: { schema: { type: 'string' } }, 'Idempotent-Replayed': { schema: { type: 'string' } } }, ...json(ref('PurchaseResponse')) },
        400: message('Your bag is empty'),
        409: message('Not enough gold, or sold out'),
        422: message('A pet in your bag requires a waiver, or an option is invalid'),
        503: message('The vault is jammed (too many checkouts at once)')
    };
}
