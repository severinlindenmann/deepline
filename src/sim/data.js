// All numbers of the game in one place, so balance work changes only this file.
// Units: pixels of the 640x360 world, seconds, hit points.

export const WORLD = { w: 640, h: 360 };

export const UNITS = {
  // player side
  mother:  { hp: 420, speed: 0,  radius: 22, range: 95, dmg: 5,  rate: 0.55, sight: 95 },
  miner:   { hp: 18,  speed: 46, radius: 4,  cargo: 10, mineTime: 1.6, cost: 30, build: 2.2 },
  fighter: { hp: 20,  speed: 64, radius: 4,  range: 46, dmg: 4,  rate: 0.55, cost: 25, build: 1.6 },
  heavy:   { hp: 64,  speed: 54, radius: 6,  range: 56, dmg: 10, rate: 0.6 },
  elite:   { hp: 150, speed: 58, radius: 8,  range: 64, dmg: 18, rate: 0.5, shield: 40, chain: 1 },
  // hive side
  core:      { hp: 950, speed: 0,  radius: 20, range: 0, spawnEvery: 5.5 },
  spine:     { hp: 200, speed: 0,  radius: 7,  range: 72, dmg: 5,  rate: 0.7 },
  drone:     { hp: 12,  speed: 72, radius: 3,  range: 30, dmg: 3,  rate: 0.5, cost: 12 },
  harvester: { hp: 34,  speed: 34, radius: 5,  cargo: 8, mineTime: 2.0 },
};

// merge: two of `from` make one `to`; `crystal` is the extra cost
export const MERGES = [
  { from: 'fighter', to: 'heavy', crystal: 0 },
  { from: 'heavy',   to: 'elite', crystal: 1 },
];

// How fighters fight (PER-290 feedback): engage range, recall, target choice.
// New ships while an attack order stands (PER-314): they gather beside the mothership and fly out together.
export const RALLY = { group: 3, maxWait: 9, minOrder: 110, offset: 48 };
export const COMBAT = {
  engage: 14,          // a fighter picks a fight only this far beyond its own weapon range (was 34: ships chased too much)
  rescueDelay: 3,      // no miner and too little ore to build one: after this many seconds a free miner is built (no soft-lock)
  recallSpeed: 1.3,    // recalled miners fly home this much faster
  aimTime: 0.35,       // a ship turns its nose to what it shoots for this long
  // target choice: lower is first. Drones in a swarm hurt now, the core can wait.
  priority: { drone: 0, harvester: 10, spine: 24, core: 70 },
};

// Repair field of the mothership, by level (0 = what every run starts with). Full rate while the miners are recalled (R);
// from level 2 it also works at a part of its rate otherwise. It repairs every own ship inside it, fighters too.
export const REPAIR = [
  { radius: 52, rate: 8,  idle: 0 },
  { radius: 66, rate: 13, idle: 0 },
  { radius: 80, rate: 18, idle: 0.4 },
  { radius: 80, rate: 18, idle: 0.4, drones: 2 },   // level 3: two repair drones fly to the most hurt ship and mend it
];
// Repair drones (PER-298, level 3 of the repair field): fly out to the most hurt own ship, mend it, fly home.
export const REPAIR_DRONE = { speed: 95, mend: 15, motherMend: 22, reach: 170, minHurt: 0.92 };

// Fleet formations (PER-298, from DarkOrbit's drone formations and Homeworld's stances): one choice, one shape, a trade-off.
// dmg: what the fighters deal. taken: what they take (below 1 = tougher). near: how close they go to a target (share of weapon range).
// give: x on what the fighters deal to this kind of target. from: x on what they take from this kind of attacker (PER-318: each formation has a moment).
export const FORMATIONS = {
  wall:  { name: 'Wall',  text: 'Line abreast. Takes 55 % less from spines. Best against spines.',   dmg: 0.95, taken: 1.0, near: 0.75, hold: 0.6, from: { spine: 0.45 }, best: 'spines' },
  spear: { name: 'Spear', text: 'Arrow head. Hits 15 % harder, 40 % more on the core. Best against the core.',     dmg: 1.15, taken: 1.2, near: 0.55, hold: 0.45, give: { core: 1.4, spine: 1.15 }, best: 'the core' },
  ring:  { name: 'Ring',  text: 'Circles the mothership. Takes 20 % less, and 20 % less from drones. Best against swarms.', dmg: 1, taken: 0.8, near: 0.75, hold: 0.6, leash: 100, orbit: 48, give: { drone: 1.2 }, from: { drone: 0.8 }, best: 'swarms' },
};
export const FORMATION_KEYS = ['wall', 'spear', 'ring'];

