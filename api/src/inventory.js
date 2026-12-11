/**
 * The pets for sale. The first twelve are the originals, with the same ids, names, types, and prices they've
 * always had, so older scripts keep working. The rest are limited-stock rarities and a flash sale exclusive.
 */
const pets = [
    {
        id: 'bearded_tiger',
        name: 'Bearded Tiger',
        type: 'Mammal',
        price: 200,
        danger: 7,
        temperament: 'Philosophical',
        diet: 'Gazelles, unsolicited advice',
        description: 'Strokes its beard thoughtfully before it pounces. Gives surprisingly good life advice.'
    },
    {
        id: 'carnivorous_ram',
        name: 'Carnivorous Ram',
        type: 'Mammal',
        price: 50,
        danger: 4,
        temperament: 'Headstrong',
        diet: 'Other sheep (awkward)',
        description: 'A starter pet for the aspiring keeper. Mostly rams things. Occasionally eats them.'
    },
    {
        id: 'spiky_dragon',
        name: 'Spiky Dragon',
        type: 'Reptile',
        price: 300,
        danger: 8,
        temperament: 'Prickly',
        diet: 'Knights, kettle chips',
        description: 'Cannot be hugged. Do not try to hug it. The last person who tried is now a pincushion.'
    },
    {
        id: 'cthulhu_hound',
        name: 'Cthulhu Hound',
        type: 'Mammal',
        price: 250,
        danger: 9,
        temperament: 'Eldritch',
        diet: 'Sanity, kibble',
        description: 'Fetches things from dimensions you did not know existed. Do not make eye contact with the frisbee it brings back.'
    },
    {
        id: 'pampered_poodle',
        name: 'Pampered Poodle',
        type: 'Mammal',
        price: 350,
        danger: 6,
        temperament: 'Entitled',
        diet: 'Wagyu, the souls of lesser groomers',
        description: 'Looks harmless. Is not. Has ended three grooming careers and one marriage.'
    },
    {
        id: 'killer_bees',
        name: 'Killer Bees',
        type: 'Insect',
        price: 400,
        danger: 7,
        temperament: 'Organized',
        diet: 'Pollen, grudges',
        description: 'Sold by the swarm. Count included: approximately "a lot". Excellent honey, if you can get to it.'
    },
    {
        id: 'plague_rat',
        name: 'Plague Rat',
        type: 'Rodent',
        price: 350,
        danger: 6,
        temperament: 'Historic',
        diet: 'Grain, ethernet cables',
        description: 'A direct descendant of some very famous rats. Chews through cables, which explains a few of our outages.'
    },
    {
        id: 'pocket_rex',
        name: 'Pocket Rex',
        type: 'Dinosaur',
        price: 800,
        danger: 7,
        temperament: 'Furious',
        diet: 'Ankles',
        description: 'All of the rage of a T. rex in a convenient travel size. Tiny arms, enormous grudge.'
    },
    {
        id: 'rabid_raccoon',
        name: 'Rabid Raccoon',
        type: 'Mammal',
        price: 150,
        danger: 5,
        temperament: 'Unhinged',
        diet: 'Garbage, more garbage',
        description: 'Washes its food obsessively, then throws it at you. Foams at the mouth, but in a fun way.'
    },
    {
        id: 'mad_doge',
        name: 'Mad Doge',
        type: 'Mammal',
        price: 100,
        danger: 3,
        temperament: 'Such anger',
        diet: 'Very treats',
        description: 'Much fury. Very bite. Wow. Value fluctuates wildly depending on the market.'
    },
    {
        id: 'zombie_dragon',
        name: 'Zombie Dragon',
        type: 'Reptile',
        price: 800,
        danger: 9,
        temperament: 'Undead',
        diet: 'Brains, flambeed',
        description: 'Technically deceased. Practically a problem. Breathes fire and also smells like it.'
    },
    {
        id: 'vampire_rat',
        name: 'Vampire Rat',
        type: 'Mammal',
        price: 600,
        danger: 5,
        temperament: 'Nocturnal',
        diet: 'Type O negative',
        description: 'Sleeps all day in a tiny coffin. Must be invited into your home, which you will regret.'
    },
    {
        id: 'albino_killer_bees',
        name: 'Albino Killer Bees',
        type: 'Insect',
        price: 900,
        danger: 8,
        temperament: 'Ghostly',
        diet: 'Moonlight nectar',
        description: 'A rare pale swarm. You will not see them coming, mostly because they are the color of everything.',
        limited: true,
        capacity: 5
    },
    {
        id: 'shadow_cthulhu_hound',
        name: 'Shadow Cthulhu Hound',
        type: 'Mammal',
        price: 1200,
        danger: 10,
        temperament: 'Unknowable',
        diet: 'Light itself',
        description: 'Casts no shadow because it is one. Extremely limited stock, because we keep losing them.',
        limited: true,
        capacity: 3,
        waiverRequired: true
    },
    {
        id: 'frost_zombie_dragon',
        name: 'Frost Zombie Dragon',
        type: 'Reptile',
        price: 1500,
        danger: 10,
        temperament: 'Chilling',
        diet: 'Frozen brains',
        description: 'Breathes ice instead of fire, which is somehow worse. Ships in a refrigerated armored crate.',
        limited: true,
        capacity: 3,
        waiverRequired: true
    },
    {
        id: 'golden_pocket_rex',
        name: 'Golden Pocket Rex',
        type: 'Dinosaur',
        price: 450,
        listPrice: 1600,
        danger: 10,
        temperament: 'Smug',
        diet: 'Ankles (gold-plated)',
        description: 'Only available during a flash sale. When it is gone, it is gone. Until the next flash sale.',
        flashSale: true,
        waiverRequired: true
    }
].map(pet => ({
    image: `/images/${pet.id}.png`,
    limited: false,
    flashSale: false,
    waiverRequired: false,
    ...pet
}));

/**
 * Pets that are only sold through the HMAC-signed Black Market API.
 */
export const contraband = [
    {
        id: 'radioactive_plague_rat',
        name: 'Radioactive Plague Rat',
        type: 'Rodent',
        price: 666,
        danger: 10,
        temperament: 'Glowing',
        diet: 'Uranium pellets',
        description: 'Glows in the dark. Also glows in the light. Do not keep it near your other pets, or your bones.'
    },
    {
        id: 'bootleg_spiky_dragon',
        name: 'Bootleg Spiky Dragon',
        type: 'Reptile',
        price: 120,
        danger: 8,
        temperament: 'Suspicious',
        diet: 'Off-brand knights',
        description: 'Fell off the back of a wagon. Spikes may be glued on. No receipts, no questions.'
    },
    {
        id: 'counterfeit_poodle',
        name: 'Counterfeit Poodle',
        type: 'Mammal',
        price: 75,
        danger: 9,
        temperament: 'Fraudulent',
        diet: 'Unknown (it will not say)',
        description: 'Not a poodle. Nobody knows what it is. It knows what you are, though.'
    }
].map(pet => ({
    image: `/images/${pet.id}.png`,
    limited: false,
    flashSale: false,
    waiverRequired: false,
    contraband: true,
    ...pet
}));

export function findPet (id) {
    return pets.find(pet => pet.id === id);
}

export function findContraband (id) {
    return contraband.find(pet => pet.id === id);
}

export const PET_TYPES = [...new Set(pets.map(pet => pet.type))];

export default pets;
