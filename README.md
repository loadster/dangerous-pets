# Dangerous Pets

Dangerous Pets is a fictional pet store for practicing load testing and monitoring with
[Loadster](https://loadster.com/). It's the store in the [Loadster Manual](https://loadster.com/manual/)'s examples
and screenshots, and it's built to give every kind of Loadster bot something real to do:

* **Protocol Bots** get a REST API with bearer tokens, JWTs with refresh tokens, HTTP Basic auth, HMAC-signed
  requests, idempotency keys, pagination, async jobs, file uploads, redirects, XML, and an OpenAPI spec to import.
* **Browser Bots and Playwright** get a single-page app with deep links, test ids, selects, iframes, hover menus,
  modals, a canvas signature pad, file uploads, and things that take a while to finish.
* **Dangerous Pets Classic** at `/classic/` is a 1999-style server-rendered store with cookie sessions, CSRF
  tokens in hidden form fields, and form posts, the kind of site that needs capturing rules.
* **Load tests** find real trouble: the store slows down as traffic grows, checkout funnels through one vault
  that jams, limited-stock pets oversell under a race condition, and a flash sale makes a spike every hour.
* **Monitors** have `/healthz`, a status API, and a way to break things on purpose.

It runs at **https://dangerouspetstore.dev**. Everything lives in memory and resets whenever the store restarts.

## Running Your Own

```
$ docker pull quay.io/loadster/dangerous-pets
$ docker run -it -p3001:3001 quay.io/loadster/dangerous-pets
```

Then open http://localhost:3001. To run from source instead, build the web app and start the API:

```
$ cd web && npm ci && npm run build
$ cd ../api && npm ci && npm run serve
```

## Accounts

* **Sign up** with any username, or use one of the **house bots**: `bot0001` to `bot9999`, all with the password
  `dangerous`. House bots exist on first login, and the Bot Benevolent Fund tops up their gold when it runs low, so
  a load test never runs out of money. Download them as a dataset from `/datasets/bot-accounts.csv?count=500`.
* **Staff** use HTTP Basic auth: `zookeeper` / `feedthebees`.

None of these are real accounts. Never use a real password here.

## What's in the Store

| Path | What it is |
|------|------------|
| `/` | Home, sign up, and log in |
| `/shop`, `/pets/:id` | The catalog, with search, filters, sorting, and paginated reviews |
| `/checkout`, `/orders/:id` | Checkout with shipping, iframe insurance, a liability waiver, and a receipt |
| `/account` | Your pets (feed them, or they escape), your API token, and sabotage switches |
| `/quests` | Odd jobs for gold, which run as async jobs you poll |
| `/leaderboard` | The most dangerous collectors, and the Bot of the Day |
| `/store-health` | Live metrics over Server-Sent Events, and a pet pen that gets restless under load |
| `/black-market` | Contraband, for buyers who can sign their requests with HMAC-SHA256 |
| `/classic/` | Dangerous Pets Classic, the 1999 storefront |
| `/api-docs`, `/api/openapi.json` | Swagger UI and the OpenAPI 3 spec |
| `/healthz`, `/api/status`, `/api/status/stream` | Health check, status JSON, and the live status stream |
| `/feeds/new-arrivals.rss` | An RSS feed, for XPath practice |
| `/datasets/*.csv` | Ready-made datasets: `bot-accounts.csv`, `search-terms.csv`, and `pets.csv` |

See `/api-docs` for every API endpoint, and [examples/](examples/) for k6, JMeter, Locust, Playwright, and Loadster
code block scripts, plus a CI workflow.

## Breaking Things on Purpose

You can make any request misbehave, which is handy for testing validation rules, alerts, and monitors:

* Add `X-Sabotage: <mode>` to a request, or `?sabotage=<mode>` to the URL (including `/healthz`).
* Or arm sabotage for your whole account on the Account page, or with `PUT /api/account/sabotage`.

The modes are `slow`, `sluggish`, `jittery`, `flaky`, `error`, `down`, `timeout`, `garbage`, and `teapot`.

Responses also carry headers worth capturing or validating: `X-Request-Id`, `Server-Timing`, `X-Pet-Panic`
(how stressed the store is), `X-Cache` on pet pages, and `X-Escaped-Pet` when things get really bad.

## Configuration

Every knob is an environment variable, so a private instance can behave the way your demo needs.

| Variable | Default | What it does |
|----------|---------|--------------|
| `PORT` | `3001` | The port to listen on |
| `CANONICAL_HOST` | unset | Permanently redirect any other hostname to this one (the live store uses `dangerouspetstore.dev`) |
| `SIMULATE_LOAD` | `true` | Slow requests down as more are in flight |
| `LOAD_BASE_MS` | `50` | Delay for every API request |
| `LOAD_PER_REQUEST_MS` | `20` | Extra delay for each other request in flight |
| `LOAD_MAX_MS` | `6300` | The most a request is delayed |
| `SIMULATE_ERRORS` | `true` | Return 503s past the overload threshold, and the occasional 500 |
| `OVERLOAD_THRESHOLD` | `300` | Requests in flight before the store starts shedding load |
| `VAULT_HOLD_MS` | `25` | How long each checkout holds the vault lock |
| `VAULT_MAX_QUEUE` | `250` | Checkouts waiting for the vault before it jams (503) |
| `FIX_RACE_CONDITION` | `false` | Stop limited-stock pets from overselling under load |
| `RESTOCK_MINUTES` | `10` | How often limited-stock pets restock |
| `FLASH_SALE_EVERY_MINUTES` | `60` | How often the Golden Pocket Rex flash sale starts |
| `FLASH_SALE_DURATION_MINUTES` | `10` | How long each flash sale lasts |
| `FLASH_SALE_STOCK` | `10` | How many Golden Pocket Rexes each sale has |
| `MINUTES_UNTIL_STARVING` | `60` | How long until an unfed pet escapes |
| `STARTING_GOLD` | `5000` | Gold for new accounts |
| `SEED_ACCOUNT_COUNT` | `9999` | How many house bots there are |
| `SEED_PASSWORD` | `dangerous` | The house bots' password |
| `STAFF_USERNAME`, `STAFF_PASSWORD` | `zookeeper`, `feedthebees` | Staff credentials for HTTP Basic auth |
| `JWT_SECRET`, `URL_SIGNING_SECRET` | random | Signing secrets. Set them to keep tokens and links valid across restarts |
| `JWT_TTL_SECONDS` | `300` | How long JWT access tokens last |
| `APP_VERSION` | `2.0.0` | The version reported by `/api/status` |