// Swarm telegraph (PER-318): this many seconds before a swarm the game shows where it comes from, how big it is and when it arrives.
export const TELEGRAPH = { lead: 10 };

// Elite hive drones (PER-298), told apart by colour: amber and violet. Same ship, more health and bite, and a bounty in ore.
export const ELITES = [
  null,
  { id: 'amber',  name: 'Amber drone',  hp: 2,   dmg: 1.4, shield: 0,  od: 3, bounty: 10 },
  { id: 'violet', name: 'Violet drone', hp: 3.5, dmg: 1.8, shield: 15, od: 6, bounty: 25 },
];

// Mothership parts, upgraded in the hangar with ore. Level 0 is the start. `cost[i]` buys level i+1.
export const SHIP_PARTS = {
  laser:  { name: 'Mining laser turret', text: ['Laser 5 dmg', 'Laser 7 dmg, longer reach', 'Laser 9 dmg, longer reach'], cost: [70, 140], mods: [{}, { motherDmg: 1.4, motherRange: 12 }, { motherDmg: 1.8, motherRange: 24 }] },
  hull:   { name: 'Hull plating',        text: ['420 hull', '+25 % hull', '+50 % hull'],                                    cost: [60, 120], mods: [{}, { motherHp: 1.25 }, { motherHp: 1.5 }] },
  ai:     { name: 'AI chip',            text: ['No AI chip', 'AI 1: mines and aims by itself', 'AI 2: defends, times Overdrive, hints merges, asks for wishes'], cost: [60, 100], mods: [{}, { ai: 1 }, { ai: 2 }] },
  field:  { name: 'Repair field',        text: ['Small field on recall', 'Bigger, faster field', 'Big field, always a little on', 'Two repair drones mend the worst-hit ship'], cost: [60, 130, 190], mods: [{}, { repair: 1 }, { repair: 2 }, { repair: 3 }] },
};
// Mid-round upgrades (PER-333): bought from the inventory during a duel, once each, with ore. Each later buy in the same duel costs `step` more.
// `mods` use the same keys as cards (read in duel.js); `heal` and `charge` are one-time effects on buying.
export const FIELD_UPGRADES = [
  { id: 'plating', name: 'Armour plating', cost: 80,  text: 'Mothership hull +25 % and repaired by a quarter.', mods: { motherHp: 1.25 }, heal: 0.25 },
  { id: 'guns',    name: 'Focus lenses',   cost: 110, text: 'All your ships hit 15 % harder.',                   mods: { dmg: 1.15 } },
  { id: 'cells',   name: 'Overdrive cells', cost: 70, text: 'Overdrive charges 40 % faster, and 25 charge now.', mods: { odRate: 1.4 }, charge: 25 },
  { id: 'yard',    name: 'Fast yard',      cost: 60,  text: 'New fighters build 30 % faster.',                   mods: { fastBuild: 0.7 } },
  { id: 'drones',  name: 'Repair drones',  cost: 100, text: 'Repair field one level better (to the top level).', repairUp: 1 },
];
export const FIELD_STEP = 25;
// Outpost network (PER-308): every won sector becomes your outpost. It sends ore into every later duel, ore per second.
// Drill: steady. Relay: weak alone, strong when linked (linked = the outposts of two neighbouring columns). Trait scales it.
export const OUTPOST = {
  drill: { name: 'Drill', text: 'Steady ore from this outpost.', flow: 0.3, link: 0 },
  relay: { name: 'Relay', text: 'Weak alone, +ore for every link to a neighbour outpost.', flow: 0.12, link: 0.18 },
  trait: { quiet: 0.8, rich: 1.5, nest: 1.2 },
  chainBonus: 0.1,     // every outpost beyond the second adds this to the whole network (x), the long chain pays
};
// Ore the fleet salvages after a won sector (goes to the hangar): base + per jump.
export const SALVAGE = { base: 60, perJump: 30 };

// Ship levels as the player reads them.
export const MARK = { fighter: 'Mk I', heavy: 'Mk II', elite: 'Mk III' };

export const OVERDRIVE = { max: 100, perKill: 7, perSecond: 1.2, time: 6, speed: 1.6, rate: 2 };

