import express from 'express';
import config from '../config.js';
import * as datastore from '../datastore.js';
import * as metrics from '../metrics.js';
import { vaultStatus } from '../load.js';

const router = express.Router();

export function buildStatus () {
    const live = metrics.snapshot();
    const degraded = live.panic.level === 'rampage' || live.errorRate > 0.05;

    return {
        status: degraded ? 'degraded' : 'ok',
        version: config.version,
        time: new Date().toISOString(),
        uptimeSeconds: Math.round((Date.now() - datastore.counters.startedAt) / 1000),
        ...live,
        vault: vaultStatus(),
        flashSale: datastore.flashSaleState(),
        stock: datastore.stockReport(),
        oversold: datastore.totalOversold(),
        totals: {
            accounts: datastore.accountCount(),
            sessions: datastore.sessionCount(),
            ordersPlaced: datastore.counters.ordersPlaced,
            petsSold: datastore.counters.petsSold,
            goldSpent: datastore.counters.goldSpent,
            contrabandSold: datastore.counters.contrabandSold,
            petsEscaped: datastore.counters.petsEscaped,
            questsStarted: datastore.counters.questsStarted,
            selfDeclaredBots: datastore.counters.selfDeclaredBots,
            selfDeclaredHumans: datastore.counters.selfDeclaredHumans
        },
        settings: {
            simulateLoad: config.simulateLoad,
            simulateErrors: config.simulateErrors,
            overloadThreshold: config.overloadThreshold,
            raceConditionFixed: config.fixRaceCondition
        }
    };
}

router.get('/', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(buildStatus());
});

/**
 * A live stream of the store's status as Server-Sent Events, for the Store Health page. This route is mounted
 * outside the load simulation, so watching the store doesn't make it slower.
 */
export function statusStream (req, res) {
    res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
    });
    res.flushHeaders();

    const send = () => {
        res.write(`event: status\ndata: ${JSON.stringify(buildStatus())}\n\n`);
    };

    send();

    const interval = setInterval(send, 1000);

    req.on('close', () => clearInterval(interval));
}

export default router;
