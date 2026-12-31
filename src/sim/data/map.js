// The galaxy map: map sizes, node types and odds, shop, dock, events, the act. Part of the game's numbers (src/sim/data.js re-exports every file here).

// Maps (PER-320). The old act (classic: 3 columns of 2 sectors) stays for tests. A full run is 6 fight columns of 3 to 4 nodes
// with crossing routes and then the boss (15 to 20 minutes); a quick run is 2 columns and the boss (3 sectors, about 6 minutes).
//  coreMul: the hive core has this many times the health of the CURVE row (1 at the first sector, full from the second on): longer fights.
//  kMax: difficulty tier (CURVE index, 0 = first sector, 2 = third sector of the old act, 3 = boss) of the last fight column; the columns before it step up evenly.
export const MAPS = {
  classic: { fightCols: 3, size: [2, 2], kMax: 2, bossK: 3 },
  full:    { fightCols: 6, size: [3, 4], kMax: 3.0, bossK: 4, coreMul: 2.4 },
  quick:   { fightCols: 2, size: [3, 3], kMax: 0.7, bossK: 1.4, coreMul: 1.3 },
};

// Node types on the map. 'unknown' turns into one of UNKNOWN_ODDS when you pick it.
export const NODE_TYPES = {
  fight:   { label: 'Sector',      text: 'A hive sector. Win it, take a card and an outpost.' },
  elite:   { label: 'Elite',       text: 'A harder sector with an elite guard. Win it for a rare card and more salvage.' },
  shop:    { label: 'Trade post',  text: 'No fight. Buy cards for ore; mothership parts are cheaper here.' },
  dock:    { label: 'Repair dock', text: 'No fight. The crew rebuilds fighters for free and adds a crystal.' },
  event:   { label: 'Event',       text: 'A short story with a choice and a price.' },
  unknown: { label: 'Unknown',     text: 'Something is out there. You only learn what when you jump.' },
  boss:    { label: 'Act boss',    text: 'The hive heart.' },
};

// Wreckfields (PER-341): laid over a finished map with their own seeded generator, so the rest of every map stays as it was: in each fight column
// one fight node becomes a Wreckfield with this chance.
export const WRECKFIELDS = { perColumn: 0.3 };
export const UNKNOWN_ODDS = { fight: 4, event: 3.5, elite: 1, shop: 1, dock: 1 };

// Weights of node types in the middle columns (shop, dock and elite only from the third column; each at most once per column).
export const NODE_WEIGHTS = { fight: 5, unknown: 2.2, event: 1.6, shop: 1.1, dock: 1.1, elite: 1.4 };

export const ELITE = { k: 0.8, hiveHp: 1.15, salvage: 1.5, spines: 1 };

export const SHOP = { price: { common: 70, rare: 120, legendary: 200 }, partDiscount: 0.75, crystal: 60, crystalMax: 2, cards: 3 };

export const DOCK = { fighters: 4, crystal: 1 };

// Events: choices with a price. fx keys: ore, crystal, fighter, heavy (added, negative = paid), card ('common'|'rare'|'any' = a free card),
// next (the hive of the next fight: { hiveHp: +share }).
export const EVENTS = [
  { id: 'distress', name: 'Distress signal', text: 'A wrecked hauler calls for help. Its crew is alive, its cargo is not locked.', choices: [
    { label: 'Send a rescue team', text: 'Pay 40 ore. The crew joins you as 3 fighters.', fx: { ore: -40, fighter: 3 } },
    { label: 'Take the cargo', text: '+80 ore, but the hive hears the call: next sector 15 % tougher.', fx: { ore: 80, next: { hiveHp: 0.15 } } },
    { label: 'Fly on', text: 'Nothing happens.', fx: {} } ] },
  { id: 'derelict', name: 'Derelict carrier', text: 'A dead carrier drifts here. Its hangar doors are open and the lights are on.', choices: [
    { label: 'Board it', text: '+1 Mk II ship and +1 crystal, but next sector 20 % tougher.', fx: { heavy: 1, crystal: 1, next: { hiveHp: 0.2 } } },
    { label: 'Strip the hull', text: '+90 ore, safe.', fx: { ore: 90 } },
    { label: 'Leave it', text: 'Nothing happens.', fx: {} } ] },
  { id: 'defector', name: 'Hive defector', text: 'A drone breaks from the swarm and begs you to take it in.', choices: [
    { label: 'Take it in', text: 'A rare card, but the hive hunts you: next sector 25 % tougher.', fx: { card: 'rare', next: { hiveHp: 0.25 } } },
    { label: 'Trade it', text: '+50 ore.', fx: { ore: 50 } },
    { label: 'Shoot it', text: 'Nothing happens.', fx: {} } ] },
  { id: 'toll', name: 'Pirate toll', text: 'A pirate wing blocks the lane and wants a toll.', choices: [
    { label: 'Pay the toll', text: 'Pay 60 ore. They let you through.', fx: { ore: -60 } },
    { label: 'Fight them off', text: 'Lose 2 fighters, take their loot: +1 crystal and +40 ore.', fx: { fighter: -2, crystal: 1, ore: 40 } },
    { label: 'Turn around', text: 'The next sector is 10 % tougher: they tell the hive.', fx: { next: { hiveHp: 0.1 } } } ] },
  { id: 'storm', name: 'Crystal storm', text: 'A storm of loose crystal rolls through the lane. Beautiful, and sharp.', choices: [
    { label: 'Harvest it', text: '+2 crystal, but the storm tears at you: next sector 10 % tougher.', fx: { crystal: 2, next: { hiveHp: 0.1 } } },
    { label: 'Skim the edge', text: '+1 crystal, safe.', fx: { crystal: 1 } } ] },
  { id: 'forge', name: 'Old forge', text: 'An automated forge still runs. It will melt two ships into one better one.', choices: [
    { label: 'Merge two fighters', text: 'Pay 20 ore: 2 Mk I become 1 Mk II.', fx: { ore: -20, fighter: -2, heavy: 1 } },
    { label: 'Sell scrap', text: '+60 ore.', fx: { ore: 60 } },
    { label: 'Fly on', text: 'Nothing happens.', fx: {} } ] },
  { id: 'smuggler', name: 'Smuggler', text: 'A smuggler offers you a crate from a place nobody asks about.', choices: [
    { label: 'Buy the crate', text: 'Pay 70 ore for a card.', fx: { ore: -70, card: 'any' } },
    { label: 'Haggle', text: 'Pay 30 ore for a common card.', fx: { ore: -30, card: 'common' } },
    { label: 'Decline', text: 'Nothing happens.', fx: {} } ] },
];

export const ACT = { duels: 3, perColumn: 2, pressureStep: { waveStart: 1, waveGrow: 0.04, spawnEvery: -0.4, harvesters: 0 } };