export const LEVELS = {
  1: {
    id: 1,
    name: 'Kessler Belt',
    subtitle: 'Sector 1 · first contact with the hive',
    seed: 7,
    mother: { x: 70, y: 180 },
    core: { x: 584, y: 180 },
    spines: [ { x: 548, y: 132 }, { x: 548, y: 228 } ],
    start: { ore: 50, crystal: 0, miners: 2, fighters: 0 },
    hive: { ore: 0, harvesters: 3, waveEvery: 24, firstWave: 40, waveGrow: 1.3, waveStart: 3 },
    // ore field: rocks are made from this with the level seed
    field: { rocks: 22, crystals: 3, x0: 150, x1: 500, y0: 72, y1: 292 },
    timeLimit: 600,
  },
};

// ---------- the run (one act: map, 3 duels, boss) ----------
// Cards change the next duels. `mods` keys are read in duel.js.
export const CARDS = [
  { id: 'twin',    rarity: 'common',    name: 'Twin hangar',      text: 'Fighters build 30 % faster.',                 mods: { fastBuild: 0.7 } },
  { id: 'hull',    rarity: 'common',    name: 'Reinforced hull',  text: 'Mothership has 40 % more hit points.',        mods: { motherHp: 1.4 } },
  { id: 'miner',   rarity: 'common',    name: 'Extra miners',     text: 'Start every duel with 2 more miners.',        mods: { miners: 2 } },
  { id: 'cache',   rarity: 'common',    name: 'Ore cache',        text: 'Start every duel with 60 more ore.',          mods: { ore: 60 } },
  { id: 'chain',   rarity: 'rare',      name: 'Chain lasers',     text: 'Every laser hit jumps to one more enemy.',    mods: { chain: 1 } },
  { id: 'charge',  rarity: 'rare',      name: 'Overcharge',       text: 'Overdrive fills 60 % faster.',                mods: { odRate: 1.6 } },
  { id: 'plate',   rarity: 'rare',      name: 'Heavy plating',    text: 'All your fighters hit 25 % harder.',          mods: { dmg: 1.25 } },
  { id: 'salvage', rarity: 'legendary', name: 'Salvage protocol', text: 'Destroyed hive drones may join your fleet.',  mods: { salvage: 0.14 } },
  // Unlocked by pilot rank (PER-298): side-grades, a different way to play, never plain extra power.
  { id: 'glass',   rarity: 'rare',      rank: 2, name: 'Glass cannons',  text: 'Fighters hit 40 % harder but have 25 % less health.', mods: { dmg: 1.4, fighterHp: 0.75 } },
  { id: 'iron',    rarity: 'common',    rank: 2, name: 'Iron wall',      text: 'Fighters have 50 % more health but build 15 % slower.', mods: { fighterHp: 1.5, fastBuild: 1.15 } },
  { id: 'quick',   rarity: 'rare',      rank: 3, name: 'Quick draw',     text: 'Overdrive fills twice as fast but lasts 40 % shorter.', mods: { odRate: 2, odTime: 0.6 } },
  { id: 'vein',    rarity: 'legendary', name: 'Crystal vein',     text: 'Start with 2 crystal, 2 more crystal rocks.', mods: { crystal: 2, crystalRocks: 2 } },
];

export const SECTOR_NAMES = ['Kessler Belt', 'Ash Reach', 'Lumen Drift', 'Cinder Gate', 'Veil Fields', 'Orrery', 'Hollow Run', 'Tide Nine'];
export const BOSS_NAME = 'Brood Heart';

// Sector traits: what a node on the map offers and what it costs.
export const TRAITS = {
  quiet: { label: 'Quiet', text: 'Few rocks, weak hive. Safe, thin.',          field: { rocks: 17, crystals: 2 }, hive: { waveStart: -1, waveEvery: 4 } },
  rich:  { label: 'Rich',  text: 'Many rocks and crystal. Swarms come early.', field: { rocks: 28, crystals: 5 }, hive: { firstWave: -8 } },
  nest:  { label: 'Nest',  text: 'Strong hive. Win it and take 4 cards.',      field: { rocks: 22, crystals: 3 }, hive: { waveStart: 2, waveGrow: 0.08 }, spines: 1, cards: 4 },
};

