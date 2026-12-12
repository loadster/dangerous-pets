import config from './config.js';
import * as datastore from './datastore.js';
import { findPet } from './inventory.js';
import { signUrlPath } from './auth.js';
import { withVaultLock } from './load.js';
import { HttpError, randomBetween, sleep } from './util.js';

export const SHIPPING = {
    hand_delivery: { name: 'Hand Delivery', cost: 0, description: 'One of our keepers walks it over. Good luck to them.' },
    armored_crate: { name: 'Armored Crate', cost: 25, description: 'Reinforced steel. Mostly bite-proof.' },
    biohazard_drone: { name: 'Biohazard Drone', cost: 50, description: 'Airlifted in a sealed pod. Fast, and nobody has to touch it.' },
    carrier_pigeon: { name: 'Carrier Pigeon', cost: 0, description: 'Free! Not recommended for pets heavier than a pigeon.' }
};

export const INSURANCE = {
    none: { name: 'No Insurance', cost: 0, description: 'Bold.' },
    bite: { name: 'Bite Coverage', cost: 20, description: 'Covers bites, nibbles, and gnawing.' },
    claw: { name: 'Bite & Claw Coverage', cost: 40, description: 'Everything in Bite, plus scratches and maulings.' },
    apocalypse: { name: 'Apocalypse Coverage', cost: 100, description: 'Covers acts of god, acts of dragon, and the end of the world.' }
};

function countBy (items) {
    const counts = new Map();

    for (const item of items) {
        counts.set(item.id, (counts.get(item.id) || 0) + 1);
    }

    return counts;
}

/**
 * Throws if any limited or flash sale pet in the bag isn't available in the quantity wanted.
 */
function checkAvailability (bag) {
    for (const [petId, count] of countBy(bag)) {
        const pet = findPet(petId);

        if (pet?.flashSale && !datastore.flashSaleState().active) {
            const sale = datastore.flashSaleState();

            throw new HttpError(409, `The ${pet.name} is only sold during a flash sale. The next one starts at ${sale.nextStartsAt}.`,
                { petId, nextFlashSaleAt: sale.nextStartsAt });
        }

        const remaining = datastore.stockRemaining(petId);

        if (remaining !== null && remaining < count) {
            throw new HttpError(409, remaining === 0
                ? `Sold out: ${pet.name}. They restock every ${config.restockMinutes} minutes.`
                : `Only ${remaining} ${pet.name} left, but your bag has ${count}.`, { petId, remaining });
        }
    }
}

/**
 * Checks whether a pet can go in the bag right now.
 */
export function checkCanAddToBag (pet, bag) {
    checkAvailability([...bag, pet]);
}

/**
 * Turns the bag into an order. The interesting part is the gap between checking stock and taking it: we look,
 * then await a containment check, then take. Under load, lots of checkouts look at the same time, all see one
 * left, and all take it. That's how you end up selling eleven of the ten Golden Pocket Rexes.
 */
export async function placeOrder (account, bag, options = {}) {
    if (!bag.length) {
        throw new HttpError(400, 'Your bag is empty.');
    }

    const shippingMethod = options.shipping || 'hand_delivery';
    const insurancePlan = options.insurance || 'none';
    const shipping = SHIPPING[shippingMethod];
    const insurance = INSURANCE[insurancePlan];

    if (!shipping) {
        throw new HttpError(422, `Unknown shipping method "${shippingMethod}"`, { field: 'shipping', allowed: Object.keys(SHIPPING) });
    }

    if (!insurance) {
        throw new HttpError(422, `Unknown insurance plan "${insurancePlan}"`, { field: 'insurance', allowed: Object.keys(INSURANCE) });
    }

    let waiver = null;

    if (options.waiverId) {
        const found = datastore.findWaiver(options.waiverId);

        if (!found || found.accountId !== account.id) {
            throw new HttpError(422, 'That waiver doesn\'t exist, or isn\'t yours.', { field: 'waiverId' });
        }

        waiver = { id: found.id, accepted: true, signedBy: found.signedBy };
    } else if (options.waiver?.accepted === true || options.waiver?.accepted === 'true') {
        waiver = { id: null, accepted: true, signedBy: String(options.waiver.signedBy || options.waiver.signature || '').slice(0, 100) || null };
    }

    const needsWaiver = bag.filter(pet => pet.waiverRequired);

    if (needsWaiver.length && !waiver) {
        throw new HttpError(422, 'This order contains pets that require a signed liability waiver.', {
            field: 'waiver',
            petsRequiringWaiver: [...new Set(needsWaiver.map(pet => pet.id))]
        });
    }

    checkAvailability(bag);

    const subtotal = bag.reduce((sum, pet) => sum + (pet.price || 0), 0);
    const total = subtotal + shipping.cost + insurance.cost;

    if (account.gold < total) {
        throw new HttpError(409, 'Not enough gold!', { gold: account.gold, total });
    }

    // The containment check. Note that nothing is locked while we wait here.
    await sleep(randomBetween(30, 100));

    return withVaultLock(() => {
        if (account.gold < total) {
            throw new HttpError(409, 'Not enough gold!', { gold: account.gold, total });
        }

        if (config.fixRaceCondition) {
            checkAvailability(bag);
        }

        const items = [...bag];

        for (const [petId, count] of countBy(items)) {
            datastore.takeFromStock(petId, count);
        }

        account.gold -= total;

        const adopted = items.map(pet => datastore.adoptPet(account, pet));
        const warnings = [];

        if (!waiver) {
            warnings.push('No liability waiver on file. Good luck.');
        }

        if (shippingMethod === 'carrier_pigeon') {
            warnings.push('Carrier pigeon delivery is not recommended for pets heavier than a pigeon.');
        }

        if (insurancePlan === 'none' && items.some(pet => pet.danger >= 9)) {
            warnings.push('You bought an extremely dangerous pet with no insurance. We admire your confidence.');
        }

        const order = datastore.createOrder(account, {
            items: items.map(pet => ({ id: pet.id, name: pet.name, price: pet.price, danger: pet.danger, image: pet.image })),
            subtotal,
            shipping: { method: shippingMethod, name: shipping.name, cost: shipping.cost },
            insurance: { plan: insurancePlan, name: insurance.name, cost: insurance.cost },
            total,
            waiver: waiver || { id: null, accepted: false, signedBy: null },
            petInstanceIds: adopted.map(pet => pet.instanceId),
            warnings
        });

        bag.splice(0);

        return { order, adopted };
    });
}

export function certificatePath (order) {
    const path = `/api/orders/${order.id}/certificate.svg`;

    return `${path}?sig=${signUrlPath(path)}`;
}

export function orderView (order) {
    const { accountId, ...rest } = order;

    return {
        ...rest,
        ...datastore.orderStatus(order),
        links: {
            self: `/api/orders/${order.id}`,
            certificate: certificatePath(order)
        }
    };
}
