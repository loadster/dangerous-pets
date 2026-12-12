import express from 'express';
import cors from 'cors';
import compression from 'compression';
import multer from 'multer';
import path from 'path';
import swaggerUiDist from 'swagger-ui-dist';
import { fileURLToPath } from 'url';
import config from './config.js';
import { applySabotage, loadSimulation } from './load.js';
import { buildOpenApiSpec } from './openapi.js';
import apiRouter from './routes/api.js';
import blackMarketRouter from './routes/blackMarket.js';
import staffRouter from './routes/staff.js';
import statusRouter, { statusStream } from './routes/status.js';
import feedsRouter from './routes/feeds.js';
import classicRouter from './routes/classic.js';
import { HttpError, randomId } from './util.js';

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const staticContentPath = path.join(__dirname, '../../web/dist');

app.set('json spaces', 2);
app.set('trust proxy', true);
app.disable('x-powered-by');

// When CANONICAL_HOST is set (production), permanently redirect any other hostname there,
// preserving the path. Unset by default so local dev and self-hosted instances are unaffected.
app.use((req, res, next) => {
    if (config.canonicalHost && req.hostname && req.hostname !== config.canonicalHost) {
        // 308 for non-GET so clients replaying old API scripts keep their method and body
        const status = (req.method === 'GET' || req.method === 'HEAD') ? 301 : 308;

        return res.redirect(status, `https://${config.canonicalHost}${req.originalUrl}`);
    }

    next();
});

app.use(cors({
    origin: '*',
    exposedHeaders: ['Location', 'Link', 'Retry-After', 'X-Total-Count', 'X-Cache', 'X-Pet-Panic', 'X-Escaped-Pet',
        'X-Sabotaged', 'X-Request-Id', 'Idempotent-Replayed', 'Server-Timing']
}));

// The live status stream stays outside compression and the load simulation, so watching doesn't add load
app.get('/api/status/stream', statusStream);

app.use(compression());

app.use((req, res, next) => {
    res.set('X-Request-Id', randomId('req', 12));
    next();
});

app.use(express.static(staticContentPath));

// Keep the raw body around, since Black Market signatures are computed over it
const keepRawBody = (req, res, buffer) => {
    req.rawBody = buffer.toString('utf8');
};

app.use(express.json({ verify: keepRawBody }));
app.use(express.urlencoded({ extended: true, verify: keepRawBody }));

// A plain liveness check for uptime monitors. Supports ?sabotage= too, for practicing alerts.
app.get('/healthz', async (req, res) => {
    if (await applySabotage(req, res, req.query.sabotage)) {
        return;
    }

    res.type('text/plain').send('ok');
});

// The OpenAPI spec, and Swagger UI to browse it
app.get('/api/openapi.json', (req, res) => {
    res.json(buildOpenApiSpec(`${req.protocol}://${req.get('host')}/api`));
});

app.get(['/api-docs', '/api-docs/'], (req, res) => {
    res.type('text/html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Dangerous Pets API</title>
  <link rel="icon" type="image/png" href="/favicon-32x32.png">
  <link rel="stylesheet" href="/api-docs/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/api-docs/swagger-ui-bundle.js"></script>
  <script>SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger-ui', deepLinking: true });</script>
</body>
</html>`);
});

app.use('/api-docs', express.static(swaggerUiDist.getAbsoluteFSPath(), { index: false }));

// Everything under /api goes through the load simulation: slowness, overload errors, and sabotage
app.use('/api', loadSimulation);
app.use('/api/status', statusRouter);
app.use('/api/black-market', blackMarketRouter);
app.use('/api/staff', staffRouter);
app.use('/api', apiRouter);

app.use('/api', (req, res) => {
    res.status(404).json({ message: `No such endpoint: ${req.method} ${req.originalUrl}` });
});

// The 1999 storefront: server-rendered pages, cookie sessions, CSRF tokens, and form posts
app.use('/classic', loadSimulation, classicRouter);

app.use(feedsRouter);

// The web app uses history-mode routing, so any other page path gets the app shell
app.get('*', (req, res) => {
    res.sendFile(path.join(staticContentPath, 'index.html'));
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return;
    }

    if (err instanceof HttpError) {
        res.set(err.headers);

        return res.status(err.status).json({ message: err.message, ...err.extra });
    }

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'That request body isn\'t valid JSON.' });
    }

    if (err instanceof multer.MulterError) {
        return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: `Upload problem: ${err.message}` });
    }

    console.error(err);

    res.status(500).json({ message: 'Something went wrong. Probably the Plague Rat.' });
});

app.listen(config.port, () => {
    console.log(`Dangerous Pets is open on port ${config.port}`);
});
