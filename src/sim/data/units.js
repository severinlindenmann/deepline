// Ships: world size, every unit, merges, tiers, motherships and their faction rules. Part of the game's numbers (src/sim/data.js re-exports every file here).

export const WORLD = { w: 640, h: 360 };

export const UNITS = {
  // player side
  mother:  { hp: 420, speed: 0,  radius: 22, range: 95, dmg: 5,  rate: 0.55, sight: 95 },
  miner:   { hp: 18,  speed: 46, radius: 4,  cargo: 10, mineTime: 1.6, cost: 30, build: 2.2 },
  fighter: { hp: 20,  speed: 64, radius: 4,  range: 46, dmg: 4,  rate: 0.55, cost: 25, build: 1.6 },
  heavy:   { hp: 64,  speed: 54, radius: 6,  range: 56, dmg: 10, rate: 0.6 },
  elite:   { hp: 150, speed: 58, radius: 8,  range: 64, dmg: 18, rate: 0.5, shield: 40, chain: 1 },
  // Faction roster (PER-339). armor: flat damage off every hit it takes (a hit does at least 1). pierce: its shots ignore armour.
  // taunt: hive guns treat it as this many px closer, so it draws their fire. standoff: share of its range it keeps from a target.
  // prefer: px taken off its target score for these hive kinds (it hunts them). heal: hit points per second to own ships within healRange.
  swarmling: { hp: 10,  speed: 78, radius: 3, range: 28,  dmg: 2,  rate: 0.4, cost: 8,  build: 0.8 },   // Carrier: built 3 at a time, 3 merge into a fighter
  dart:      { hp: 9,   speed: 110, radius: 3, range: 26, dmg: 2,  rate: 0.35, cost: 15, build: 1.0, prefer: { harvester: 40, mortar: 30 } }, // fast skirmisher: hunts harvesters and mortars
  anvil:     { hp: 90,  speed: 36, radius: 7, range: 40,  dmg: 3,  rate: 0.6, cost: 60, build: 3.0, armor: 2, taunt: 90 },  // tank: swarms barely scratch it
  longbow:   { hp: 18,  speed: 44, radius: 4, range: 110, dmg: 16, rate: 1.2, cost: 45, build: 2.4, pierce: true, standoff: 0.9 }, // artillery: outranges spines, pierces armour
  mender:    { hp: 22,  speed: 52, radius: 4, cost: 40, build: 2.2, heal: 6, healRange: 40 },              // repair ship: follows the fleet and mends it
  // Faction roster part 2 (PER-340). loot: x on what a kill takes with Plunder. crystal: extra crystal a build costs.
  // latch: Hook boards a target: `time` seconds pinned to it, then `cool` seconds before the next boarding.
  raider:    { hp: 18,  speed: 88, radius: 4, range: 30,  dmg: 5,  rate: 0.5, cost: 30, pierce: true, build: 1.8, loot: 1.5, prefer: { harvester: 60, convoy: 80 } }, // Corsair thief: hunts harvesters and convoys
  hook:      { hp: 24,  speed: 74, radius: 4, range: 26,  dmg: 2,  rate: 0.9, cost: 70, crystal: 1, build: 2.6, latch: { time: 6, cool: 4, reach: 230 } }, // boarder: switches off a spine, or takes a harvester or convoy
  // hive side
  core:      { hp: 950, speed: 0,  radius: 20, range: 0, spawnEvery: 5.5 },
  spine:     { hp: 180, speed: 0,  radius: 7,  range: 72, dmg: 5,  rate: 0.7, armor: 1 },  // armour 1 (PER-339): swarms lose to it, artillery pierces it (hp 200 -> 180 pays for it)
  mortar:    { hp: 90,  speed: 0,  radius: 7,  range: 150, dmg: 10, rate: 2.2 },   // artillery spine (PER-319): outranges every ship but the mothership
  drone:     { hp: 12,  speed: 72, radius: 3,  range: 30, dmg: 3,  rate: 0.5, cost: 12 },
  harvester: { hp: 34,  speed: 34, radius: 5,  cargo: 8, mineTime: 2.0 },
  convoy:    { hp: 110, speed: 13, radius: 6,  cargo: 60 },   // hive supply ship (PER-340): carries ore to the core, escorted by drones
};

// merge: two of `from` make one `to`; `crystal` is the extra cost
// `n`: how many of `from` (default 2). The last possible merge in the list is the one a merge order does.
export const MERGES = [
  { from: 'swarmling', to: 'fighter', crystal: 0, n: 3 },
  { from: 'fighter', to: 'heavy', crystal: 0 },
  { from: 'heavy',   to: 'elite', crystal: 1 },
];

// Every own ship that fights (the fleet), and what each counts for in fleet power (autopilot and bots attack at a power).
export const COMBAT_KINDS = ['fighter', 'heavy', 'elite', 'swarmling', 'dart', 'anvil', 'longbow', 'mender', 'raider', 'hook'];

export const TIER = { fighter: 1, heavy: 3, elite: 8, swarmling: 0.34, dart: 0.6, anvil: 2.5, longbow: 1.5, mender: 0.3, raider: 0.8, hook: 0.8 };