// One act: 3 duel columns of 2 sectors each, then the boss. Hive pressure rises one step per jump.
// Difficulty curve (PER-301, docs/balance.md): by jump (0 = first duel ... 3 = boss), the hive's core health, health of its other ships and damage.
export const CURVE = {
  coreHp:  [950, 7000, 14000, 38000],
  hiveHp:  [1, 2.0, 3.4, 4.0],
  hiveDmg: [1, 1.05, 1.15, 1.2],
  waveStart: [3, 3, 4, 4],        // size of the first swarm
  waveGrow:  [1.3, 1.25, 1.25, 1.25], // each swarm is this much bigger than the last
  waveEvery: [24, 28, 28, 26],    // seconds between swarms
  firstWave: [40, 44, 44, 40],    // seconds to the first swarm
  spawnEvery: [5.5, 5.1, 4.7, 4.3], // seconds between guard drones
  garrison: [0, 2, 5, 6],   // drones already at the core when the duel starts
  defCap:   [8, 9, 10, 12],  // most drones that guard the core at once
};
// Economy and counter-play (PER-332). Every knob is OFF at 0 or 99, so the old game stays the old game until a number is set.
//  minerStep: each miner above `minerFree` (owned + in the queue) costs this much more ore (scarcity: the economy is an investment).
//  upkeep: every ship above `supplyFree` cuts what the miners hand in by this share (floor `upkeepFloor`); a merge needs one ship less.
//  armor: by jump, flat damage taken off every hit on a hive drone (a hit does at least 1): small guns lose to armour, big guns pierce.
//  adaptShare/adaptMin/adaptViolet: when one ship type is at least adaptShare of the fleet (and the fleet at least adaptMin ships), each drone of
//  the next swarm turns violet (shielded, tough) with this chance: the hive counters a spammed type. adaptViolet is 0 (off) in the normal game; the Heat ladder turns it on.
export const ECON = { minerStep: 5, minerFree: 4, supplyFree: 99, upkeep: 0, upkeepFloor: 0.4, armor: [0, 0, 0, 0], adaptShare: 0.5, adaptMin: 8, adaptViolet: 0 };
// Heat (PER-332): the "play again, harder" ladder. Rules add up: Heat 3 has the rules of Heat 1 and 2 as well.
// A win at the highest heat you have opens the next one (pilot.heatMax). Heat never changes your ship, only the hive.
//  hiveHp/hiveDmg: x for hive ships; waveStart/waveGrow: bigger swarms; adapt: chance a drone of a swarm turns violet when you spam one type;
//  ore: added to your start ore in every duel; armor: flat damage off every hit on a drone; elite: x for amber/violet shares.
export const HEAT = [
  { name: 'Heat 0', text: 'The normal hive.' },
  { name: 'Heat 1', text: 'Swarms start one drone bigger.', waveStart: 1 },
  { name: 'Heat 2', text: 'Hive ships have 5 % more health.', hiveHp: 1.05 },
  { name: 'Heat 3', text: 'The hive counters a fleet of one ship type with violet drones.', adapt: 0.35 },
  { name: 'Heat 4', text: 'You start every duel with 20 ore less.', ore: -20 },
  { name: 'Heat 5', text: 'Elite drones are 50 % more common and hive ships have 5 % more health.', hiveHp: 1.05, elite: 1.5 },
];
// One handicap you choose for a harder run (from Heat 1): it makes the run harder and pays 50 % more pilot xp.
export const MUTATORS = {
  glass: { name: 'Glass fleet', text: 'Your fighters have 30 % less health.', mods: { fighterHp: 0.7 } },
  thin:  { name: 'Thin hull',   text: 'The mothership has 30 % less hull.',   mods: { motherHp: 0.7 } },
  slow:  { name: 'Slow forge',  text: 'Fighters build 30 % slower.',          mods: { fastBuild: 1.3 } },
  lean:  { name: 'Lean salvage', text: 'No salvage ore after a sector.',      mods: {}, noSalvage: true },
};
export const ACT = { duels: 3, perColumn: 2, pressureStep: { waveStart: 1, waveGrow: 0.04, spawnEvery: -0.4, harvesters: 0 } };

