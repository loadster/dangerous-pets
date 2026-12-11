import express from 'express';
import config from '../config.js';
import * as datastore from '../datastore.js';
import { staffAuth } from '../auth.js';
import { vaultStatus } from '../load.js';

/*
 * The staff area uses HTTP Basic auth (zookeeper / feedthebees by default). It's public on purpose, so anyone
 * can practice Basic auth, and so you can restock or start a flash sale on your own instance for a spike test.
 */

const router = express.Router();

router.use(staffAuth);

router.get('/report', (req, res) => {
    res.json({
        generatedAt: new Date().toISOString(),
        accounts: datastore.accountCount(),
        sessions: datastore.sessionCount(),
        orders: datastore.orderCount(),
        counters: datastore.counters,
        stock: datastore.stockReport(),
        oversold: datastore.totalOversold(),
        raceConditionFixed: config.fixRaceCondition,
        flashSale: datastore.flashSaleState(),
        vault: vaultStatus()
    });
});

router.post('/restock', (req, res) => {
    datastore.restock();

    res.json({ message: 'Restocked the rare pets. Mind your fingers.', stock: datastore.stockReport() });
});

router.post('/flash-sale', (req, res) => {
    const minutes = Math.min(Math.max(Number(req.body?.minutes) || config.flashSaleDurationMinutes, 1), 120);

    res.json({ message: `Flash sale started for ${minutes} minutes. Brace for the stampede.`, flashSale: datastore.startFlashSale(minutes) });
});

export default router;