// Motherships (PER-339): chosen at the start of a run. Each has one rule, one weakness, a start kit and its own short build list.
//  hp: hull (instead of UNITS.mother.hp). laser: x on the mothership laser (0 = no gun). ships: what it can build besides miners; main: the ship
//  of the fighter button, the hangar and the autopilot (batch: built this many per order). kit: ships in the fleet at the start of the run.
//  dome: a shield around the mothership that soaks damage and refills `regen` per second after `delay` seconds without a hit.
//  turrets: extra guns of the laser, each at `turretDmg` of its damage. mods: duel modifiers (same keys as cards). auto: what the
//  autopilot builds, in turn. ai: AI chip level at the start. wishCost: x on the ore price of AI wishes. sulk: how much slower a refused AI thinks.
export const MOTHERSHIPS = {
  prospector: { name: 'Prospector', rule: 'Balanced: laser and repair field, no special rule.', weak: 'Best at nothing.', look: 'mother',
    ships: ['fighter', 'dart', 'longbow', 'mender'], main: 'fighter', auto: ['fighter', 'fighter', 'longbow', 'fighter', 'fighter', 'mender', 'fighter', 'dart'] },
  bulwark: { name: 'Bulwark', rule: 'A shield dome soaks 150 damage and refills between swarms. Two extra gun turrets.', weak: 'All ships 20 % slower. No Spear formation.', look: 'mother_bulwark',
    hp: 500, dome: { hp: 150, regen: 10, delay: 4 }, turrets: 2, turretDmg: 0.6, ships: ['fighter', 'anvil', 'longbow', 'mender'], main: 'fighter', kit: { anvil: 1 },
    mods: { shipSpeed: 0.8, noSpear: 1, motherRange: -10 }, auto: ['fighter', 'anvil', 'fighter', 'longbow', 'fighter', 'mender'] },
  carrier: { name: 'Carrier', rule: 'Builds three Swarmlings per order. Three Swarmlings merge into one fighter.', weak: 'No mothership gun. Swarms lose against armour.', look: 'mother_carrier',
    hp: 380, laser: 0, ships: ['swarmling', 'dart', 'mender'], main: 'swarmling', batch: 3, kit: { swarmling: 9 }, auto: ['swarmling', 'swarmling', 'dart', 'swarmling', 'mender'] },
  mind: { name: 'Mind', rule: 'Starts with the AI chip at level 2. Its autopilot thinks faster; AI wishes cost 30 % less.', weak: 'Your own move orders arrive 1 s late. A refused AI sulks harder.', look: 'mother_mind',
    hp: 400, ai: 2, wishCost: 0.7, sulk: 1.5, ships: ['fighter', 'dart', 'anvil', 'mender'], main: 'fighter', kit: { fighter: 2 }, mods: { autoEvery: 0.6, orderDelay: 1 }, auto: ['fighter', 'fighter', 'fighter', 'anvil', 'fighter', 'fighter', 'mender'] },
  // Part 2 (PER-340). rank: pilot rank that unlocks it (the first four are open from the start).
  //  repair: false = no repair field. alloy: the Smelter (SMELTER): Mk III merges cost alloy instead of crystal, parts are paid in alloy.
  corsair: { name: 'Corsair', rule: 'Plunder: ships that kill a hive harvester or a convoy take its cargo for themselves.', weak: 'Thinner hull, no repair field, poor miners (8 ore a load).', look: 'mother_corsair', rank: 3,
    hp: 380, ships: ['fighter', 'dart', 'raider', 'hook'], main: 'fighter', kit: { fighter: 2, raider: 1 }, mods: { plunder: 1, minerCargo: 0.75, noRepair: 1 },
    auto: ['fighter', 'fighter', 'raider', 'fighter', 'fighter', 'raider'] },
  foundry: { name: 'Foundry', rule: 'Miners carry 50 % more. The Smelter turns 3 ore into 1 alloy; alloy pays for Mk III ships and mothership parts.', weak: 'Slow start: 30 ore less, miners cost 40 ore, a thinner hull and a laser at 70 %.', look: 'mother_foundry', rank: 2,
    hp: 400, laser: 0.7, alloy: true, ships: ['fighter', 'anvil', 'longbow', 'mender'], main: 'fighter', mods: { minerCargo: 1.5, ore: -30, minerCost: 10 },
    auto: ['fighter', 'fighter', 'anvil', 'fighter', 'longbow', 'fighter', 'mender'] },
};

export const MOTHERSHIP_KEYS = ['prospector', 'bulwark', 'carrier', 'mind', 'foundry', 'corsair'];

// Plunder (Corsair, PER-340): a kill of a hive harvester gives `harvester` ore on top of its load, a hive drone `drone` ore, a convoy its whole cargo. A Raider takes x its `loot`.
export const PLUNDER = { harvester: 45, drone: 4, cargo: 1 };

// The Smelter (Foundry): `ore` ore make 1 alloy; one click makes `batch`. A Mk III merge that costs a crystal costs `mk3` alloy per crystal;
// a mothership part costs `part` x its ore price in alloy (3 ore per alloy: about 10 % cheaper than ore).
export const SMELTER = { ore: 3, batch: 2, mk3: 6, part: 0.3 };

// Convoys (PER-340): a hive supply ship crosses the field to the core (from `from`), its cargo is `UNITS.convoy.cargo`. Whoever kills it takes `bounty` ore
// (a Corsair takes the cargo), if it reaches the core the hive gets the cargo and builds drones from it. The boss sends a tribute convoy now and then.
export const CONVOY = { from: { x: 250, y: 346 }, bounty: 15, tribute: { first: 75, every: 90, ore: 45, escorts: 2 } };