// Build the level of one sector. `jump` is 1-based (1 = first duel, duels+1 = boss).
export function sectorLevel(node, jump, heat = 0) {
  heat = heat === true ? 1 : heat | 0;
  const hard = heat > 0, H = (key, fn, base) => HEAT.slice(1, heat + 1).reduce((a, h) => (h[key] ? fn(a, h[key]) : a), base);
  const base = LEVELS[1], t = TRAITS[node.trait] || { field: {}, hive: {} };
  const k = jump - 1, st = ACT.pressureStep;
  const hive = { ...base.hive };
  const kk = Math.min(k, 3);
  hive.waveStart = Math.max(2, CURVE.waveStart[kk] + (t.hive.waveStart || 0) + H('waveStart', (a, v) => a + v, 0));
  hive.waveGrow = +(CURVE.waveGrow[kk] + (t.hive.waveGrow || 0) + H('waveGrow', (a, v) => a + v, 0)).toFixed(3);
  hive.waveEvery = Math.max(14, CURVE.waveEvery[kk] + (t.hive.waveEvery || 0));
  hive.firstWave = Math.max(22, CURVE.firstWave[kk] + (t.hive.firstWave || 0));
  hive.spawnEvery = CURVE.spawnEvery[kk];
  hive.harvesters = Math.min(4, base.hive.harvesters + (k >= 2 ? 1 : 0));
  // elite drones by colour: amber from jump 2, violet from jump 3, the boss brings plenty
  const elite = { amber: k >= 1 ? 0.08 + 0.06 * (k - 1) : 0, violet: k >= 2 ? 0.04 + 0.04 * (k - 2) : 0 };
  const eliteX = H('elite', (a, v) => a * v, 1); elite.amber *= eliteX; elite.violet *= eliteX;
  if (node.boss) { elite.amber = 0.16; elite.violet = 0.08; }
  hive.elite = elite;
  hive.garrison = CURVE.garrison[Math.min(k, 3)]; hive.defCap = CURVE.defCap[Math.min(k, 3)];
  const spines = [...base.spines];
  const extra = [{ x: 556, y: 180 }, { x: 520, y: 96 }, { x: 520, y: 264 }, { x: 500, y: 180 }];
  const nExtra = (t.spines || 0) + (k >= 1 ? 1 : 0) + (k >= 2 ? 1 : 0) + (node.boss ? 1 : 0);
  for (let i = 0; i < nExtra && i < extra.length; i++) spines.push(extra[i]);
  return {
    ...base, id: node.id, name: node.name, subtitle: node.boss ? 'Act boss · the hive heart' : `Sector ${jump} · ${(TRAITS[node.trait] || {}).label || ''}`,
    seed: node.seed, hive, spines, boss: !!node.boss,
    coreHp: CURVE.coreHp[Math.min(k, 3)],
    coreShield: k >= 1 ? 0.5 : 1, armor: (ECON.armor[kk] || 0) + H('armor', (a, v) => a + v, 0),
    hiveHp: +(CURVE.hiveHp[Math.min(k, 3)] * H('hiveHp', (a, v) => a * v, 1)).toFixed(2), hiveDmg: +(CURVE.hiveDmg[Math.min(k, 3)] * H('hiveDmg', (a, v) => a * v, 1)).toFixed(2), hard, heat,
    adaptViolet: ECON.adaptViolet + H('adapt', (a, v) => a + v, 0), startOre: H('ore', (a, v) => a + v, 0),
    field: { ...base.field, ...t.field }, trait: node.trait,
  };
}

// Autopilot (PER-297): the repeating verbs done by the game, slower and plainer than a person.
export const AUTO = { every: 1.0, manualHold: 6, minersWanted: 4, attackPower: 16, bossPower: 22, fee: 0.07, keepAttack: 8, homeDrones: 3, dangerRange: 80 };

