// Ships: world size, every unit, merges, tiers, motherships and their faction rules. Part of the game's numbers (src/sim/data.js re-exports every file here).

import { BRANCH_UNITS, BRANCH_TIER } from './branches.js';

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
  // Faction roster part 3 (PER-341). salvage: a Salvager flies to wrecks, takes `take` scrap from one in `time` s, carries up to `cargo` home.
  // mines: a Minelayer drops a mine every `every` s behind the fleet (MINES has the blast). life: a Flare burns out after this many s.
  // lure: hive ships that fly come for it from this much further away than they would for any other ship (the decoy).
  salvager:  { hp: 20,  speed: 56, radius: 4, cost: 35, build: 2.0, salvage: { time: 0.9, cargo: 4 } },  // Scrapper: turns wrecks into scrap
  minelayer: { hp: 16,  speed: 50, radius: 4, cost: 40, build: 2.2, mines: { every: 5 } },                // drops mines; swarms fly into them
  flare:     { hp: 6,   speed: 96, radius: 3, cost: 15, build: 0.6, life: 10, taunt: 160, lure: 70 },     // decoy: draws the swarm's fire for 10 s
  // Faction roster part 4 (PER-342). cargo + haul: a Hauler shuttles ore from the outpost cache (HAUL) to the mothership. hired: a mercenary of a hired squad, there for one duel only.
  hauler:    { hp: 40,  speed: 40, radius: 6, cost: 50, build: 2.6, cargo: 30, haul: { load: 0.8 } },              // Guild: carries the outposts' ore home
  merc:      { hp: 22,  speed: 64, radius: 4, range: 46, dmg: 4, rate: 0.55, hired: true },                        // hired escort: three per squad, gone after the duel
  // hive side
  core:      { hp: 950, speed: 0,  radius: 20, range: 0, spawnEvery: 5.5 },
  spine:     { hp: 180, speed: 0,  radius: 7,  range: 72, dmg: 5,  rate: 0.7, armor: 1 },  // armour 1 (PER-339): swarms lose to it, artillery pierces it (hp 200 -> 180 pays for it)
  mortar:    { hp: 90,  speed: 0,  radius: 7,  range: 150, dmg: 10, rate: 2.2 },   // artillery spine (PER-319): outranges every ship but the mothership
  drone:     { hp: 12,  speed: 72, radius: 3,  range: 30, dmg: 3,  rate: 0.5, cost: 12 },
  harvester: { hp: 34,  speed: 34, radius: 5,  cargo: 8, mineTime: 2.0 },
  convoy:    { hp: 110, speed: 13, radius: 6,  cargo: 60 },   // hive supply ship (PER-340): carries ore to the core, escorted by drones
  ...BRANCH_UNITS,   // Mk II branches, their Mk III and the evolutions (PER-322, branches.js)
};

// merge: two of `from` make one `to`; `crystal` is the extra cost
// `n`: how many of `from` (default 2). The last possible merge in the list is the one a merge order does.
// branch (PER-322): two Mk I merge into the Mk II branch you chose; a Mk II of a branch merges into its own Mk III.
// The old Mk II (heavy) and Mk III (elite) stay for old saves, ghosts and the live 1v1.
export const MERGES = [
  { from: 'swarmling', to: 'fighter', crystal: 0, n: 3 },
  { from: 'fighter', to: 'lancer',  crystal: 0, branch: 'lancer' },
  { from: 'fighter', to: 'bulwark', crystal: 0, branch: 'bulwark' },
  { from: 'fighter', to: 'swarmer', crystal: 0, branch: 'swarmer' },
  { from: 'heavy',   to: 'elite', crystal: 1 },
  { from: 'lancer',  to: 'lancer3',  crystal: 1 },
  { from: 'bulwark', to: 'bulwark3', crystal: 1 },
  { from: 'swarmer', to: 'swarmer3', crystal: 1 },
];

