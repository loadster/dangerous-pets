import crypto from 'crypto';
import config from './config.js';
import * as datastore from './datastore.js';
import { timingSafeEqual } from './util.js';

/*
 * The store speaks several dialects of authentication, so there's one to practice for each kind of script:
 *
 *   - Opaque bearer tokens from POST /api/register and /api/login (the original flavor)
 *   - Short-lived JWT access tokens plus rotating refresh tokens from POST /api/token
 *   - HTTP Basic auth for the staff area
 *   - HMAC-SHA256 request signing for the Black Market
 *   - Cookie sessions with CSRF tokens in the Classic storefront (see routes/classic.js)
 */

function base64url (input) {
    return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function hmacBase64url (input, secret) {
    return crypto.createHmac('sha256', secret).update(input).digest('base64')
        .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function signJwt (claims) {
    const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64url(JSON.stringify(claims));
    const signature = hmacBase64url(`${header}.${payload}`, config.jwtSecret);

    return `${header}.${payload}.${signature}`;
}

/**
 * Returns { claims } for a good token, or { error } explaining what's wrong with it.
 */
export function verifyJwt (token) {
    const parts = token.split('.');

    if (parts.length !== 3) {
        return { error: 'Malformed JWT' };
    }

    const [header, payload, signature] = parts;

    if (!timingSafeEqual(signature, hmacBase64url(`${header}.${payload}`, config.jwtSecret))) {
        return { error: 'JWT signature is invalid' };
    }

    let claims;

    try {
        claims = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
    } catch (err) {
        return { error: 'JWT payload is not valid JSON' };
    }

    if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) {
        return { error: 'The access token expired', expired: true, claims };
    }

    return { claims };
}

export function issueAccessToken (account, sessionToken) {
    const now = Math.floor(Date.now() / 1000);

    return signJwt({
        iss: 'dangerouspetstore',
        sub: String(account.id),
        sid: sessionToken,
        handle: account.handle,
        iat: now,
        exp: now + config.jwtTtlSeconds
    });
}

export function bearerToken (req) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
        return null;
    }

    return header.slice(7).trim();
}

/**
 * Works out which session a request belongs to, from either an opaque token or a JWT.
 */
export function resolveSession (req) {
    const token = bearerToken(req);

    if (!token) {
        return { error: 'Authorization header is required with a Bearer token', missing: true };
    }

    if (token.split('.').length === 3) {
        const result = verifyJwt(token);

        if (result.error) {
            return { error: result.error, expired: result.expired, jwt: true };
        }

        const session = datastore.peekSession(result.claims.sid);

        return session ? { session, token: result.claims.sid, jwt: true } : { error: 'Session for this JWT has ended', jwt: true };
    }

    const session = datastore.peekSession(token);

    return session ? { session, token } : { error: 'Invalid token!' };
}

/**
 * Requires a logged-in shopper, by opaque token or JWT.
 */
export function authenticate (req, res, next) {
    const result = resolveSession(req);

    if (result.error) {
        if (result.jwt) {
            res.set('WWW-Authenticate', `Bearer realm="dangerouspetstore", error="invalid_token", error_description="${result.error}"`);
        } else {
            res.set('WWW-Authenticate', 'Bearer realm="dangerouspetstore"');
        }

        return res.status(401).json({ message: result.error, ...(result.expired ? { error: 'token_expired' } : {}) });
    }

    req.token = result.token;
    req.session = result.session;
    req.account = result.session.account;

    next();
}

/**
 * Attaches the shopper if there is one, but lets anonymous requests through too.
 */
export function optionalAuth (req, res, next) {
    const result = resolveSession(req);

    if (!result.error) {
        req.token = result.token;
        req.session = result.session;
        req.account = result.session.account;
    }

    next();
}

/**
 * HTTP Basic auth for the staff area. The credentials are public on purpose: it's a demo.
 */
export function staffAuth (req, res, next) {
    const header = req.headers.authorization || '';

    if (header.startsWith('Basic ')) {
        const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
        const separator = decoded.indexOf(':');
        const username = decoded.slice(0, separator);
        const password = decoded.slice(separator + 1);

        if (separator > 0 && timingSafeEqual(username, config.staffUsername) && timingSafeEqual(password, config.staffPassword)) {
            return next();
        }
    }

    res.set('WWW-Authenticate', 'Basic realm="Dangerous Pets Staff Only", charset="UTF-8"');
    res.status(401).json({ message: 'Staff only. The keepers use HTTP Basic auth (hint: zookeeper / feedthebees).' });
}

const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;

export function stringToSign (method, path, timestamp, body) {
    return `${method.toUpperCase()}\n${path}\n${timestamp}\n${body || ''}`;
}

/**
 * HMAC-SHA256 request signing for the Black Market. Each request carries:
 *
 *   X-Smuggler-Key: your key id
 *   X-Timestamp:    the current time in milliseconds since the epoch
 *   X-Signature:    hex (or base64) HMAC-SHA256 of "METHOD\nPATH\nTIMESTAMP\nBODY" using your secret
 *
 * PATH is the request path without the query string, like /api/black-market/listings.
 */
export function smugglerAuth (req, res, next) {
    const keyId = req.get('X-Smuggler-Key');
    const timestamp = req.get('X-Timestamp');
    const signature = req.get('X-Signature');

    const fail = (message, extra = {}) => res.status(401).json({
        message,
        hint: 'Sign "METHOD\\nPATH\\nTIMESTAMP\\nBODY" with HMAC-SHA256 using the secret from GET /api/black-market/credentials',
        ...extra
    });

    if (!keyId || !timestamp || !signature) {
        return fail('The Black Market requires X-Smuggler-Key, X-Timestamp, and X-Signature headers.');
    }

    const account = datastore.findAccountBySmugglerKey(keyId);

    if (!account) {
        return fail('Unknown smuggler key. Never heard of you.');
    }

    if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() - Number(timestamp)) > SIGNATURE_MAX_SKEW_MS) {
        return fail('X-Timestamp must be the current time in milliseconds, within 5 minutes.', { serverTime: Date.now() });
    }

    const path = req.originalUrl.split('?')[0];
    const toSign = stringToSign(req.method, path, timestamp, req.rawBody);
    const digest = crypto.createHmac('sha256', account.smuggler.secret).update(toSign).digest();

    if (!timingSafeEqual(signature.toLowerCase(), digest.toString('hex')) && !timingSafeEqual(signature, digest.toString('base64'))) {
        return fail('Signature mismatch. The smugglers do not recognize you.', { stringToSign: toSign });
    }

    req.account = account;

    next();
}

/**
 * Signed URLs, for links that open in a new tab and can't carry an Authorization header.
 */
export function signUrlPath (path) {
    return crypto.createHmac('sha256', config.urlSigningSecret).update(path).digest('hex').slice(0, 32);
}

export function verifyUrlSignature (path, signature) {
    return !!signature && timingSafeEqual(signature, signUrlPath(path));
}
