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
// with a Quiet sector, one Quiet sector becomes a Wreckfield with this chance (a Wreckfield plays like a Quiet sector, plus wrecks and a few guards).
// PER-411 C: Raid and Armoured-core sectors replace a Rich / Quiet node on their own generator (so old seeds keep their maps): per column chance, and which trait they replace.
export const FORMATION_SECTORS = { perColumn: 0.5, raid: 'rich', armored: 'quiet' };
export const WRECKFIELDS = { perColumn: 0.6, from: 'quiet' };
export const UNKNOWN_ODDS = { fight: 4, event: 3.5, elite: 1, shop: 1, dock: 1 };

// Weights of node types in the middle columns (shop, dock and elite only from the third column; each at most once per column).
export const NODE_WEIGHTS = { fight: 5, unknown: 2.2, event: 1.6, shop: 1.1, dock: 1.1, elite: 1.4 };

export const ELITE = { k: 0.8, hiveHp: 1.15, salvage: 1.5, spines: 1 };

export const SHOP = { price: { common: 70, rare: 120, legendary: 200 }, partDiscount: 0.75, crystal: 60, crystalMax: 2, cards: 3, shipSell: 0.5 };

export const DOCK = { fighters: 4, crystal: 1 };

// Events: choices with a price. fx keys: ore, crystal and any ship kind (fighter, heavy, elite, ...: added, negative = paid),
// card ('common'|'rare'|'any' = a free card), relic (true = a free relic, PER-323), cardLose (give up your newest card), part ('hull'|'laser'|'field': one free level),
// next (the next fight only: hiveHp +share of hive health, k +difficulty tier = "the hive jumps ahead", mods = duel modifiers like cards).
// Every event has a picture (src/ui/eventart.js, by id) and 2 to 3 choices; the text of a choice says its whole effect.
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
  { id: 'colony', name: 'Mining colony', text: 'A mining colony holds out against a hive raid. Its foreman offers a deal over the radio.', choices: [
    { label: 'Break the raid', text: '+2 crystal, but the hive gathers here: next sector one step harder.', fx: { crystal: 2, next: { k: 0.5 } } },
    { label: 'Buy their ore', text: 'Pay 40 ore now, start the next sector with 100 ore more.', fx: { ore: -40, next: { mods: { ore: 100 } } } },
    { label: 'Fly on', text: 'Nothing happens.', fx: {} } ] },
  { id: 'beacon', name: 'Hive beacon', text: 'A hive beacon pulses in the dark and calls the swarm ahead of you.', choices: [
    { label: 'Destroy it', text: 'Lose 2 Mk I in the blast; the next sector is 20 % weaker.', fx: { fighter: -2, next: { hiveHp: -0.2 } } },
    { label: 'Tap its signal', text: '+1 Mk III, but the hive jumps ahead: next sector one step harder.', fx: { elite: 1, next: { k: 0.6 } } },
    { label: 'Leave it', text: 'Nothing happens.', fx: {} } ] },
  { id: 'graveyard', name: 'Ship graveyard', text: 'Hundreds of dead hulls drift in a slow ring. Some still have good plating.', choices: [
    { label: 'Search the wrecks', text: 'Pay 30 ore for the cutters: two modules turn up, take one free in the next hangar.', fx: { ore: -30, moduleOffer: true } },
    { label: 'Pull a laser', text: 'A heavy laser module, fitted free (if a slot is free), but the noise wakes the hive: next sector 15 % tougher.', fx: { module: 'laser', next: { hiveHp: 0.15 } } },
    { label: 'Fly on', text: 'Nothing happens.', fx: {} } ] },
  { id: 'oracle', lab: 3, name: 'Old AI core', text: 'An old AI core floats alone and wants to trade. It knows things about the hive.', choices: [
    { label: 'Trade a card', text: 'Give up your newest card, get a rare card.', fx: { cardLose: 1, card: 'rare' } },
    { label: 'Copy its data', text: 'Next sector: Overdrive fills 40 % faster.', fx: { next: { mods: { odRate: 1.4 } } } },
    { label: 'Sell it', text: '+40 ore.', fx: { ore: 40 } } ] },
  { id: 'vault', lab: 3, name: 'Sealed vault', text: 'A vault from before the hive hangs in the dark. Its lock still works, and something inside hums.', choices: [
    { label: 'Cut it open', text: 'A relic, but the noise carries: next sector 20 % tougher.', fx: { relic: true, next: { hiveHp: 0.2 } } },
    { label: 'Sell the lock', text: '+50 ore.', fx: { ore: 50 } },
    { label: 'Leave it', text: 'Nothing happens.', fx: {} } ] },
  { id: 'rift', name: 'Ion rift', text: 'A rift crackles across the lane. Ships that fly through come out charged, and scorched.', choices: [
    { label: 'Fly through', text: 'Next sector: fighters hit 25 % harder, but the mothership has 25 % less hull.', fx: { next: { mods: { dmg: 1.25, motherHp: 0.75 } } } },
    { label: 'Go around', text: 'Pay 30 ore of fuel. Safe.', fx: { ore: -30 } } ] },
  { id: 'refugees', name: 'Refugee convoy', text: 'A slow convoy of families flees the hive and asks for supplies.', choices: [
    { label: 'Take them aboard', text: 'Pay 50 ore for food; their pilots fly 4 Mk I for you.', fx: { ore: -50, fighter: 4 } },
    { label: 'Escort them out', text: 'They pay +1 crystal and a common card, but you lose time: next sector 10 % tougher.', fx: { crystal: 1, card: 'common', next: { hiveHp: 0.1 } } },
    { label: 'Fly on', text: 'Nothing happens.', fx: {} } ] },
  { id: 'nursery', lab: 3, name: 'Hive nursery', text: 'A soft, glowing nursery of hive eggs. Nothing guards it yet.', choices: [
    { label: 'Burn it', text: 'Lose 1 Mk II to the acid; the next sector is 25 % weaker.', fx: { heavy: -1, next: { hiveHp: -0.25 } } },
    { label: 'Harvest the gel', text: '+2 crystal, but the hive wants it back: next sector one step harder.', fx: { crystal: 2, next: { k: 0.5 } } },
    { label: 'Sneak past', text: 'Nothing happens.', fx: {} } ] },
  { id: 'veteran', rank: 9, name: 'Old wingmate', text: 'A pilot you once flew beside hails you from a patched-up hauler.', choices: [
    { label: 'Share a meal', text: '+60 ore and +1 crystal.', fx: { ore: 60, crystal: 1 } },
    { label: 'Ask for a wing', text: 'Their 2 Mk II join you, but the hive hears the radio: next sector 15 % tougher.', fx: { heavy: 2, next: { hiveHp: 0.15 } } },
    { label: 'Wave and fly on', text: 'Nothing happens.', fx: {} } ] },
];