// Every own ship that fights (the fleet), and what each counts for in fleet power (autopilot and bots attack at a power).
export const COMBAT_KINDS = ['fighter', 'heavy', 'elite', 'swarmling', 'dart', 'anvil', 'longbow', 'mender', 'raider', 'hook', 'salvager', 'minelayer', 'hauler', 'merc', ...Object.keys(BRANCH_UNITS)];
// Ships built for one duel only: never carried to the next sector, never part of the fleet (PER-341: the Flare).
export const SHORT_KINDS = ['flare'];

export const TIER = { fighter: 1, heavy: 3, elite: 8, swarmling: 0.34, dart: 0.6, anvil: 2.5, longbow: 1.5, mender: 0.3, raider: 0.8, hook: 0.8, salvager: 0, minelayer: 0.4, hauler: 0.1, merc: 1, ...BRANCH_TIER };

// Motherships (PER-339): chosen at the start of a run. Each has one rule, one weakness, a start kit and its own short build list.
//  hp: hull (instead of UNITS.mother.hp). laser: x on the mothership laser (0 = no gun). ships: what it can build besides miners; main: the ship
//  of the fighter button, the hangar and the autopilot (batch: built this many per order). kit: ships in the fleet at the start of the run.
//  dome: a shield around the mothership that soaks damage and refills `regen` per second after `delay` seconds without a hit.
//  turrets: extra guns of the laser, each at `turretDmg` of its damage. mods: duel modifiers (same keys as cards). auto: what the
//  autopilot builds, in turn. ai: AI chip level at the start. wishCost: x on the ore price of AI wishes. sulk: how much slower a refused AI thinks.
export const MOTHERSHIPS = {
  prospector: { name: 'Prospector', rule: 'Balanced: laser and repair field, no special rule.', weak: 'Best at nothing.', look: 'mother',
    ships: ['fighter', 'dart', 'longbow', 'mender', 'flare'], main: 'fighter', auto: ['fighter', 'fighter', 'longbow', 'fighter', 'fighter', 'mender', 'fighter', 'dart'] },
  bulwark: { name: 'Bulwark', rule: 'A shield dome soaks 150 damage and refills between swarms. Two extra gun turrets.', weak: 'All ships 20 % slower. No Spear formation.', look: 'mother_bulwark',
    hp: 500, dome: { hp: 150, regen: 10, delay: 4 }, turrets: 2, turretDmg: 0.6, ships: ['fighter', 'anvil', 'longbow', 'mender', 'minelayer'], main: 'fighter', kit: { anvil: 1 },
    mods: { shipSpeed: 0.8, noSpear: 1, motherRange: -10 }, auto: ['fighter', 'anvil', 'fighter', 'longbow', 'fighter', 'mender'] },
  carrier: { name: 'Carrier', rule: 'Builds three Swarmlings per order. Three Swarmlings merge into one fighter.', weak: 'No mothership gun. Swarms lose against armour.', look: 'mother_carrier',
    hp: 380, laser: 0, ships: ['swarmling', 'dart', 'mender', 'flare'], main: 'swarmling', batch: 3, kit: { swarmling: 9 }, auto: ['swarmling', 'swarmling', 'dart', 'swarmling', 'mender'] },
  mind: { name: 'Mind', rule: 'Starts with the AI chip at level 2. Its autopilot thinks faster; AI wishes cost 30 % less.', weak: 'Your own move orders arrive 1 s late. A refused AI sulks harder.', look: 'mother_mind',
    hp: 400, ai: 2, wishCost: 0.7, sulk: 1.5, ships: ['fighter', 'dart', 'anvil', 'mender'], main: 'fighter', kit: { fighter: 2 }, mods: { autoEvery: 0.6, orderDelay: 1 }, auto: ['fighter', 'fighter', 'fighter', 'anvil', 'fighter', 'fighter', 'mender'] },
  // Part 2 (PER-340). rank: pilot rank that unlocks it (the first four are open from the start).
  //  repair: false = no repair field. alloy: the Smelter (SMELTER): Mk III merges cost alloy instead of crystal, parts are paid in alloy.
  corsair: { name: 'Corsair', rule: 'Plunder: ships that kill a hive harvester or a convoy take its cargo for themselves.', weak: 'Thinner hull, no repair field, poor miners (8 ore a load).', look: 'mother_corsair', rank: 3,
    hp: 380, ships: ['fighter', 'dart', 'raider', 'hook', 'flare'], main: 'fighter', kit: { fighter: 2, raider: 1 }, mods: { plunder: 1, minerCargo: 0.75, noRepair: 1 },
    auto: ['fighter', 'fighter', 'raider', 'fighter', 'fighter', 'raider'] },
  foundry: { name: 'Foundry', rule: 'Miners carry 50 % more. The Smelter turns 3 ore into 1 alloy; alloy pays for Mk III ships and mothership parts.', weak: 'Slow start: 30 ore less, miners cost 40 ore, a thinner hull and a laser at 70 %.', look: 'mother_foundry', rank: 2,
    hp: 400, laser: 0.7, alloy: true, ships: ['fighter', 'anvil', 'longbow', 'mender'], main: 'fighter', mods: { minerCargo: 1.5, ore: -30, minerCost: 10 },
    auto: ['fighter', 'fighter', 'anvil', 'fighter', 'longbow', 'fighter', 'mender'] },
  // Part 3 (PER-341). wrecks: ships that die leave wrecks (WRECKS). crane: the mothership lifts wrecks within this many px by itself.
  //  scrap: scrap at the start of the run. alloy + mk3: Mk III merges cost `mk3` alloy instead of a crystal; the Scrap press (CRAFT.press) makes alloy from scrap.
  scrapper: { name: 'Scrapper', rule: 'Salvage: every ship that dies leaves a wreck. The crane and Salvagers turn wrecks into scrap; scrap crafts alloy, armour, overclock and rebuilds.', weak: 'It lives on fights: no wrecks, no scrap. Miners carry less.', look: 'mother_scrapper', rank: 5,
    hp: 400, alloy: true, mk3: 3, crane: 70, scrap: 3, ships: ['fighter', 'salvager', 'anvil', 'longbow', 'minelayer'], main: 'fighter', kit: { salvager: 1 }, mods: { wrecks: 1, minerCargo: 0.9 },
    auto: ['fighter', 'fighter', 'salvager', 'fighter', 'longbow', 'fighter', 'minelayer', 'fighter', 'anvil'] },
  // Part 4 (PER-342). market: credits and the price of each sector. laser: x on the mothership gun. outpost: x on what outposts send. haul: outposts fill a cache that Haulers carry home.
  //  credits: credits at the start. posts: outposts the run starts with (the Guild's own trading posts). ore: more start ore (mods.ore).
  guild: { name: 'Guild', rule: 'Market: every sector has a price. Sell ore for credits where it is high, buy ships and hired escort squads with credits. Outposts pay 50 % more, carried home by Haulers.', weak: 'A weak gun (25 %) and a thin hull: it fights with hired ships, or it dies. Outposts need a living Hauler.', look: 'mother_guild', rank: 6,
    hp: 320, laser: 0.25, market: true, haul: true, credits: 30, posts: 0, ships: ['hauler', 'fighter', 'mender', 'flare'], main: 'fighter', kit: { hauler: 1, fighter: 1 }, mods: { outpost: 1.25, haul: 1, ore: 0 },
    auto: ['fighter', 'fighter', 'fighter', 'mender', 'fighter', 'fighter', 'fighter', 'fighter'] },
};

