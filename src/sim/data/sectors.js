// Difficulty: levels, the curve per sector, economy, Heat, handicaps, and sectorLevel() that builds one sector. Part of the game's numbers (src/sim/data.js re-exports every file here).
import { CONVOY, WRECKS } from './units.js';
import { HIVE_MIX, MORTAR_SPOTS } from './combat.js';
import { TRAITS } from './cards.js';
import { ELITE, ACT } from './map.js';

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

// One act: 3 duel columns of 2 sectors each, then the boss. Hive pressure rises one step per jump.
// Difficulty curve (PER-301, docs/balance.md): by jump (0 = first duel ... 3 = boss), the hive's core health, health of its other ships and damage.
export const CURVE = {
  coreHp:  [950, 7000, 14000, 38000, 60000],
  hiveHp:  [1, 2.0, 3.0, 3.5, 4.6],   // PER-319: eased from 3.4/4.0/5.2 to pay for the new hive moves
  hiveDmg: [1, 1.05, 1.15, 1.2, 1.35],
  waveStart: [3, 3, 4, 4, 5],        // size of the first swarm
  waveGrow:  [1.3, 1.25, 1.25, 1.25, 1.28], // each swarm is this much bigger than the last
  waveEvery: [24, 28, 28, 26, 24],    // seconds between swarms
  firstWave: [40, 44, 44, 40, 36],    // seconds to the first swarm
  spawnEvery: [5.5, 5.1, 4.7, 4.3, 3.9], // seconds between guard drones
  garrison: [0, 2, 5, 6, 8],   // drones already at the core when the duel starts
  defCap:   [8, 9, 10, 12, 14],  // most drones that guard the core at once
};

// No swarm is bigger than this many drones (PER-320: fights on the full map last longer; a stalemate must not grow the hive without end).
export const WAVE_MAX = 70;

// Economy and counter-play (PER-332). Every knob is OFF at 0 or 99, so the old game stays the old game until a number is set.
//  minerStep: each miner above `minerFree` (owned + in the queue) costs this much more ore (scarcity: the economy is an investment).
//  upkeep: every ship above `supplyFree` cuts what the miners hand in by this share (floor `upkeepFloor`); a merge needs one ship less.
//  armor: by jump, flat damage taken off every hit on a hive drone (a hit does at least 1): small guns lose to armour, big guns pierce.
//  adaptShare/adaptMin/adaptViolet: when one ship type is at least adaptShare of the fleet (and the fleet at least adaptMin ships), each drone of
//  the next swarm turns violet (shielded, tough) with this chance: the hive counters a spammed type. adaptViolet is 0 (off) in the normal game; the Heat ladder turns it on.
export const ECON = { minerStep: 5, minerFree: 4, supplyFree: 99, upkeep: 0, upkeepFloor: 0.4, armor: [0, 0, 0, 0, 0], adaptShare: 0.5, adaptMin: 8, adaptViolet: 0 };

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
  // PER-325: Heat 6 to 10, one more rule each (the ladder is kept: Heat 1 to 5 are unchanged)
  { name: 'Heat 6', text: 'Swarms grow a little faster from wave to wave.', waveGrow: 0.02 },
  { name: 'Heat 7', text: 'Hive ships have another 5 % more health.', hiveHp: 1.05 },
  { name: 'Heat 8', text: 'Hive ships hit 5 % harder.', hiveDmg: 1.05 },
  // PER-359: Heat 9 was 20 more ore less (10 ore left: nothing to build, a cliff from 10 % to 0 %). Armour 1 was tried: a flat cut sits on a hit-count edge
  // (Heat 10's 5 % more health then needed one more hit per drone, first sector won 10 %). Now a bigger swarm, and Heat 10 really adds something.
  { name: 'Heat 9', text: 'Swarms start one more drone bigger.', waveStart: 1 },
  { name: 'Heat 10', text: 'Elite drones are 25 % more common and hive ships have 5 % more health.', elite: 1.25, hiveHp: 1.05 },
];