// Sector bounties (PER-321): every fight and elite sector shows one optional goal on its map card and in the duel. In the first
// BOUNTY.takeBy seconds of the duel you may take it (key B or the button): from then on new hive ships have BOUNTY.hiveHp more health.
// Take it, keep it and win: the reward. Fail it: nothing more is lost. Not taken: nothing happens (autopilot and idle play never take it). goal: miners (miners lost at most n), time (win within n s), lost (ships and
// miners lost at most n), elites (destroy n elite drones; only where elites come), noOd (no Overdrive), built (build at most n ships and miners).
// reward: ore, crystal, card ('common'|'rare').
export const BOUNTY = { takeBy: 20, hiveHp: 0.1 };
export const BOUNTIES = [
  { id: 'nominer', goal: 'miners', n: 0, text: 'Lose no miner', reward: { ore: 40 } },
  { id: 'fast', goal: 'time', n: 75, text: 'Win in under 1:15', reward: { card: 'common' } },
  { id: 'steady', goal: 'lost', n: 1, text: 'Lose at most 1 ship or miner', reward: { crystal: 1 } },
  { id: 'hunter', goal: 'elites', n: 5, text: 'Destroy 5 elite drones', reward: { ore: 60 }, needElites: true },
  { id: 'cold', goal: 'noOd', n: 0, text: 'Win without Overdrive', reward: { card: 'rare' } },
  { id: 'lean', goal: 'built', n: 5, text: 'Win building at most 5 ships and miners', reward: { crystal: 1 } },
];

export const ACT = { duels: 3, perColumn: 2, pressureStep: { waveStart: 1, waveGrow: 0.04, spawnEvery: -0.4, harvesters: 0 } };