export const MOTHERSHIP_KEYS = ['prospector', 'bulwark', 'carrier', 'mind', 'foundry', 'corsair', 'scrapper', 'guild'];

// Plunder (Corsair, PER-340): a kill of a hive harvester gives `harvester` ore on top of its load, a hive drone `drone` ore, a convoy its whole cargo. A Raider takes x its `loot`.
export const PLUNDER = { harvester: 45, drone: 4, cargo: 1 };

// The Smelter (Foundry): `ore` ore make 1 alloy; one click makes `batch`. A Mk III merge that costs a crystal costs `mk3` alloy per crystal;
// a mothership part costs `part` x its ore price in alloy (3 ore per alloy: about 10 % cheaper than ore).
export const SMELTER = { ore: 3, batch: 2, mk3: 6, part: 0.3 };

// Convoys (PER-340): a hive supply ship crosses the field to the core (from `from`), its cargo is `UNITS.convoy.cargo`. Whoever kills it takes `bounty` ore
// (a Corsair takes the cargo), if it reaches the core the hive gets the cargo and builds drones from it. The boss sends a tribute convoy now and then.
export const CONVOY = { from: { x: 250, y: 346 }, bounty: 15, tribute: { first: 75, every: 90, ore: 45, escorts: 2 } };

// Wrecks (PER-341): with the Scrapper (mods.wrecks) every ship that dies, own or hive, leaves a wreck for `life` seconds. `scrap` is what it holds by kind (`base` for
// the rest). The mothership's crane lifts a wreck within MOTHERSHIPS.scrapper.crane every `crane` s; a Salvager takes UNITS.salvager.salvage.cargo at a time.
// The Wreckfield sector starts with `field.n` old wrecks of `field.scrap` scrap each that never rust away.
export const WRECKS = { life: 20, base: 1, scrap: { heavy: 2, elite: 3, anvil: 2, spine: 3, mortar: 3, harvester: 2, convoy: 4, longbow: 1, hook: 2 }, crane: 1.2, max: 30,
  field: { n: 9, scrap: 3, x0: 200, x1: 430 } };