// Cadet help (PER-366): a new pilot (no won run yet, Heat 0, not the daily run) gets a gentler start, so the first games are winnable
// for a real beginner. Full at the first sector, half at the second column, gone from tier 2 on; the boss is never softer.
// Persona playtests (beginner, phone) lost sector 1 three of three and two of two without it; the phone tapper won 8 % of runs.
export const CADET = { name: 'Cadet help', text: 'Until your first win the first sectors are gentler: smaller swarms, more time and 20 ore more.',
  waveGrow: -0.12, waveStart: -1, firstWave: 20, waveEvery: 6, ore: 20, coreHp: 0.8, hiveDmg: 0.85, fade: 2 };

// Easy (PER-411 D): a gentler hive below Heat 0, offered on the title after a lost run. Heat 0 only; no pilot xp bonus (same xp as Heat 0).
export const EASY = { name: 'Easy', text: 'The hive is 10 % weaker and you start every duel with 20 ore more. Pilot xp stays x1.', hive: 0.9, ore: 20 };

// One handicap you choose for a harder run (from Heat 1): it makes the run harder and pays 50 % more pilot xp.
export const MUTATORS = {
  glass: { name: 'Glass fleet', text: 'Your fighters have 30 % less health.', mods: { fighterHp: 0.7 } },
  thin:  { name: 'Thin hull',   text: 'The mothership has 30 % less hull.',   mods: { motherHp: 0.7 } },
  slow:  { name: 'Slow forge',  text: 'Fighters build 30 % slower.',          mods: { fastBuild: 1.3 } },
  lean:  { name: 'Lean salvage', text: 'No salvage ore after a sector.',      mods: {}, noSalvage: true },
};

// A CURVE row at a difficulty tier k (0 to 3, fractions between two entries are mixed): the first sector is 0, the boss is 3.
export function curveAt(arr, k) {
  const i = Math.max(0, Math.min(arr.length - 2, Math.floor(k))), f = Math.max(0, Math.min(1, k - i));
  return f === 0 ? arr[i] : f === 1 ? arr[i + 1] : arr[i] + (arr[i + 1] - arr[i]) * f;
}

