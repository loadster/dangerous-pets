import express from 'express';
import * as datastore from '../datastore.js';
import { contraband, findContraband } from '../inventory.js';
import { authenticate, smugglerAuth, stringToSign } from '../auth.js';
import { withVaultLock } from '../load.js';

/*
 * The Black Market sells contraband pets you can't get in the regular store. Every request has to be signed
 * with HMAC-SHA256, which makes it a good workout for code blocks and the crypto helpers.
 */

const router = express.Router();

// Get (or create) your smuggler key and secret. This one uses your normal bearer token.
router.get('/credentials', authenticate, (req, res) => {
    const { keyId, secret } = datastore.smugglerCredentials(req.account);
    const timestamp = Date.now();
    const example = stringToSign('GET', '/api/black-market/listings', timestamp, '');

    res.json({
        message: 'Keep this secret. Seriously. The smugglers know where your pets live.',
        keyId,
        secret,
        algorithm: 'HMAC-SHA256',
        headers: {
            'X-Smuggler-Key': 'your keyId',
            'X-Timestamp': 'current time in milliseconds since the epoch',
            'X-Signature': 'hex or base64 HMAC-SHA256 of the string to sign, keyed with your secret'
        },
        stringToSignFormat: 'METHOD\\nPATH\\nTIMESTAMP\\nBODY',
        example: {
            stringToSign: example,
            note: 'PATH has no query string. BODY is the exact raw request body, or empty for GET requests.'
        }
    });
});

router.get('/listings', smugglerAuth, (req, res) => {
    res.json({
        message: 'Psst. Over here. No refunds, no receipts, no questions.',
        listings: contraband
    });
});

router.post('/purchase', smugglerAuth, async (req, res, next) => {
    try {
        const pet = findContraband(req.body?.id);

        if (!pet) {
            return res.status(404).json({ message: 'We don\'t carry that. Not officially, anyway.' });
        }

        const result = await withVaultLock(() => {
            if (req.account.gold < pet.price) {
                return null;
            }

            req.account.gold -= pet.price;
            datastore.counters.contrabandSold++;

            return datastore.adoptPet(req.account, pet);
        });

        if (!result) {
            return res.status(409).json({ message: 'Not enough gold! The smugglers don\'t do credit.' });
        }

        res.status(201).json({
            message: `Pleasure doing business. Your ${pet.name} will arrive in an unmarked van.`,
            goldRemaining: req.account.gold,
            pet: datastore.petView(result)
        });
    } catch (err) {
        next(err);
    }
});

export default router;
