import express from 'express';
import * as datastore from '../datastore.js';
import pets, { findPet } from '../inventory.js';
import { checkCanAddToBag, INSURANCE, placeOrder, SHIPPING } from '../checkout.js';
import { searchCost } from '../load.js';
import { escapeHtml as h, HttpError, pick, randomToken, timingSafeEqual } from '../util.js';

/*
 * Dangerous Pets Classic: the store as it looked in 1999. Server-rendered HTML, cookie sessions, CSRF tokens in
 * hidden form fields, form-encoded POSTs, and Post/Redirect/Get. It's the kind of site where protocol scripts
 * need capturing rules (the CSRF token, the order number) to work, and where browser scripts just click things.
 *
 * It shares accounts, bags, and orders with the modern store.
 */

const router = express.Router();

const COOKIE = 'dp_classic';
const MAX_CLASSIC_SESSIONS = 50000;
const sessions = new Map();
let visitorCount = 13370;

function parseCookies (header = '') {
    const cookies = {};

    for (const part of header.split(';')) {
        const index = part.indexOf('=');

        if (index > 0) {
            cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
        }
    }

    return cookies;
}

function newClassicSession (res, req) {
    const id = randomToken(32);
    const session = { id, csrf: randomToken(24), apiToken: null, flash: null };

    sessions.set(id, session);

    while (sessions.size > MAX_CLASSIC_SESSIONS) {
        sessions.delete(sessions.keys().next().value);
    }

    res.cookie(COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/classic', secure: req.secure });

    return session;
}

// Every visitor gets a session cookie, logged in or not, because the login form needs a CSRF token too
router.use((req, res, next) => {
    const id = parseCookies(req.headers.cookie)[COOKIE];

    req.classic = (id && sessions.get(id)) || newClassicSession(res, req);

    const apiSession = req.classic.apiToken && datastore.peekSession(req.classic.apiToken);

    if (req.classic.apiToken && !apiSession) {
        req.classic.apiToken = null;
    }

    req.apiSession = apiSession || null;
    req.account = apiSession?.account || null;

    res.set('Cache-Control', 'no-store');

    next();
});

function requireCsrf (req, res, next) {
    const token = req.body?._csrf;

    if (!token || !timingSafeEqual(token, req.classic.csrf)) {
        return res.status(403).send(page(req, 'Forbidden', `
            <h2><font color="#cc0000">403 Forbidden: Invalid CSRF Token</font></h2>
            <p>This form was missing its <code>_csrf</code> token, or it didn't match your session.</p>
            <p><b>Scripting this?</b> Capture the hidden <code>_csrf</code> input from the page with the form, and send it
            back with your POST, along with the <code>${COOKIE}</code> cookie.</p>
            <p><a href="/classic/">Back to the store</a></p>`));
    }

    next();
}

function requireLogin (req, res, next) {
    if (!req.account) {
        return res.redirect(302, `/classic/login?next=${encodeURIComponent(req.originalUrl)}`);
    }

    next();
}

function flash (req, message) {
    req.classic.flash = message;
}

function takeFlash (req) {
    const message = req.classic.flash;

    req.classic.flash = null;

    return message;
}

function csrfField (req) {
    return `<input type="hidden" name="_csrf" value="${h(req.classic.csrf)}">`;
}

function skulls (danger) {
    return '<font color="#cc0000">' + '&#9760;'.repeat(Math.max(1, Math.round(danger / 2))) + '</font>';
}

function counter () {
    return String(visitorCount).padStart(7, '0').split('').map(digit => `<span class="digit">${digit}</span>`).join('');
}

const STYLE = `
  body { margin: 0; padding: 16px; color: #000; font-family: 'Times New Roman', Times, serif; font-size: 16px;
         background-color: #000033;
         background-image: radial-gradient(#ffffff 1px, transparent 1px), radial-gradient(#ffff99 1px, transparent 1px);
         background-size: 60px 60px, 90px 90px; background-position: 0 0, 30px 45px; }
  a { color: #0000ee; } a:visited { color: #551a8b; } a:hover { color: #ff0000; }
  .frame { max-width: 900px; margin: 0 auto; background: #c0c0c0; border: 4px outset #ffffff; }
  .title { font-family: Impact, 'Arial Black', sans-serif; font-size: 44px; letter-spacing: 2px; margin: 0;
           background: linear-gradient(90deg, #ff0000, #ff9900, #ffff00, #00cc00, #0066ff, #9900ff);
           -webkit-background-clip: text; background-clip: text; color: transparent; text-shadow: 2px 2px 0 rgba(0,0,0,0.15); }
  .blink { animation: blink 1s steps(2, start) infinite; } @keyframes blink { to { visibility: hidden; } }
  .construction { height: 14px; background: repeating-linear-gradient(45deg, #ffcc00 0 14px, #000 14px 28px); }
  .digit { display: inline-block; background: #000; color: #00ff00; font-family: 'Courier New', monospace; padding: 0 3px; margin: 0 1px; border: 1px solid #444; }
  .sidebar { background: #000080; color: #ffffff; vertical-align: top; width: 170px; }
  .sidebar a { color: #ffff00; }
  .content { background: #ffffff; vertical-align: top; padding: 12px; }
  .flash { background: #ffffcc; border: 2px dashed #ff9900; padding: 6px; margin-bottom: 10px; }
  .error { background: #ffdddd; border: 2px solid #cc0000; padding: 6px; margin-bottom: 10px; }
  table.pets td, table.pets th { border: 1px solid #808080; padding: 4px; }
  img.pet { image-rendering: pixelated; background: #000; }
  input, select, button { font-family: inherit; font-size: 15px; }
  marquee { background: #000; color: #00ff00; font-family: 'Courier New', monospace; padding: 2px 0; }
  @media (prefers-reduced-motion: reduce) { .blink { animation: none; } }
`;

function page (req, title, body) {
    const account = req.account;
    const bagCount = req.apiSession?.bag.length || 0;

    return `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN">
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${h(title)} - Dangerous Pets Classic</title>
<link rel="icon" type="image/png" href="/favicon-32x32.png">
<style>${STYLE}</style>
</head>
<body>
<div class="frame">
<table width="100%" cellpadding="8" cellspacing="0" border="0">
<tr><td colspan="2" align="center" bgcolor="#000000">
  <p class="title">DANGEROUS PETS</p>
  <font color="#ffff00" face="Arial">~*~ The Internet's #1 Source for Hazardous Companions Since 1999 ~*~</font>
</td></tr>
<tr><td colspan="2" style="padding:0"><marquee scrollamount="5" id="ticker">*** NEW ARRIVALS: ${pets.filter(p => !p.flashSale).slice(-4).map(p => h(p.name)).join(' *** ')} *** No returns. Ever. *** Now with SSL encryption! ***</marquee></td></tr>
<tr>
<td class="sidebar">
  <b>NAVIGATION</b><br><br>
  &raquo; <a href="/classic/" id="nav-home">Home</a><br>
  &raquo; <a href="/classic/search" id="nav-search">Search</a><br>
  &raquo; <a href="/classic/pets/random" id="nav-random">I'm Feeling Lucky</a><br>
  &raquo; <a href="/classic/bag" id="nav-bag">My Bag (${bagCount})</a><br>
  &raquo; <a href="/classic/guestbook" id="nav-guestbook">Guestbook</a><br>
  &raquo; <a href="/" id="nav-modern">Modern Store</a><br><br>
  ${account
        ? `<b>Logged in as:</b><br><font color="#00ff00">${h(account.handle)}</font><br>Gold: <font color="#ffff00">${account.gold}</font><br><br>
           <form method="post" action="/classic/logout" id="logout-form">${csrfField(req)}<input type="submit" value="Log Out" id="logout-button"></form>`
        : '<a href="/classic/login" id="nav-login">Log In / Sign Up</a>'}
  <br><br><div class="construction"></div>
  <font size="2">This site is under construction!</font>
  <br><br><font size="2">You are visitor number:</font><br>${counter()}
</td>
<td class="content">
${body}
</td>
</tr>
<tr><td colspan="2" align="center" bgcolor="#000000">
  <font color="#c0c0c0" size="2">
    [ <a href="#" style="color:#ffff00">&lt;&lt; Prev</a> | <a href="#" style="color:#ffff00">Dangerous Pets Webring</a> | <a href="#" style="color:#ffff00">Next &gt;&gt;</a> ]<br>
    Best viewed in Netscape Navigator 4.0 at 800x600. &copy;1999 Dangerous Pets. A load testing playground from
    <a href="https://loadster.com/" style="color:#00ffff">Loadster</a>. All gold is imaginary.
  </font>
</td></tr>
</table>
</div>
</body>
</html>`;
}

function flashHtml (req) {
    const message = takeFlash(req);

    return message ? `<div class="flash" id="flash">${h(message)}</div>` : '';
}

function petRows (list) {
    return list.map(pet => `<tr>
  <td align="center"><a href="/classic/pets/${pet.id}"><img class="pet" src="${pet.image}" width="64" height="64" alt="${h(pet.name)}" border="0"></a></td>
  <td><a href="/classic/pets/${pet.id}" class="pet-link" id="pet-link-${pet.id}">${h(pet.name)}</a><br><font size="2">${h(pet.type)}</font></td>
  <td>${skulls(pet.danger)}</td>
  <td align="right"><b>${pet.price}</b> gold</td>
</tr>`).join('\n');
}

/* ------------------------------------------------------------------------------------------------------------ */

router.get('/', (req, res) => {
    visitorCount++;

    res.send(page(req, 'Home', `
${flashHtml(req)}
<h2>Welcome to Dangerous Pets!!! <span class="blink"><font color="#ff0000">NEW!</font></span></h2>
<p>Thank you for visiting our <b>World Wide Web</b> site. We have the finest selection of dangerous pets on the
Information Superhighway. Please sign our guestbook!</p>
${req.account ? '' : `<p><a href="/classic/login" id="login-link"><b>Log in or sign up</b></a> to start your collection.</p>`}
<h3>Our Pets</h3>
<table class="pets" cellspacing="0" width="100%" id="pet-table">
<tr bgcolor="#000080"><th><font color="#ffffff">Photo</font></th><th><font color="#ffffff">Pet</font></th><th><font color="#ffffff">Danger</font></th><th><font color="#ffffff">Price</font></th></tr>
${petRows(pets.filter(pet => !pet.flashSale))}
</table>
<p><font size="2">Prices subject to change. Pets subject to escape.</font></p>`));
});

router.get('/pets/random', (req, res) => {
    res.redirect(302, `/classic/pets/${pick(pets.filter(pet => !pet.flashSale)).id}`);
});

router.get('/pets/:id', (req, res) => {
    const pet = findPet(req.params.id);

    if (!pet) {
        return res.status(404).send(page(req, 'Not Found', `<h2>404 Pet Not Found</h2><p>It got out. <a href="/classic/">Home</a></p>`));
    }

    const stock = datastore.stockRemaining(pet.id);

    res.send(page(req, pet.name, `
${flashHtml(req)}
<h2 id="pet-name">${h(pet.name)}</h2>
<table cellpadding="6"><tr>
<td valign="top"><img class="pet" src="${pet.image}" width="192" height="192" alt="${h(pet.name)}" border="2"></td>
<td valign="top">
  <p>${h(pet.description)}</p>
  <p><b>Type:</b> ${h(pet.type)}<br>
     <b>Danger:</b> ${skulls(pet.danger)} (${pet.danger}/10)<br>
     <b>Temperament:</b> ${h(pet.temperament)}<br>
     <b>Diet:</b> ${h(pet.diet)}<br>
     <b>Stock:</b> <span id="stock">${stock === null ? 'Plenty' : stock}</span><br>
     <b>Price:</b> <font color="#cc0000" size="5" id="price">${pet.price}</font> gold</p>
  ${pet.waiverRequired ? '<p><font color="#cc0000"><b>WARNING:</b> A signed liability waiver is required for this pet.</font></p>' : ''}
  <form method="post" action="/classic/bag" id="add-to-bag-form">
    ${csrfField(req)}
    <input type="hidden" name="pet_id" value="${h(pet.id)}">
    <input type="submit" value="Add to Bag" id="add-to-bag">
  </form>
</td></tr></table>
<p><a href="/classic/">&lt;&lt; Back to all pets</a></p>`));
});

router.get('/search', async (req, res, next) => {
    try {
        const q = String(req.query.q || '').trim();
        let results = '';

        if (q) {
            await searchCost();

            const matches = pets.filter(pet => !pet.flashSale && (pet.name.toLowerCase().includes(q.toLowerCase()) || pet.type.toLowerCase().includes(q.toLowerCase())));

            results = matches.length
                ? `<p id="result-count">Found <b>${matches.length}</b> pet(s) matching "${h(q)}".</p><table class="pets" cellspacing="0" width="100%">${petRows(matches)}</table>`
                : `<p id="result-count">No pets found matching "${h(q)}". Try "dragon".</p>`;
        }

        res.send(page(req, 'Search', `
<h2>Search Our Pets</h2>
<form method="get" action="/classic/search" id="search-form">
  <input type="text" name="q" value="${h(q)}" size="30" id="search-input">
  <input type="submit" value="Search!" id="search-button">
</form>
${results}`));
    } catch (err) {
        next(err);
    }
});

function loginPage (req, { error, next: nextUrl = '' } = {}) {
    return page(req, 'Log In', `
${error ? `<div class="error" id="login-error">${h(error)}</div>` : flashHtml(req)}
<table width="100%" cellpadding="10"><tr>
<td valign="top" width="50%">
  <h2>Log In</h2>
  <form method="post" action="/classic/login" id="login-form">
    ${csrfField(req)}
    <input type="hidden" name="next" value="${h(nextUrl)}">
    <table>
      <tr><td><label for="login-username">Username:</label></td><td><input type="text" name="username" id="login-username" size="20"></td></tr>
      <tr><td><label for="login-password">Password:</label></td><td><input type="password" name="password" id="login-password" size="20"></td></tr>
      <tr><td></td><td><input type="submit" value="Log In" id="login-button"></td></tr>
    </table>
  </form>
  <p><font size="2">Psst: the house bots <b>bot0001</b> to <b>bot9999</b> use the password <b>dangerous</b>.</font></p>
</td>
<td valign="top" width="50%">
  <h2>New Here? Sign Up!</h2>
  <form method="post" action="/classic/register" id="register-form">
    ${csrfField(req)}
    <table>
      <tr><td><label for="register-username">Username:</label></td><td><input type="text" name="username" id="register-username" size="20"></td></tr>
      <tr><td><label for="register-password">Password:</label></td><td><input type="password" name="password" id="register-password" size="20"></td></tr>
      <tr><td></td><td><label><input type="checkbox" name="bot" value="true" id="register-bot"> I am a robot</label></td></tr>
      <tr><td></td><td><input type="submit" value="Sign Up" id="register-button"></td></tr>
    </table>
  </form>
  <p><font size="2">This isn't a real account. Never use a real password!</font></p>
</td></tr></table>`);
}

function safeNext (value) {
    return typeof value === 'string' && value.startsWith('/classic/') && !value.startsWith('//') ? value : '/classic/';
}

async function logIn (req, res, account, nextUrl) {
    // A fresh session cookie on login, so nobody can fixate a session id ahead of time
    sessions.delete(req.classic.id);

    const session = newClassicSession(res, req);

    session.apiToken = await datastore.createSession(account);
    session.flash = `Welcome, ${account.handle}! You have ${account.gold} gold.`;

    res.redirect(303, safeNext(nextUrl));
}

router.get('/login', (req, res) => {
    res.send(loginPage(req, { next: req.query.next }));
});

router.post('/login', requireCsrf, async (req, res, next) => {
    try {
        const { username, password } = req.body;
        const account = username && password && await datastore.findAccountByUsernameAndPassword(String(username), String(password));

        if (!account) {
            return res.status(401).send(loginPage(req, { error: 'Invalid username or password. Please try again.', next: req.body.next }));
        }

        await logIn(req, res, account, req.body.next);
    } catch (err) {
        next(err);
    }
});

router.post('/register', requireCsrf, async (req, res, next) => {
    try {
        const { username, password, bot } = req.body;

        if (!username || !password || username.length < 3 || username.length > 50 || password.length < 6 || password.length > 100) {
            return res.status(400).send(loginPage(req, { error: 'Usernames need 3 to 50 characters, and passwords need 6 to 100.' }));
        }

        let account;

        try {
            account = await datastore.createAccount(String(username), String(password), { isBot: bot === 'true' });
        } catch (err) {
            return res.status(409).send(loginPage(req, { error: err.message }));
        }

        await logIn(req, res, account, '/classic/');
    } catch (err) {
        next(err);
    }
});

router.post('/logout', requireCsrf, async (req, res) => {
    if (req.classic.apiToken) {
        await datastore.deleteSession(req.classic.apiToken);
    }

    sessions.delete(req.classic.id);
    res.clearCookie(COOKIE, { path: '/classic' });
    res.redirect(303, '/classic/');
});

function bagPage (req, error) {
    const bag = req.apiSession.bag;
    const subtotal = bag.reduce((sum, pet) => sum + pet.price, 0);
    const rows = bag.map((pet, index) => `<tr>
  <td><img class="pet" src="${pet.image}" width="40" height="40" alt=""></td>
  <td>${h(pet.name)}${pet.waiverRequired ? ' <font color="#cc0000">(waiver required)</font>' : ''}</td>
  <td align="right">${pet.price} gold</td>
  <td><form method="post" action="/classic/bag/remove" style="margin:0">${csrfField(req)}<input type="hidden" name="pet_id" value="${h(pet.id)}"><input type="submit" value="Remove" id="remove-${index}"></form></td>
</tr>`).join('\n');

    return page(req, 'My Bag', `
${error ? `<div class="error" id="checkout-error">${h(error)}</div>` : flashHtml(req)}
<h2>My Bag</h2>
${bag.length ? `
<table class="pets" cellspacing="0" width="100%" id="bag-table">
<tr bgcolor="#000080"><th></th><th><font color="#ffffff">Pet</font></th><th><font color="#ffffff">Price</font></th><th></th></tr>
${rows}
<tr><td colspan="2" align="right"><b>Subtotal:</b></td><td align="right"><b id="subtotal">${subtotal} gold</b></td><td></td></tr>
</table>
<h3>Check Out</h3>
<form method="post" action="/classic/checkout" id="checkout-form">
  ${csrfField(req)}
  <p><label for="shipping">Shipping method:</label>
  <select name="shipping" id="shipping">
    ${Object.entries(SHIPPING).map(([method, details]) => `<option value="${method}">${h(details.name)} (${details.cost} gold)</option>`).join('')}
  </select></p>
  <p>Insurance:<br>
    ${Object.entries(INSURANCE).map(([plan, details]) => `<label><input type="radio" name="insurance" value="${plan}" id="insurance-${plan}"${plan === 'none' ? ' checked' : ''}> ${h(details.name)} (${details.cost} gold)</label><br>`).join('')}
  </p>
  <p><label><input type="checkbox" name="waiver_accepted" value="true" id="waiver-accepted"> I accept the <a href="/waiver.txt" target="_blank">liability waiver</a></label><br>
     <label for="signed-by">Signed by:</label> <input type="text" name="signed_by" id="signed-by" size="25"></p>
  <p><input type="submit" value="Place Order!!" id="place-order"></p>
</form>` : '<p id="bag-empty">Your bag is empty! <a href="/classic/">Go shopping</a>.</p>'}`);
}

router.get('/bag', requireLogin, (req, res) => {
    res.send(bagPage(req));
});

router.post('/bag', requireLogin, requireCsrf, (req, res) => {
    const pet = findPet(req.body.pet_id);

    if (!pet) {
        return res.status(404).send(page(req, 'Not Found', '<h2>No such pet</h2><p><a href="/classic/">Home</a></p>'));
    }

    try {
        checkCanAddToBag(pet, req.apiSession.bag);
    } catch (err) {
        flash(req, err.message);

        return res.redirect(303, `/classic/pets/${pet.id}`);
    }

    req.apiSession.bag.push(pet);
    flash(req, `Added a ${pet.name} to your bag.`);
    res.redirect(303, '/classic/bag');
});

router.post('/bag/remove', requireLogin, requireCsrf, (req, res) => {
    const index = req.apiSession.bag.findIndex(pet => pet.id === req.body.pet_id);

    if (index >= 0) {
        req.apiSession.bag.splice(index, 1);
    }

    res.redirect(303, '/classic/bag');
});

router.post('/checkout', requireLogin, requireCsrf, async (req, res, next) => {
    try {
        const { order } = await placeOrder(req.account, req.apiSession.bag, {
            shipping: req.body.shipping,
            insurance: req.body.insurance,
            waiver: req.body.waiver_accepted === 'true' ? { accepted: true, signedBy: req.body.signed_by } : null
        });

        res.redirect(303, `/classic/receipt/${order.number}`);
    } catch (err) {
        if (err instanceof HttpError) {
            return res.status(err.status).send(bagPage(req, err.message));
        }

        next(err);
    }
});

router.get('/receipt/:number', requireLogin, (req, res) => {
    const order = datastore.findOrder(req.params.number);

    if (!order || order.accountId !== req.account.id) {
        return res.status(404).send(page(req, 'Not Found', '<h2>Receipt not found</h2><p><a href="/classic/">Home</a></p>'));
    }

    res.send(page(req, `Receipt ${order.number}`, `
<h2><font color="#008000">Thank You For Your Order!</font></h2>
<p>Your order number is <b id="order-number">${h(order.number)}</b>. Please print this page for your records.</p>
<table class="pets" cellspacing="0" width="100%" id="receipt-table">
${order.items.map(item => `<tr><td>${h(item.name)}</td><td align="right">${item.price} gold</td></tr>`).join('\n')}
<tr><td>Shipping: ${h(order.shipping.name)}</td><td align="right">${order.shipping.cost} gold</td></tr>
<tr><td>Insurance: ${h(order.insurance.name)}</td><td align="right">${order.insurance.cost} gold</td></tr>
<tr><td align="right"><b>TOTAL:</b></td><td align="right"><b id="order-total">${order.total} gold</b></td></tr>
</table>
${order.warnings.map(warning => `<p><font color="#cc0000">${h(warning)}</font></p>`).join('')}
<p>You have <b id="gold-remaining">${req.account.gold}</b> gold remaining.</p>
<p><a href="/classic/">Continue shopping</a></p>`));
});

router.get('/guestbook', (req, res) => {
    res.send(page(req, 'Guestbook', `
<h2>Guestbook</h2>
<p><img class="pet" src="/images/rabid_raccoon.png" width="96" height="96" alt="Rabid Raccoon" align="left" hspace="10">
The guestbook is temporarily closed after the Rabid Raccoon signed it. Then ate it.</p>
<p>We are working on a new guestbook. It will be fireproof.</p>
<br clear="all">`));
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
    console.error(err);

    const status = err instanceof HttpError ? err.status : 500;

    res.status(status).send(page(req, 'Error', `<h2>${status} Error</h2><p>${h(err instanceof HttpError ? err.message : 'Something went wrong. Probably the Plague Rat.')}</p><p><a href="/classic/">Home</a></p>`));
});

export default router;