// Build the level of one sector. `jump` is 1-based (1 = first duel, duels+1 = boss). A node on a bigger map carries its own tier node.k.
export function sectorLevel(node, jump, heat = 0, cadet = false, easy = false) {
  heat = heat === true ? 1 : heat | 0;
  const hard = heat > 0, H = (key, fn, base) => HEAT.slice(1, heat + 1).reduce((a, h) => (h[key] ? fn(a, h[key]) : a), base);
  const base = LEVELS[1], t = TRAITS[node.trait] || { field: {}, hive: {} };
  const isElite = node.type === 'elite', k = (node.k ?? jump - 1) + (isElite ? ELITE.k : 0), st = ACT.pressureStep, C = (key) => curveAt(CURVE[key], k);
  const hive = { ...base.hive };
  const cf = cadet && !node.boss ? Math.max(0, 1 - k / CADET.fade) : 0, CA = (key, base0) => (cf ? base0 + CADET[key] * cf : base0);
    hive.waveStart = Math.max(2, Math.round(CA('waveStart', C('waveStart'))) + (t.hive.waveStart || 0) + H('waveStart', (a, v) => a + v, 0));
  hive.waveGrow = +(CA('waveGrow', C('waveGrow')) + (t.hive.waveGrow || 0) + H('waveGrow', (a, v) => a + v, 0)).toFixed(3);
  hive.waveEvery = Math.max(14, Math.round(CA('waveEvery', C('waveEvery'))) + (t.hive.waveEvery || 0));
  hive.firstWave = Math.max(22, Math.round(CA('firstWave', C('firstWave'))) + (t.hive.firstWave || 0));
  hive.spawnEvery = +C('spawnEvery').toFixed(2);
  hive.harvesters = Math.min(4, base.hive.harvesters + (k >= 2 ? 1 : 0));
  // elite drones by colour: amber from jump 2, violet from jump 3, the boss brings plenty
  const elite = { amber: k >= 1 ? 0.08 + 0.06 * (k - 1) : 0, violet: k >= 2 ? 0.04 + 0.04 * (k - 2) : 0 };
  const eliteX = H('elite', (a, v) => a * v, 1); elite.amber *= eliteX; elite.violet *= eliteX;
  if (node.boss) { elite.amber = 0.16; elite.violet = 0.08; }
  hive.elite = elite;
  // hive variants (PER-319): each arrives in its own sector so the player learns one answer at a time
  const va = node.boss ? 0.12 : k >= 1.1 ? 0.08 + 0.05 * (k - 1.1) : 0, vs = node.boss ? 0.1 : k >= 1.7 ? 0.06 + 0.04 * (k - 1.7) : 0;
  if (va || vs) hive.variants = { aegis: +(va * HIVE_MIX.aegis).toFixed(3), splitter: +(vs * HIVE_MIX.splitter).toFixed(3) };
  if (node.boss) hive.raid = { first: 40, every: Math.round(36 / HIVE_MIX.raid), n: 2 };
  else if (k >= 0.7 && HIVE_MIX.raid > 0) hive.raid = { first: Math.round(58 - 5 * k), every: Math.round((52 - 6 * (k - 0.7)) / HIVE_MIX.raid), n: k >= 2.2 ? 2 : 1 };
  if (!node.boss && t.raidTrait) hive.raid = { first: t.raidTrait.first, every: t.raidTrait.every, n: t.raidTrait.n + (k >= 2.2 ? 1 : 0) }; // PER-411 C: a Raid sector
  hive.garrison = Math.round(C('garrison')) + (t.garrison || 0); hive.defCap = Math.round(C('defCap'));
  const spines = [...base.spines];
  const extra = [{ x: 556, y: 180 }, { x: 520, y: 96 }, { x: 520, y: 264 }, { x: 500, y: 180 }];
  const nExtra = (t.spines || 0) + (k >= 1 ? 1 : 0) + (k >= 2 ? 1 : 0) + (node.boss ? 1 : 0) + (isElite ? ELITE.spines : 0) + (!node.boss && k >= 3 ? 1 : 0);
  for (let i = 0; i < nExtra && i < extra.length; i++) spines.push(extra[i]);
  return {
    ...base, id: node.id, name: node.name, subtitle: node.boss ? 'Act boss · the hive heart' : `${isElite ? 'Elite sector' : 'Sector'} ${jump} · ${(TRAITS[node.trait] || {}).label || ''}`,
    seed: node.seed, hive, spines, boss: !!node.boss,
    mortars: MORTAR_SPOTS.slice(0, node.boss || k >= 1.4 ? 1 : 0),
    coreHp: Math.round(C('coreHp') * (cf ? 1 + (CADET.coreHp - 1) * cf : 1) * (node.coreMul ? 1 + (node.coreMul - 1) * Math.min(1, k) : 1)),
    coreShield: k >= 1 ? 0.5 : 1, armor: Math.round(curveAt(ECON.armor, k)) + H('armor', (a, v) => a + v, 0),
    hiveHp: +(C('hiveHp') * (easy ? EASY.hive : 1) * (isElite ? ELITE.hiveHp : 1) * H('hiveHp', (a, v) => a * v, 1)).toFixed(2), hiveDmg: +(C('hiveDmg') * (easy ? EASY.hive : 1) * (cf ? 1 + (CADET.hiveDmg - 1) * cf : 1) * H('hiveDmg', (a, v) => a * v, 1)).toFixed(2), hard, heat, ...(cf ? { cadet: +cf.toFixed(2) } : {}),
    adaptViolet: ECON.adaptViolet + H('adapt', (a, v) => a + v, 0), startOre: H('ore', (a, v) => a + v, 0) + (easy ? EASY.ore : 0) + Math.round(CADET.ore * cf),
    field: { ...base.field, ...t.field }, trait: node.trait, ...(t.raidTrait ? { raidGuard: { ring: t.raidTrait.ring, open: t.raidTrait.open } } : {}), ...(t.plate ? { corePlate: t.plate } : {}),
    ...(node.boss ? { convoy: { ...CONVOY.tribute, repeat: true } } : t.convoy ? { convoy: t.convoy } : {}),
    ...(t.wrecks ? { wrecks: WRECKS.field } : {}), // Wreckfield (PER-341): old wrecks lie in the field
  };
}
