import express from 'express';
import config from '../config.js';
import * as datastore from '../datastore.js';
import pets from '../inventory.js';
import { escapeXml } from '../util.js';

/*
 * Feeds and ready-made datasets: an RSS feed for XML parsing practice, and CSV files you can import straight
 * into a Loadster dataset.
 */

const router = express.Router();

function origin (req) {
    return `${req.protocol}://${req.get('host')}`;
}

router.get('/feeds/new-arrivals.rss', (req, res) => {
    const base = origin(req);
    const sale = datastore.flashSaleState();
    const items = pets.filter(pet => !pet.flashSale).map((pet, index) => `    <item>
      <title>${escapeXml(pet.name)} (${pet.price} gold)</title>
      <link>${base}/pets/${pet.id}</link>
      <guid isPermaLink="false">${pet.id}</guid>
      <category>${escapeXml(pet.type)}</category>
      <description>${escapeXml(pet.description)} Danger: ${pet.danger}/10.</description>
      <pubDate>${new Date(Date.UTC(2026, 0, 1) - index * 86400000 * 3).toUTCString()}</pubDate>
    </item>`);

    items.unshift(`    <item>
      <title>${sale.active ? 'FLASH SALE NOW: Golden Pocket Rex' : 'Next flash sale: Golden Pocket Rex'}</title>
      <link>${base}/pets/golden_pocket_rex</link>
      <guid isPermaLink="false">flash-sale-${sale.active ? sale.startsAt : sale.nextStartsAt}</guid>
      <category>Flash Sale</category>
      <description>${sale.active ? `Only ${sale.stock} left at ${sale.price} gold!` : `Starts ${sale.nextStartsAt}. Limited to ${sale.capacity}.`}</description>
      <pubDate>${new Date(sale.active ? sale.startsAt : Date.now()).toUTCString()}</pubDate>
    </item>`);

    res.type('application/rss+xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Dangerous Pets: New Arrivals</title>
    <link>${base}/</link>
    <description>Freshly captured, barely contained.</description>
    <language>en-us</language>
${items.join('\n')}
  </channel>
</rss>
`);
});

// Usernames and passwords for the house bots, bot0001 through bot9999, which exist as soon as you log in as one
router.get('/datasets/bot-accounts.csv', (req, res) => {
    const count = Math.min(Math.max(parseInt(req.query.count, 10) || 1000, 1), config.seedAccountCount);
    const rows = ['username,password'];

    for (let i = 1; i <= count; i++) {
        rows.push(`bot${String(i).padStart(4, '0')},${config.seedPassword}`);
    }

    res.type('text/csv').attachment('bot-accounts.csv').send(rows.join('\n') + '\n');
});

router.get('/datasets/search-terms.csv', (req, res) => {
    const terms = new Set(['dragon', 'rat', 'rex', 'bees', 'hound', 'mammal', 'reptile', 'poodle', 'zombie', 'golden', 'frost', 'shadow', 'tiger', 'ram', 'doge', 'raccoon', 'vampire', 'kitten']);

    res.type('text/csv').attachment('search-terms.csv').send(['term', ...terms].join('\n') + '\n');
});

router.get('/datasets/pets.csv', (req, res) => {
    const rows = ['id,name,type,price,danger'];

    for (const pet of pets) {
        rows.push([pet.id, pet.name, pet.type, pet.price, pet.danger].join(','));
    }

    res.type('text/csv').attachment('pets.csv').send(rows.join('\n') + '\n');
});

export default router;