// AI chip (PER-294, scenes 5 and 6 of the concept). Level 1: mining and targeting. Level 2: defence, Overdrive timing, merge hints, wishes.
export const AI = {
  mineTime: 0.8,        // level 1: miners work 20 % faster (also: they pick rich rocks, and each miner flees a swarm on its own)
  fleeRange: 70,        // level 1: a miner turns home when a swarm drone is this close
  focus: 22,            // level 1: fighters prefer wounded targets: score bonus up to this for an almost dead enemy
  every: 1.0,           // level 2: seconds between its decisions
  homeDrones: 3,        // level 2: this many drones near the mothership and the AI pulls the fleet home in a Ring
  odCrowd: 5,           // level 2: Overdrive goes off when this many enemies are near the fleet
  hintEvery: 12,        // level 2: seconds between two merge hints
  sulk: 1.25,           // a refused AI thinks 25 % slower ...
  sulkSectors: 2,       // ... for this many sectors
  greed: 0.25,          // every granted wish makes the next ones this much dearer
  wishesPerHangar: 3,
};
// AI wishes: after a won sector the AI asks for ore or crystal. yes = pay, get `yes`; deal = pay `dealCost`, get the smaller `deal`; no = it sulks.
// `yes` and `deal` are duel modifiers (same keys as cards, see mergeMods in run.js).
export const AI_WISHES = [
  { id: 'merge',   name: 'Merge in battle',     say: 'I found a faster way to merge drones. Give me 2 crystal for my core and I will merge fighters during battle by myself.', cost: { crystal: 2 }, dealCost: { crystal: 1 }, yes: { aiMerge: 1 },   deal: { aiMerge: 0.5 },  yesText: 'Merges fighters by itself in every duel.', dealText: 'Merges, but only every second time.' },
  { id: 'mining',  name: 'Tuned mining lasers', say: 'My miners waste a third of every swing. Give me 30 ore and I will tune them.',                                              cost: { ore: 30 },     dealCost: { ore: 15 },     yes: { aiMine: 0.85 },  deal: { aiMine: 0.93 },  yesText: 'Miners work 15 % faster.', dealText: 'Miners work 7 % faster.' },
  { id: 'rhythm',  name: 'Hive rhythm',         say: 'I can read when the hive swarms. One crystal and your Overdrive charges quicker.',                                         cost: { crystal: 1 },  dealCost: { ore: 20 },     yes: { odRate: 1.3 },   deal: { odRate: 1.12 },  yesText: 'Overdrive fills 30 % faster.', dealText: 'Overdrive fills 12 % faster (pay 20 ore).' },
  { id: 'shield',  name: 'Shield reroute',      say: 'Let me reroute the engines into the hull plating. 25 ore.',                                                               cost: { ore: 25 },     dealCost: { ore: 12 },     yes: { motherHp: 1.2 }, deal: { motherHp: 1.1 }, yesText: 'Mothership has 20 % more hit points.', dealText: 'Mothership has 10 % more hit points.' },
  { id: 'aim',     name: 'Aim overlay',         say: 'I could paint the weak spots of every drone for your fighters. It costs 2 crystal.',                                       cost: { crystal: 2 },  dealCost: { crystal: 1 },  yes: { dmg: 1.15 },     deal: { dmg: 1.07 },     yesText: 'Fighters hit 15 % harder.', dealText: 'Fighters hit 7 % harder.' },
  { id: 'queue',   name: 'Spare hangar bay',    say: 'There is a spare bay behind the hangar. Give me 35 ore and I will open it.',                                              cost: { ore: 35 },     dealCost: { ore: 18 },     yes: { fastBuild: 0.8 }, deal: { fastBuild: 0.9 }, yesText: 'Fighters build 20 % faster.', dealText: 'Fighters build 10 % faster.' },
  { id: 'scan',    name: 'Deep scan',           say: 'I can scan the next sectors for crystal. 20 ore and you start with 1 crystal and one more crystal rock.',                 cost: { ore: 20 },     dealCost: { ore: 10 },     yes: { crystal: 1, crystalRocks: 1 }, deal: { crystalRocks: 1 }, yesText: 'Start with 1 crystal, 1 more crystal rock.', dealText: '1 more crystal rock.' },
  { id: 'reclaim', name: 'Wreck reclaim',       say: 'Dead drones are good parts. Pay 40 ore and I will rebuild some of them as ours.',                                          cost: { ore: 40 },     dealCost: { ore: 20 },     yes: { salvage: 0.08 }, deal: { salvage: 0.04 }, yesText: 'Some destroyed drones join your fleet.', dealText: 'A few destroyed drones join your fleet.' },
];

// Live 1v1 duel (PER-309): two motherships face each other on a mirrored field, no hive. Both browsers run versus.js.
// turnTicks: ticks per lockstep turn; delay: turns between a click and when it happens (hides the network);
// hashEvery: turns between fingerprint checks; sudden: from then on both motherships lose `decay` hull per second.
export const VERSUS = {
  mother: { x: 70, y: 180 },
  start: { ore: 60, crystal: 0, miners: 2 },
  field: { rocks: 11, crystals: 2, x0: 128, x1: 300, y0: 72, y1: 292 },
  sudden: 180, decay: 4,
  turnTicks: 6, delay: 3, hashEvery: 10,
  auto: { every: 1, miners: 4, attackPower: 10, keepAttack: 5, homeRange: 120 },
};