// Mines (PER-341): armed after `arm` s, a hive ship within `trigger` px sets one off: `dmg` to every hive ship within `blast` px. A Minelayer keeps at most `max` mines out; they fade after `life` s.
export const MINES = { arm: 0.8, trigger: 12, blast: 26, dmg: 20, max: 5, life: 45 };
// Crafting (PER-341, section 6 of PER-338): recipes paid in scrap, ore and alloy. where: 'duel' (in a sector), 'hangar' or both.
//  press: scrap and ore into alloy. rebuild: a wreck near the mothership becomes a ship of the main kind at once. plating and overclock: once per run, for every fighting ship.
export const CRAFT = {
  press:     { name: 'Scrap press', text: '1 scrap and 1 ore make 1 alloy.', scrap: 1, ore: 1, alloy: 1, where: 'both' },
  rebuild:   { name: 'Wreck rebuild', text: '3 scrap: the nearest wreck becomes a fighter at once.', scrap: 3, where: 'duel', reach: 140 },
  plating:   { name: 'Armour plating', text: '4 alloy: every fighter (Mk I to III) gets armour 1 for the run.', alloy: 4, where: 'hangar', mods: { plating: 1 } },
  overclock: { name: 'Overclock', text: '3 scrap and 2 alloy: your ships fire 15 % faster, but take 10 % more damage, for the run.', scrap: 3, alloy: 2, where: 'hangar', mods: { rate: 0.87, taken: 1.1 } },
};
export const CRAFT_KEYS = ['press', 'rebuild', 'plating', 'overclock'];

// The market (Guild, PER-342). Every sector has a price: credits per ore, from the run seed, between `swing`, in steps of `step`; it is shown on the map.
// In the hangar of a sector you sell `sell` ore at its price (rate: credits per ore at price 1). Credits buy a ship for `ship` x its ore cost, or a squad of `squad.n`
// mercenaries (UNITS.merc) for one duel at `squad.cost`. A Market sector sells at `trait` for every mothership (others sell at 1 elsewhere; only the Guild trades everywhere).
// Market sectors are laid over Quiet sectors with their own generator, `perColumn` chance per fight column (as the Wreckfield).
export const MARKET = { swing: [0.5, 2.0], step: 0.1, sell: 20, rate: 1, ship: 0.8, squad: { cost: 80, n: 3 }, trait: 1.5, perColumn: 0.5, from: 'quiet', max: 4 };
// The outpost cache (Guild): outposts fill it (`cap` ore at most, `start` share full at the start of a duel) at `dx`,`dy` from the mothership. A Hauler fetches a load when `depart` ore lie in it.
export const HAUL = { dx: 110, dy: 80, cap: 90, start: 0, depart: 15 };
