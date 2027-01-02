// One run (an act): galaxy map, 3 duels, hangar and a card after each, then the boss. Pure: plain data in, plain data out,
// so it can be saved as JSON after each sector. Randomness only from seeded generators, never Math.random.
import { makeRng } from './rng.js';
import { UNITS, MERGES, CARDS, CARD_SETS, CARD_MAX_LEVEL, REROLL, RELICS, RELIC_OFFER, TRAITS, MUTATORS, HEAT, ACT, MAPS, NODE_WEIGHTS, UNKNOWN_ODDS, WRECKFIELDS, FORMATION_SECTORS, ELITE, SHOP, DOCK, EVENTS, BOUNTIES, BOUNTY, SECTOR_NAMES, BOSS_NAME, MODULES, MODULE_SLOTS, MODULE_KEYS, MODULE_BUY, MODULE_OFFER, SALVAGE, sectorLevel, AI, AI_WISHES, OUTPOST, MOTHERSHIPS, COMBAT_KINDS, SMELTER, CRAFT, MARKET, BRANCHES, LEAN } from './data.js';
import { isFighter } from './duel.js';
import { evoMap, evolveFleet, found, mkOf, branchFits } from './branch.js';

export const RUN_VERSION = 9;
// Older saves are brought up to date instead of being thrown away.
export function migrateRun(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.v === 1) { r.ship = { laser: 0, hull: 0, field: 0 }; r.v = 2; }
  if (r.v === 2) { r.formation = 'wall'; r.rank = 1; r.hard = false; r.xpGained = 0; r.v = 3; }
  if (r.v === 3) { r.ai = { sulk: 0, granted: 0, refused: 0, deals: 0, asked: [] }; r.wish = ''; r.wishLeft = 0; r.wishMods = []; r.v = 4; }
  if (r.v === 4) { r.outposts = []; r.v = 5; }
  if (r.v === 5) { r.heat = r.hard ? 1 : 0; r.mutator = ''; r.v = 6; }
  if (r.v === 6) {
    // the old map had 2 sectors per column and every sector led to every sector of the next column
    r.mode ||= 'classic'; r.next ||= null; r.event ||= null; r.shop ||= false; r.hangarNote ||= ''; r.seenEvents ||= [];
    (r.map || []).forEach((col, c) => col.forEach(n => { n.type ||= n.boss ? 'boss' : 'fight'; n.k ??= n.boss ? 3 : c; n.links ||= (r.map[c + 1] || []).map(m => m.id); }));
    r.v = 7;
  }
  if (r.v === 7) { r.mother = 'prospector'; r.fleet = { ...emptyFleet(), ...(r.fleet || {}) }; r.v = 8; } // PER-339: motherships and the bigger roster
  if (r.v === 8) { r.modules = modulesFromShip(r); syncShip(r); r.v = 9; } // PER-324: the four part lines become module slots
  return r.v === RUN_VERSION ? r : null;
}
// PER-324: an old save kept part levels (laser, hull, ai, field). Every part with a level becomes its module, the most upgraded first, at most MODULE_SLOTS.
// A part the mothership brings by itself (the Mind's chip) is not a module.
export function modulesFromShip(r) {
  const own = MOTHERSHIPS[r.mother] || MOTHERSHIPS.prospector, ship = r.ship || {};
  const top = { laser: 2, hull: 2, ai: 2, field: 3 };
  return ['laser', 'hull', 'ai', 'field'].filter(k => (ship[k] || 0) > (k === 'ai' ? own.ai || 0 : 0)).sort((a, b) => ship[b] / top[b] - ship[a] / top[a]).slice(0, MODULE_SLOTS);
}
// run.ship: the part levels the modules stand for (evolutions and the AI wishes read them): a module sets its part to the top level.
export function syncShip(run) {
  const M = MOTHERSHIPS[run.mother] || MOTHERSHIPS.prospector, ship = { laser: 0, hull: 0, field: 0, ai: M.ai || 0 };
  for (const id of run.modules || []) for (const [k, l] of Object.entries((MODULES[id] || {}).ship || {})) ship[k] = Math.max(ship[k], l);
  run.ship = ship; return ship;
}
const FLEET_KINDS = COMBAT_KINDS;
export const emptyFleet = () => Object.fromEntries(COMBAT_KINDS.map(k => [k, 0]));
// The mothership of a run (PER-339); old runs are Prospectors.
export const motherOf = (run) => MOTHERSHIPS[run && run.mother] || MOTHERSHIPS.prospector;

// ---------- the map (PER-320): columns of nodes joined by routes ----------
const lastCol = (M) => M.fightCols - 1;
function nodeTypes(r, c, n, M) {
  if (c === 0) return Array.from({ length: n }, (_, i) => (n > 3 && i === n - 1 ? 'unknown' : 'fight'));
  if (c === lastCol(M)) { const all = ['dock', 'fight', 'elite', 'shop']; return shuffle(r, all.slice(0, n)); }
  const w = { ...NODE_WEIGHTS }; if (c < 2) { w.shop = 0; w.dock = 0; w.elite = 0; }
  const out = [], once = { unknown: 1, event: 1, shop: 1, dock: 1, elite: 1 };
  while (out.length < n) {
    const left = Object.entries(w).filter(([t, x]) => x > 0 && (t === 'fight' || (once[t] || 0) > 0));
    let roll = r.next() * left.reduce((a, [, x]) => a + x, 0), pick = left[left.length - 1][0];
    for (const [t, x] of left) { roll -= x; if (roll < 0) { pick = t; break; } }
    out.push(pick); if (once[pick]) once[pick]--;
  }
  // a column always has at least 2 places to fight (fight, elite or unknown), so a route never skips every battle
  while (out.filter(t => t === 'fight' || t === 'elite').length < 2) { const i = out.findIndex(t => t !== 'fight' && t !== 'elite'); out[i] = 'fight'; }
  return shuffle(r, out);
}
function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
// Each node leads to the nearest node of the next column, often also to its neighbour (that makes routes cross); every node has a way in.
function linkColumns(r, A, B) {
  const pos = (i, n) => (i + 0.5) / n, near = (p, n, skip) => { let b = -1, d = 9; for (let j = 0; j < n; j++) if (j !== skip && Math.abs(pos(j, n) - p) < d) { d = Math.abs(pos(j, n) - p); b = j; } return b; };
  const out = A.map(() => new Set());
  A.forEach((a, i) => { const j = near(pos(i, A.length), B.length, -1); out[i].add(j); if (r.next() < 0.55) { const k = near(pos(i, A.length), B.length, j); if (k >= 0 && Math.abs(k - j) === 1) out[i].add(k); } });
  B.forEach((b, j) => { if (!out.some(s => s.has(j))) out[near(pos(j, B.length), A.length, -1)].add(j); });
  A.forEach((a, i) => { a.links = [...out[i]].sort((x, y) => x - y).map(j => B[j].id); });
}
function buildMap(seed, mode) {
  const M = MAPS[mode] || MAPS.full;
  if (mode === 'classic') {
    const r = makeRng(seed * 7919 + 13), names = [...SECTOR_NAMES], traits = Object.keys(TRAITS).filter(t => t !== 'convoy' && t !== 'wreckfield' && t !== 'market' && t !== 'raid' && t !== 'armored'), cols = []; // the old act has no convoys or wreckfields
    for (let c = 1; c <= ACT.duels; c++) {
      const pool = [...traits], col = [];
      for (let i = 0; i < ACT.perColumn; i++) {
        const trait = pool.splice(r.int(0, pool.length - 1), 1)[0];
        const name = names.splice(r.int(0, names.length - 1), 1)[0];
        col.push({ id: `c${c}n${i}`, col: c, idx: i, name, trait, type: 'fight', k: c - 1, seed: seed * 101 + c * 17 + i * 5 });
      }
      cols.push(col);
    }
    cols.push([{ id: `c${ACT.duels + 1}n0`, col: ACT.duels + 1, idx: 0, name: BOSS_NAME, trait: null, type: 'boss', boss: true, k: 3, seed: seed * 101 + 99 }]);
    cols.forEach((col, c) => col.forEach(n => { n.links = (cols[c + 1] || []).map(m => m.id); }));
    return cols;
  }
  const r = makeRng(seed * 7919 + 29), names = [...SECTOR_NAMES], traits = Object.keys(TRAITS).filter(t => t !== 'wreckfield' && t !== 'market' && t !== 'raid' && t !== 'armored'), cols = [];
  for (let c = 0; c < M.fightCols; c++) {
    const n = r.int(M.size[0], M.size[1]), types = nodeTypes(r, c, n, M), col = [];
    for (let i = 0; i < n; i++) {
      const name = names.splice(r.int(0, names.length - 1), 1)[0];
      const node = { id: `c${c + 1}n${i}`, col: c + 1, idx: i, name, trait: traits[r.int(0, traits.length - 1)], type: types[i], k: +(M.fightCols > 1 ? c / (M.fightCols - 1) * M.kMax : 0).toFixed(3), coreMul: M.coreMul, seed: seed * 101 + (c + 1) * 17 + i * 5 };
      if (node.type === 'unknown') { node.alt = { name: node.name }; node.name = 'Unknown signal'; }
      col.push(node);
    }
    cols.push(col);
  }
  cols.push([{ id: `c${M.fightCols + 1}n0`, col: M.fightCols + 1, idx: 0, name: BOSS_NAME, trait: null, type: 'boss', boss: true, k: M.bossK, coreMul: M.coreMul, seed: seed * 101 + 99 }]);
  for (let c = 0; c + 1 < cols.length; c++) linkColumns(r, cols[c], cols[c + 1]);
  cols[cols.length - 1][0].links = [];
  const w = makeRng(seed * 7919 + 71); // Wreckfields on their own generator (PER-341)
  for (const col of cols) { const f = col.filter(n => n.type === 'fight' && n.trait === WRECKFIELDS.from); if (f.length && w.next() < WRECKFIELDS.perColumn) f[w.int(0, f.length - 1)].trait = 'wreckfield'; }
  const y = makeRng(seed * 7919 + 97); // PER-411 C: Raid and Armoured-core sectors, on their own generator
  for (const col of cols) for (const tr of ['raid', 'armored']) { const f = col.filter(n => n.type === 'fight' && n.trait === FORMATION_SECTORS[tr]); if (f.length && y.next() < FORMATION_SECTORS.perColumn) f[y.int(0, f.length - 1)].trait = tr; }
  const q = makeRng(seed * 7919 + 83); // Market sectors (PER-342) and the price of every sector, on their own generator too
  for (const col of cols) { const f = col.filter(n => n.type === 'fight' && n.trait === MARKET.from); if (f.length && q.next() < MARKET.perColumn) f[q.int(0, f.length - 1)].trait = 'market'; }
  const [lo, hi] = MARKET.swing, steps = Math.round((hi - lo) / MARKET.step);
  for (const col of cols) for (const n of col) if (!n.boss) n.price = n.trait === 'market' ? MARKET.trait : +(lo + q.int(0, steps) * MARKET.step).toFixed(2);
  return cols;
}

// heat: 0 normal, 1 to 5 the Heat ladder (true = 1, the old Veteran hive); mutator: the handicap chosen for a harder run (MUTATORS id)
// mother: the mothership (MOTHERSHIPS id, PER-339); its start kit goes into the fleet, the Mind starts with its AI chip.
export function newRun(seed, rank = 1, heat = 0, mutator = '', mode = 'full', mother = 'prospector', lab = null) {
  heat = Math.max(0, Math.min(HEAT.length - 1, heat === true ? 1 : heat | 0));
  if (heat < 1 || !MUTATORS[mutator]) mutator = '';
  if (!MAPS[mode]) mode = 'full';
  if (!MOTHERSHIPS[mother]) mother = 'prospector';
  const M = MOTHERSHIPS[mother], fleet = emptyFleet();
  for (const [k, n] of Object.entries(M.kit || {})) fleet[k] += n;
  return {
    v: RUN_VERSION, mode, seed, rank, lab: Array.isArray(lab) ? lab.slice() : null, hard: heat > 0, heat, mutator, mother, formation: 'wall', xpGained: 0, phase: 'map', jump: 0, nodeId: '', map: buildMap(seed, mode),
    fleet, crystal: 0, ...(M.alloy ? { alloy: 0 } : {}), ...(M.crane ? { scrap: M.scrap || 0, crafted: [] } : {}), ...(M.market ? { credits: M.credits || 0 } : {}), hired: 0, ore: 0, salvage: 0, modules: [], ship: { laser: 0, hull: 0, field: 0, ai: M.ai || 0 }, ai: { sulk: 0, granted: 0, refused: 0, deals: 0, asked: [] }, wish: '', wishLeft: 0, wishMods: [], outposts: Array.from({ length: M.posts || 0 }, (_, i) => ({ id: `post${i}`, name: 'Guild post', trait: 'quiet', col: -1, type: 'drill' })), cards: [], relics: [], locked: '', auto: { build: false, merge: false, attack: false, recall: false }, offer: [], offerPicked: true,
    next: null, event: null, shop: false, hangarNote: '', seenEvents: [],
    stats: { duels: 0, kills: 0, lost: 0, merged: 0, time: 0, ore: 0 }, history: [],
  };
}

export const nodeById = (run, id) => run.map.flat().find(n => n.id === id);
export const currentNode = (run) => nodeById(run, run.nodeId);
// The nodes you can jump to: the routes that lead on from the node you are at (any node of the first column at the start).
export function availableNodes(run) {
  if (run.phase !== 'map') return [];
  const col = run.map[run.jump] || [], from = run.jump > 0 ? nodeById(run, run.nodeId) : null;
  if (!from || !from.links || !from.links.length) return col;
  const ok = col.filter(n => from.links.includes(n.id));
  return ok.length ? ok : col;
}
export const totalJumps = (run) => (run && run.map ? run.map.length : ACT.duels + 1);
export const bossColumn = (run) => run.map.length - 1;
// How far the hive has spread over the map: one column per jump. Columns up to this are lost.
export const hiveColumn = (run) => run.jump;
export const pressure = (run) => Math.round(run.jump / totalJumps(run) * 100);

// Cards and mothership parts as one set of duel modifiers.
// PER-323: a card held twice adds its `up` mods (level 2); cards of one family give the set bonus of CARD_SETS; relics add theirs.
const MULT = ['fastBuild', 'motherHp', 'odRate', 'odTime', 'dmg', 'motherDmg', 'fighterHp', 'aiMine', 'minerCargo', 'rate', 'taken', 'shipSpeed', 'fRange', 'fighterCost', 'ringDmg', 'spearDmg', 'wallTaken', 'salvageMult'];
const MAXK = ['salvage', 'repair', 'ai', 'aiMerge', 'mk3Free'];
export const cardOf = (id) => CARDS.find(x => x.id === id);
export const relicOf = (id) => RELICS.find(x => x.id === id);
export const cardLevel = (cards, id) => (cards || []).filter(x => x === id).length;
// How many different cards of each family are held: { laser: 2, ... }
export function familyCount(cards) {
  const out = {};
  for (const id of new Set(cards || [])) { const c = cardOf(id); if (c && c.fam) out[c.fam] = (out[c.fam] || 0) + 1; }
  return out;
}
// The set bonuses that are on: [{ fam, n, text, mods }] (2 and 3 of a family both count once reached).
export function activeSets(cards) {
  const out = [];
  for (const [fam, n] of Object.entries(familyCount(cards))) for (const k of [2, 3]) if (n >= k && CARD_SETS[fam] && CARD_SETS[fam][k]) out.push({ fam, n: k, ...CARD_SETS[fam][k] });
  return out;
}
export function mergeMods(cardIds, modules = [], extras = [], relics = []) {
  const m = {};
  const addMods = (mods) => {
    for (const [k, v] of Object.entries(mods)) {
      if (MULT.includes(k)) m[k] = (m[k] || 1) * v;
      else if (k === 'lastStand') m[k] = Math.min(m[k] || 1, v);
      else if (MAXK.includes(k)) m[k] = Math.max(m[k] || 0, v);
      else m[k] = (m[k] || 0) + v;
    }
  };
  const seen = new Set();
  for (const id of cardIds) { const c = cardOf(id); if (!c) continue; addMods(seen.has(id) ? c.up || {} : c.mods); seen.add(id); }
  for (const st of activeSets(cardIds)) addMods(st.mods);
  for (const id of relics || []) { const r = relicOf(id); if (r) addMods(r.mods); }
  for (const x of extras || []) addMods(x);
  if (Array.isArray(modules)) for (const id of modules) if (MODULES[id]) addMods(MODULES[id].mods); // PER-324
  return m;
}
// The run's own card and relic mods (used by the hangar: Mass production, Crystal forge, Salvage refinery).
export const runMods = (run) => mergeMods(run.cards || [], {}, [], run.relics || []);

// Mothership modules in the hangar (PER-324): what fitting one costs (null = it cannot be fitted).
// Foundry (PER-340): a module is paid in alloy (SMELTER.part x the ore price); alloy in stock is used first, the Smelter makes up the rest from ore.
const PART_ID = { laser: 'laser', hull: 'hull', ai: 'ai', field: 'field' };
const oreCost = (run, id) => { const P = MODULES[id]; return P ? Math.round(P.cost * MODULE_BUY * (run.shop ? SHOP.partDiscount : 1)) : null; };
export const alloyShort = (run, need) => Math.max(0, need - (run.alloy || 0));
// Why a module cannot be fitted on this mothership ('' = it can): the Carrier has no gun, the Corsair no repair field, the Mind its chip already.
export function moduleBlocked(run, id) {
  const M = motherOf(run);
  if (!MODULES[id]) return 'unknown';
  if ((run.modules || []).includes(id)) return 'fitted';
  if (id === 'laser' && M.laser === 0) return 'no gun to upgrade';
  if (id === 'field' && (M.mods || {}).noRepair) return 'no repair field';
  if (id === 'ai' && (M.ai || 0) >= 2) return 'chip already built in';
  return '';
}
export const slotsFree = (run) => MODULE_SLOTS - (run.modules || []).length;
export const partCost = (run, id) => { id = PART_ID[id] || id; if (moduleBlocked(run, id)) return null;
  const c = oreCost(run, id); if (c === null) return null;
  return motherOf(run).alloy ? alloyShort(run, Math.ceil(c * SMELTER.part)) * SMELTER.ore : c; }; // what it costs in ore now
// Fit a module into a free slot (`swap`: when all slots are full, the module `swap` is taken out for it).
export function hangarUpgrade(run, id, swap = '') {
  id = PART_ID[id] || id;
  const c = partCost(run, id);
  if (run.phase !== 'hangar' || c === null || run.ore < c) return false;
  if (!run.modules) run.modules = [];
  if (run.modules.length >= MODULE_SLOTS && !(swap && run.modules.includes(swap))) return false;
  if (motherOf(run).alloy) { const need = Math.ceil(oreCost(run, id) * SMELTER.part), short = alloyShort(run, need); run.alloy = (run.alloy || 0) + short - need; }
  if (run.modules.length >= MODULE_SLOTS) run.modules = run.modules.filter(x => x !== swap);
  run.ore -= c; run.modules.push(id); syncShip(run);
  if (id === 'ai') grantWishes(run); // the chip is built in this hangar: the AI starts asking at once
  evolveFleet(run); // a module can complete a recipe (PER-322)
  return true;
}
// Take a module out for good (no refund) to free its slot.
export function hangarRemove(run, id) {
  if (run.phase !== 'hangar' || !(run.modules || []).includes(id)) return false;
  run.modules = run.modules.filter(x => x !== id); syncShip(run); return true;
}

export function chooseNode(run, id) {
  const n = availableNodes(run).find(x => x.id === id);
  if (!n) return false;
  if (n.type === 'unknown') revealNode(run, n);
  run.nodeId = id;
  if (n.type === 'fight' || n.type === 'elite' || n.type === 'boss') { run.phase = 'duel'; return true; }
  // no fight: the visit counts as a jump at once
  run.history.push({ node: n.id, name: n.name, won: true, t: 0, lost: 0, kills: 0, kind: n.type });
  run.jump++;
  if (n.type === 'event') {
    const open = EVENTS.filter(e => isOpen(run, 'event', e)), left = open.filter(e => !(run.seenEvents || []).includes(e.id)), pool = left.length ? left : open;
    const e = makeRng(run.seed * 61 + n.seed).pick(pool); (run.seenEvents ||= []).push(e.id);
    run.event = e.id; run.phase = 'event'; return true;
  }
  const r = makeRng(run.seed * 67 + n.seed);
  if (n.type === 'dock') { run.fleet.fighter += DOCK.fighters; run.crystal += DOCK.crystal; enterHangar(run, [], `Repair dock: ${DOCK.fighters} new fighters and ${DOCK.crystal} crystal, free.`); }
  else { // shop
    const left = CARDS.filter(c => canTake(run, c)), out = [];
    while (out.length < SHOP.cards && left.some(c => !out.includes(c.id))) out.push(r.pick(left.filter(c => !out.includes(c.id))).id);
    enterHangar(run, out, 'Trade post: cards for ore, mothership parts 25 % off.'); run.shop = true; run.offerPicked = true; run.sold = []; run.crystalBought = 0;
  }
  return true;
}
// An unknown node turns into a real one the moment you jump to it.
function revealNode(run, n) {
  const r = makeRng(run.seed * 71 + n.seed), odds = Object.entries(UNKNOWN_ODDS);
  let roll = r.next() * odds.reduce((a, [, x]) => a + x, 0), t = 'fight';
  for (const [k, x] of odds) { roll -= x; if (roll < 0) { t = k; break; } }
  n.type = t; if (n.alt) { n.name = n.alt.name; delete n.alt; }
}
// The hangar after a sector or a stop: `offer` = cards to choose (empty: none), `note` = a line for the header.
function enterHangar(run, offer, note = '') {
  run.phase = 'hangar'; run.offer = offer; run.offerPicked = offer.length === 0; run.shop = false; run.hangarNote = note; run.bountyNote = null; run.rerolls = 0; run.relicOffer = []; run.offerElite = false;
  run.wishLeft = 0; run.wish = ''; run.wishGiven = false; grantWishes(run);
}

// ---------- shop and events (PER-320) ----------
export const cardPrice = (id) => { const c = CARDS.find(x => x.id === id); return c ? SHOP.price[c.rarity] || SHOP.price.common : 0; };
export function buyCard(run, i) {
  const id = run.shop && run.offer[i];
  if (!id || (run.sold || []).includes(id) || run.ore < cardPrice(id) || cardLevel(run.cards, id) >= CARD_MAX_LEVEL) return false;
  run.ore -= cardPrice(id); run.cards.push(id); run.sold.push(id); evolveFleet(run); return true;
}
export function buyCrystal(run) {
  if (!run.shop || (run.crystalBought || 0) >= SHOP.crystalMax || run.ore < SHOP.crystal) return false;
  run.ore -= SHOP.crystal; run.crystal++; run.crystalBought = (run.crystalBought || 0) + 1; return true;
}
export const currentEvent = (run) => EVENTS.find(e => e.id === run.event);
// A choice can be taken when you can pay what it costs (ore, crystal, ships), has a card to give up and a free module slot to fill.
export function eventCanPay(run, c) {
  const fx = c.fx || {};
  if (run.ore + (fx.ore || 0) < 0 || run.crystal + (fx.crystal || 0) < 0) return false;
  const sh = shipFx(run, fx); if (Object.entries(sh).some(([k, n]) => (run.fleet[k] || 0) + n < 0)) return false;
  if (fx.cardLose && run.cards.length < fx.cardLose) return false;
  if (fx.module && (moduleBlocked(run, fx.module) || slotsFree(run) < 1)) return false; // a free module needs a free slot (PER-324)
  return true;
}
const cardName = (id) => (CARDS.find(x => x.id === id) || {}).name || id;
// Give the run a free card of a rarity ('common' | 'rare' = rare or better | 'any'); returns its id or '' when none is left.
function freeCard(run, kind, r) {
  const left = CARDS.filter(x => canTake(run, x) && !(run.offer || []).includes(x.id) && (kind === 'any' || (kind === 'rare' ? x.rarity !== 'common' : x.rarity === 'common')));
  if (!left.length) return '';
  const id = r.pick(left).id; run.cards.push(id); return id;
}
// What the next fight carries from events: hiveHp (share), k (tier steps) and mods (duel modifiers), added up.
function addNext(run, nx) {
  const o = run.next || {};
  run.next = { hiveHp: +((o.hiveHp || 0) + (nx.hiveHp || 0)).toFixed(3), k: +((o.k || 0) + (nx.k || 0)).toFixed(3), mods: [...(o.mods || []), ...(nx.mods ? [nx.mods] : [])] };
}
export function eventChoose(run, i) {
  const e = currentEvent(run), c = e && e.choices[i];
  if (run.phase !== 'event' || !c || !eventCanPay(run, c)) return false;
  const fx = c.fx || {}, r = makeRng(run.seed * 73 + run.jump * 19 + i), got = [];
  run.ore += fx.ore || 0; run.crystal += fx.crystal || 0;
  for (const [k, n] of Object.entries(shipFx(run, fx))) run.fleet[k] = (run.fleet[k] || 0) + n;
  if (fx.cardLose) for (let n = 0; n < fx.cardLose; n++) { const id = run.cards.pop(); if (id) got.push(`lost ${cardName(id)}`); }
  if (fx.card) { const id = freeCard(run, fx.card, r); got.push(id ? `new card: ${cardName(id)}` : 'no card left to take'); }
  if (fx.module && !moduleBlocked(run, fx.module) && (run.modules || []).length < MODULE_SLOTS) { (run.modules ||= []).push(fx.module); syncShip(run); got.push(`module fitted: ${MODULES[fx.module].name}`); }
  else if (fx.module) got.push('no free module slot: the find is left behind');
  if (fx.moduleOffer) { run.moduleOffer = pickModules(run); got.push('two modules found: pick one in the next hangar'); } // PER-410 B
  if (fx.relic) { const id = freeRelic(run, r); got.push(id ? `new relic: ${relicOf(id).name}` : 'no relic left to take'); }
  evolveFleet(run); // a new card, part or Mk III can complete a recipe (PER-322)
  if (fx.next) addNext(run, fx.next);
  run.lastEvent = { id: e.id, choice: i };
  run.event = null; enterHangar(run, [], `${e.name}: ${c.text}${got.length ? ' (' + got.join(', ') + ')' : ''}`);
  return true;
}

// ---------- sector bounties (PER-321) ----------
// Every fight and elite sector after the first column has one optional goal, picked from its seed (nothing is stored: the same node always shows the same one).
export function bountyFor(run, n) {
  if (!n || n.boss || (n.col || 0) <= 1 || !(n.type === 'fight' || n.type === 'elite')) return null; // none in the first column (the tutorial sector)
  const k = (n.k ?? n.col ?? 0) + (n.type === 'elite' ? ELITE.k : 0), list = BOUNTIES.filter(b => !b.needElites || k >= 1);
  return makeRng(run.seed * 89 + n.seed * 7 + 5).pick(list);
}
// How a bounty stands in a running duel: { state: 'offer'|'none'|'open'|'kept'|'failed', text }: offer = can still be taken,
// none = not taken (too late or no offer), kept only once the sector is won.
export function bountyState(s, b) {
  if (!b) return null;
  if (!s.bounty || !s.bounty.on) return { state: s.bounty && s.t <= BOUNTY.takeBy && s.phase === 'play' ? 'offer' : 'none', text: s.bounty ? `${Math.max(0, Math.ceil(BOUNTY.takeBy - s.t))} s to take it` : '' };
  const st = s.player.stats, ta = s.tally || { miners: 0, od: 0 }, won = s.phase === 'won', over = s.phase !== 'play';
  let fail = false, progress = '';
  if (b.goal === 'miners') { fail = ta.miners > b.n; progress = `${ta.miners} lost`; }
  else if (b.goal === 'time') { fail = s.t > b.n; progress = `${Math.max(0, Math.ceil(b.n - s.t))} s left`; }
  else if (b.goal === 'lost') { fail = st.lost > b.n; progress = `${st.lost} of ${b.n} lost`; }
  else if (b.goal === 'elites') { fail = over && (st.elites || 0) < b.n; progress = `${Math.min(b.n, st.elites || 0)} of ${b.n}`; }
  else if (b.goal === 'noOd') { fail = ta.od > 0; progress = ta.od ? 'Overdrive used' : 'no Overdrive yet'; }
  else if (b.goal === 'built') { fail = st.built > b.n; progress = `${st.built} of ${b.n} built`; }
  const state = fail || (over && !won) ? 'failed' : won ? 'kept' : 'open';
  return { state, text: progress };
}
export const bountyRewardText = (b) => [b.reward.ore && `${b.reward.ore} ore`, b.reward.crystal && `${b.reward.crystal} crystal`, b.reward.card && `a ${b.reward.card} card`].filter(Boolean).join(' + ');

// An event's ship effects as fleet kinds (PER-322): a Mk II (heavy) or Mk III (elite) it gives is of the chosen branch;
// one it takes is the chosen branch's if the run has it, else any Mk II / Mk III the run has (evolutions count as Mk III).
function shipFx(run, fx) {
  const o = {}, B = BRANCHES[runBranch(run)] || BRANCHES.swarmer;
  for (const k of COMBAT_KINDS) {
    const n = fx[k]; if (!n) continue;
    const mk = k === 'heavy' ? 2 : k === 'elite' ? 3 : 0;
    if (!mk) { o[k] = (o[k] || 0) + n; continue; }
    let to = mk === 2 ? B.mk2 : B.mk3;
    if (n < 0 && (run.fleet[to] || 0) + n < 0) to = Object.keys(run.fleet).find(x => mkOf(x) === mk && (run.fleet[x] || 0) >= -n) || to;
    o[to] = (o[to] || 0) + n;
  }
  return o;
}
// A fleet with branch ships counted as plain Mk I / Mk II / Mk III (ghosts, the live 1v1 keep the old three kinds).
export function foldFleet(f) { const o = { fighter: 0, heavy: 0, elite: 0 }; for (const [k, n] of Object.entries(f || {})) { const mk = mkOf(k); if (mk) o[['fighter', 'heavy', 'elite'][mk - 1]] += n | 0; } return o; }
// Ghost fleet (PER-295): another player's saved fleet, fetched when the run starts (run.ghost = {name, rank, fleet}).
// It guards the hive in the second duel of the act.
export const GHOST_COLUMN = 2;
export const ghostFor = (run, n) => (run.ghost && n && n.col === GHOST_COLUMN && !n.boss ? run.ghost.fleet : null);
export const cleanGhost = (g) => (g && g.fleet && (g = { ...g, fleet: foldFleet(g.fleet) }) && ['fighter', 'heavy', 'elite'].some(k => g.fleet[k] > 0)
  ? { name: String(g.name || 'Unknown pilot').replace(/[^A-Za-z0-9 .'-]/g, '').slice(0, 20).trim() || 'Unknown pilot', rank: g.rank | 0, won: !!g.won, fleet: { fighter: Math.max(0, Math.min(12, g.fleet.fighter | 0)), heavy: Math.max(0, Math.min(12, g.fleet.heavy | 0)), elite: Math.max(0, Math.min(12, g.fleet.elite | 0)) } } : null);

// What the duel needs from the run.
export function duelSetup(run) {
  const n = currentNode(run);
  const nx = run.next || {}, level = sectorLevel(nx.k ? { ...n, k: (n.k ?? run.jump) + nx.k } : n, run.jump + 1, run.heat || 0, !!run.cadet && !(run.heat > 0), !!run.easy && !(run.heat > 0));
  if (nx.hiveHp) level.hiveHp = +Math.max(0.3, level.hiveHp * (1 + nx.hiveHp)).toFixed(2);
  const M = motherOf(run);
  return { level, seed: n.seed, opts: { mother: run.mother || 'prospector', ...(M.alloy ? { alloy: run.alloy || 0 } : {}), ...(M.crane ? { scrap: run.scrap || 0 } : {}), hired: run.hired || 0, auto: { ...(run.auto || {}) }, plan: run.plan || 'balanced', autoLock: autoLocked(run), formation: run.formation || 'wall', branch: runBranch(run), evo: evoMap(run.cards, run.ship), fleet: { ...run.fleet }, crystal: run.crystal, ghost: ghostFor(run, n), bounty: (bountyFor(run, n) || {}).id || '', mods: { ...mergeMods(run.cards, run.modules || [], [...(M.ai ? [{ ai: M.ai }] : []), ...run.wishMods, ...(MUTATORS[run.mutator] ? [MUTATORS[run.mutator].mods] : []), ...(M.mods ? [M.mods] : []), ...(nx.mods || []), ...(run.crafted || []).map(id => CRAFT[id].mods)], run.relics || []), outFlow: outpostFlow(run), ...((run.ai || {}).sulk > 0 && (run.ship.ai || 0) >= 1 ? { aiSlow: M.sulk || AI.sulk } : {}) } } };
}

// Take the result of a finished duel into the run (call once, when the duel phase is won or lost).
export function finishDuel(run, s) {
  const st = s.player.stats, n = currentNode(run);
  run.hired = 0; // a hired squad is there for one duel (PER-342)
  run.stats.duels += s.phase === 'won' ? 1 : 0; run.stats.kills += st.kills; run.stats.lost += st.lost;
  run.stats.merged += st.merged; run.stats.time = +(run.stats.time + s.t).toFixed(1); run.stats.ore += st.ore;
  const b0 = bountyFor(run, n), bs = bountyState(s, b0), b = bs && (bs.state === 'kept' || bs.state === 'failed' || bs.state === 'open') ? b0 : null;
  run.history.push({ node: n.id, name: n.name, won: s.phase === 'won', t: +s.t.toFixed(1), lost: st.lost, kills: st.kills, ...(b ? { bounty: b.id, kept: bs.state === 'kept' } : {}) });
  run.next = null;
  if (run.ai && run.ai.sulk > 0) run.ai.sulk--;
  if (s.phase !== 'won') { run.phase = 'lost'; return run; }
  const fleet = emptyFleet();
  for (const u of s.units) if (u.side === 0 && isFighter(u) && !UNITS[u.kind].hired && !u.temp) fleet[u.kind]++; // temp: split pieces and Matron ships, this fight only (PER-322)
  run.salvage = (MUTATORS[run.mutator] || {}).noSalvage ? 0 : Math.round((SALVAGE.base + SALVAGE.perJump * (n.k ?? run.jump)) * (n.type === 'elite' ? ELITE.salvage : 1) * (runMods(run).salvageMult || 1));
  run.auto = { ...s.player.auto }; run.plan = s.player.plan; run.formation = s.player.formation; run.branch = s.player.branch || run.branch;
  found(run, s.player.stats.evolved || []);
  run.fleet = fleet; run.crystal = s.player.crystal; run.ore = s.player.ore + run.salvage; if (s.player.alloy !== undefined) run.alloy = s.player.alloy; if (s.player.scrap !== undefined) run.scrap = s.player.scrap;
  run.outposts = run.outposts || [];
  if (!n.boss) run.outposts.push({ id: n.id, name: n.name, trait: n.trait, col: n.col, type: 'drill' });
  run.jump++;
  if (n.boss) { run.phase = 'won'; return run; }
  enterHangar(run, withAutopilot(run, pickOffer(run, n.trait === 'nest' ? TRAITS.nest.cards : 3, n.type === 'elite')), n.type === 'elite' ? 'Elite guard destroyed: the first card is rare or better, and a relic waits.' : n.trait === 'nest' ? 'Nest cleared: 4 cards, and a relic waits.' : '');
  run.offerElite = n.type === 'elite';
  if (b) run.bountyNote = payBounty(run, b, bs);
  if (n.type === 'elite' || (TRAITS[n.trait] || {}).relic) run.relicOffer = pickRelics(run); // PER-411 F: a Nest offers a relic too
  if (n.type === 'elite') { run.moduleOffer = pickModules(run); } // PER-410 B: an elite win finds a module too
  run.offerPicked = false;
  return run;
}

// A kept bounty pays at once (a card reward is a free card beside the normal pick); returns { kept, text } for the hangar.
function payBounty(run, b, bs) {
  if (bs.state !== 'kept') return { kept: false, text: `Bounty failed: ${b.text} (${bs.text}).` };
  const R = b.reward; run.ore += R.ore || 0; run.crystal += R.crystal || 0;
  const id = R.card ? freeCard(run, R.card, makeRng(run.seed * 97 + run.jump * 13)) : '';
  run.stats.bounties = (run.stats.bounties || 0) + 1;
  return { kept: true, text: `Bounty kept: ${b.text}. +${[R.ore && R.ore + ' ore', R.crystal && R.crystal + ' crystal', id && cardName(id)].filter(Boolean).join(', ') || 'nothing left to give'}.` };
}
// A card can be offered while you hold it below the top level and your pilot rank has it.
// An option is in the pool when your pilot rank has it and, for a lab item (`lab: cores`), the pilot bought it (run.lab; no run.lab = everything open).
export const isOpen = (run, kind, it) => (it.rank || 1) <= (run.rank || 1) && (!it.lab || !run.lab || run.lab.includes(kind + ':' + it.id));
export const canTake = (run, c) => !c.special && !(run.lean && LEAN.cut.includes(c.id)) && cardLevel(run.cards, c.id) < CARD_MAX_LEVEL && isOpen(run, 'card', c);
export function pickOffer(run, count, elite = false, salt = 0, skip = []) {
  const r = makeRng(run.seed * 31 + run.jump * 977 + salt * 7919);
  let left = CARDS.filter(c => canTake(run, c) && !skip.includes(c.id));
  if (left.length < count) left = CARDS.filter(c => canTake(run, c));
  const out = [];
  // a card locked in the last hangar comes first (PER-323)
  const lk = !salt && run.locked && left.find(c => c.id === run.locked);
  if (lk) out.push(lk.id);
  if (!salt) run.locked = '';
  // an elite sector guarantees a rare card (and a chance of a legendary one)
  if (elite) { const rare = left.filter(c => c.rarity === 'rare' && !out.includes(c.id)), leg = left.filter(c => c.rarity === 'legendary' && !out.includes(c.id)); if (rare.length) out.push(r.pick(rare).id); if (leg.length && r.next() < 0.5 && out.length < count) out.push(r.pick(leg).id); }
  // the first offer shows one of each rarity so the player sees what a rare or legendary is
  const byR = (rar) => left.filter(c => c.rarity === rar && !out.includes(c.id));
  if (!elite) for (const rar of ['common', 'rare', 'legendary']) { const l = byR(rar); if (l.length && out.length < count) out.push(r.pick(l).id); }
  while (out.length < count && left.some(c => !out.includes(c.id))) out.push(r.pick(left.filter(c => !out.includes(c.id))).id);
  return out;
}

// Autopilot card (PER-409): a run started by a player (run.autoLock) earns the autopilot as an extra card in the first three offers until it is taken.
export const autoLocked = (run) => !!run.autoLock && !(run.cards || []).includes('autopilot');
function withAutopilot(run, offer) { return autoLocked(run) && run.jump <= 5 && offer.length ? (offer.length < 4 ? [...offer, 'autopilot'] : [...offer.slice(0, 3), 'autopilot']) : offer; }
export function pickCard(run, i) {
  if (run.phase !== 'hangar' || run.offerPicked || !run.offer[i]) return false;
  run.cards.push(run.offer[i]); run.offerPicked = true;
  if (run.locked === run.offer[i]) run.locked = '';
  evolveFleet(run); // the card can complete a recipe (PER-322)
  return true;
}

// ---------- reroll, lock and relics (PER-323) ----------
// Reroll: new cards for ore, before you pick (each reroll in the same hangar costs REROLL.step more).
export const rerollCost = (run) => REROLL.ore + REROLL.step * (run.rerolls || 0);
export const canReroll = (run) => run.phase === 'hangar' && !run.shop && !run.offerPicked && run.offer.length > 0 && run.ore >= rerollCost(run);
export function rerollCards(run) {
  if (!canReroll(run)) return false;
  run.ore -= rerollCost(run); run.rerolls = (run.rerolls || 0) + 1;
  const keep = run.locked;
  const ap = run.offer.includes('autopilot');
  run.offer = pickOffer(run, run.offer.length - (ap ? 1 : 0), !!run.offerElite, run.rerolls, run.offer); if (ap) run.offer.push('autopilot');
  run.locked = keep;
  return true;
}
// Lock: one card of this offer comes back first in the next card hangar (free; lock it again to unlock, a new lock replaces the old).
export function lockCard(run, i) {
  const id = run.offer[i];
  if (run.phase !== 'hangar' || run.shop || !id) return false;
  run.locked = run.locked === id ? '' : id; return true;
}
// PER-410 B: modules as finds. An elite sector or an event offers MODULE_OFFER modules you do not hold; take one free (or none) in a hangar.
export function pickModules(run) {
  const r = makeRng(run.seed * 59 + run.jump * 197), left = MODULE_KEYS.filter(id => !moduleBlocked(run, id)), out = [];
  while (out.length < MODULE_OFFER && left.some(x => !out.includes(x))) out.push(r.pick(left.filter(x => !out.includes(x))));
  return out;
}
// `swap`: when every slot is full, the module `swap` is taken out for it. i === -1 leaves the offer.
export function takeModule(run, i, swap = '') {
  if (i === -1 && run.phase === 'hangar' && (run.moduleOffer || []).length) { run.moduleOffer = []; return true; }
  const id = (run.moduleOffer || [])[i];
  if (run.phase !== 'hangar' || !id || moduleBlocked(run, id)) return false;
  if (!run.modules) run.modules = [];
  if (run.modules.length >= MODULE_SLOTS && !(swap && run.modules.includes(swap))) return false;
  if (run.modules.length >= MODULE_SLOTS) run.modules = run.modules.filter(x => x !== swap);
  run.modules.push(id); run.moduleOffer = []; syncShip(run);
  if (id === 'ai') grantWishes(run);
  evolveFleet(run); return true;
}
// Relics: an elite sector offers RELIC_OFFER relics you do not hold; take one (or none) while you are in its hangar.
export function pickRelics(run) {
  const r = makeRng(run.seed * 43 + run.jump * 311), left = RELICS.filter(x => !(run.relics || []).includes(x.id) && isOpen(run, 'relic', x)), out = [];
  while (out.length < RELIC_OFFER && left.some(x => !out.includes(x.id))) out.push(r.pick(left.filter(x => !out.includes(x.id))).id);
  return out;
}
export function takeRelic(run, i) {
  if (i === -1 && run.phase === 'hangar' && (run.relicOffer || []).length) { run.relicOffer = []; return true; } // leave both
  const id = (run.relicOffer || [])[i];
  if (run.phase !== 'hangar' || !id) return false;
  (run.relics ||= []).push(id); run.relicOffer = []; return true;
}
function freeRelic(run, r) {
  const left = RELICS.filter(x => !(run.relics || []).includes(x.id) && isOpen(run, 'relic', x));
  if (!left.length) return '';
  const id = r.pick(left).id; (run.relics ||= []).push(id); return id;
}
// What a bot or the "Suggested" mark likes in a card: its own worth, plus cards of a family you already hold, plus a set it would finish.
export function cardScore(run, id) {
  const c = cardOf(id); if (!c) return 0;
  const n = familyCount(run.cards)[c.fam] || 0, lv = cardLevel(run.cards, id);
  return (c.bot || 1) + (lv ? 1 : 2 * n) + (!lv && (n === 1 || n === 2) ? 2 : 0);
}
export const bestOffer = (run, offer = run.offer) => offer.reduce((b, id, k) => (cardScore(run, id) > cardScore(run, offer[b]) ? k : b), 0);

// Foundry: a merge that costs a crystal costs SMELTER.mk3 alloy instead (made from ore on the spot when there is none in stock).
export const runMergeCost = (run, m) => (m.crystal && runMods(run).mk3Free ? { crystal: 0, alloy: 0 } : motherOf(run).alloy && m.crystal ? { crystal: 0, alloy: m.crystal * (motherOf(run).mk3 || SMELTER.mk3) } : { crystal: m.crystal, alloy: 0 });
// The Mk II branch two Mk I merge into (PER-322); the player picks it in the hangar or at a merge in the duel.
export const runBranch = (run) => (BRANCHES[run.branch] ? run.branch : 'swarmer');
export function setBranch(run, b) { if (!BRANCHES[b]) return false; run.branch = b; return true; }
export function hangarMergeOptions(run, branch) {
  const br = branch || runBranch(run);
  return MERGES.filter(m => { if (!branchFits(m, br)) return false; const c = runMergeCost(run, m); return (run.fleet[m.from] || 0) >= (m.n || 2) && run.crystal >= c.crystal && run.ore >= alloyShort(run, c.alloy) * SMELTER.ore; });
}
// With `branch`: merge two Mk I into that Mk II now (it becomes the chosen branch). Without: the highest merge that is possible.
export function hangarMerge(run, branch) {
  if (branch && !BRANCHES[branch]) return false;
  const o = hangarMergeOptions(run, branch), m = branch ? o.find(x => x.branch === branch) : o[o.length - 1];
  if (run.phase !== 'hangar' || !m) return false;
  if (branch) run.branch = branch;
  const c = runMergeCost(run, m);
  if (c.alloy) { const short = alloyShort(run, c.alloy); run.ore -= short * SMELTER.ore; run.alloy = (run.alloy || 0) + short - c.alloy; }
  run.fleet[m.from] -= m.n || 2; run.fleet[m.to] = (run.fleet[m.to] || 0) + 1; run.crystal -= c.crystal; run.stats.merged++;
  evolveFleet(run);
  return true;
}
// The hangar builds the mothership's main ship (Carrier: three Swarmlings for one price of three).
export const hangarBuildCost = (run) => { const M = motherOf(run); return Math.round(UNITS[M.main].cost * (M.main === 'fighter' ? runMods(run).fighterCost || 1 : 1)) * (M.batch || 1); };
export function hangarBuild(run) {
  const M = motherOf(run), c = hangarBuildCost(run);
  if (run.phase !== 'hangar' || run.ore < c) return false;
  run.ore -= c; run.fleet[M.main] = (run.fleet[M.main] || 0) + (M.batch || 1); return true;
}
// The Smelter (Foundry): ore to alloy, SMELTER.batch alloy a click.
export function hangarSmelt(run) {
  const c = SMELTER.batch * SMELTER.ore;
  if (run.phase !== 'hangar' || !motherOf(run).alloy || run.ore < c) return false;
  run.ore -= c; run.alloy = (run.alloy || 0) + SMELTER.batch; return true;
}
// Selling a ship in the hangar (PER-408): one chosen ship goes back for SHOP.shipSell of its ore cost; the last fighting ship stays.
export const shipSellPrice = (kind) => Math.round(UNITS[kind].cost * SHOP.shipSell);
export function hangarSellShip(run, kind) {
  if (run.phase !== 'hangar' || !COMBAT_KINDS.includes(kind) || !(run.fleet[kind] > 0)) return false;
  if (COMBAT_KINDS.reduce((n, k) => n + (run.fleet[k] || 0), 0) < 2) return false;
  run.fleet[kind]--; run.ore += shipSellPrice(kind); return true;
}
// The market (PER-342, MARKET): what a hangar pays for ore. The Guild gets the price of the sector (shown on the map); every mothership sells at a Market sector. 0 = no market here.
export function marketPrice(run) {
  const n = currentNode(run);
  if (!n || run.phase !== 'hangar') return 0;
  if (n.trait === 'market') return MARKET.trait;
  return motherOf(run).market ? n.price || 1 : 0;
}
export function hangarSell(run) {
  const p = marketPrice(run), n = Math.min(MARKET.sell, Math.floor(run.ore));
  if (!p || n < 1) return false;
  run.ore -= n; run.credits = (run.credits || 0) + Math.round(n * p * MARKET.rate); return true;
}
// Credits buy a ship (the Guild only, for MARKET.ship x its ore cost) or a squad of mercenaries for the next duel (anyone; 50 % more outside the Guild). At most two squads wait.
export const shipCredits = (kind) => Math.round(UNITS[kind].cost * MARKET.ship);
export const squadCost = (run) => Math.round(MARKET.squad.cost * (motherOf(run).market ? 1 : 1.5));
export function hangarBuyShip(run, kind) {
  const M = motherOf(run);
  if (run.phase !== 'hangar' || !M.market || !M.ships.includes(kind) || !COMBAT_KINDS.includes(kind) || (run.credits || 0) < shipCredits(kind)) return false;
  run.credits -= shipCredits(kind); run.fleet[kind] = (run.fleet[kind] || 0) + (kind === M.main ? M.batch || 1 : 1); return true;
}
export function hangarHire(run) {
  if (run.phase !== 'hangar' || (run.credits || 0) < squadCost(run) || (run.hired || 0) >= 2 * MARKET.squad.n) return false;
  run.credits -= squadCost(run); run.hired = (run.hired || 0) + MARKET.squad.n; return true;
}
// The Guild's plain way (one-click hangar, bots): sell the ore the plan leaves over where the price is at least `minPrice`, buy a Hauler when none is left,
// hire `squads` squads for the next duel, and turn the rest of the credits into fighters.
export function autoTrade(run, o = {}) {
  if (run.credits === undefined || run.phase !== 'hangar') return;
  const keep = o.keep ?? 0, minPrice = o.minPrice ?? 1;
  if (marketPrice(run) >= minPrice) while (run.ore > keep && hangarSell(run));
  if (!(run.fleet.hauler > 0)) hangarBuyShip(run, 'hauler');
  for (let i = 0; i < (o.squads ?? 1) && (run.hired || 0) < (o.squads ?? 1) * MARKET.squad.n; i++) if (!hangarHire(run)) break;
  while (o.fighters !== false && hangarBuyShip(run, 'fighter'));
}
// Crafting in the hangar (PER-341, CRAFT): the Scrap press, Armour plating and Overclock. Plating and Overclock are made once per run.
// Returns what is missing ('' = it can be made). Alloy that is short is not smelted on the spot here: you see what you pay.
export function hangarCraftBlocked(run, id) {
  const R = CRAFT[id];
  if (!R || R.where === 'duel' || run.scrap === undefined) return 'none';
  if (R.mods && (run.crafted || []).includes(id)) return 'made';
  if ((run.scrap || 0) < (R.scrap || 0)) return 'scrap';
  if (run.ore < (R.ore || 0)) return 'ore';
  if ((run.alloy || 0) < (R.alloy || 0) && !(id === 'press')) return 'alloy';
  return '';
}
export function hangarCraft(run, id) {
  if (run.phase !== 'hangar' || hangarCraftBlocked(run, id)) return false;
  const R = CRAFT[id];
  run.scrap -= R.scrap || 0; run.ore -= R.ore || 0;
  if (id === 'press') run.alloy = (run.alloy || 0) + R.alloy; else run.alloy -= R.alloy || 0;
  if (R.mods) run.crafted = [...(run.crafted || []), id];
  return true;
}
export function leaveHangar(run) {
  if (run.phase !== 'hangar' || !run.offerPicked || run.wish) return false;
  run.phase = 'map'; run.shop = false; run.hangarNote = ''; run.relicOffer = []; run.moduleOffer = []; return true;
}

// Autopilot for the hangar (one click): upgrade parts, merge, build. The card stays the player's choice.
export function hangarAuto(run) {
  if (run.phase !== 'hangar') return false;
  autoCraft(run);
  for (const part of ['field', 'laser', 'hull']) hangarUpgrade(run, part);
  while (hangarMerge(run)); while (hangarBuild(run));
  for (const part of ['ai']) hangarUpgrade(run, part);
  while (run.wish) { if (!answerWish(run, 'yes') && !answerWish(run, 'deal')) answerWish(run, 'no'); }
  return true;
}
// Scrapper crafting the plain way (one-click hangar, bots): Overclock, then Armour plating, the press for the alloy they need, then the press with the rest of the scrap.
export function autoCraft(run) {
  if (run.scrap === undefined || run.phase !== 'hangar') return;
  for (const id of ['overclock', 'plating']) {
    while (hangarCraftBlocked(run, id) === 'alloy' && hangarCraftBlocked(run, 'press') === '' && (run.scrap - 1) >= (CRAFT[id].scrap || 0)) hangarCraft(run, 'press');
    hangarCraft(run, id);
  }
  while (run.scrap > 0 && hangarCraft(run, 'press'));
}
// The card the game would pick for you (shown as "Suggested").
export function suggestCard(run) { return bestOffer(run); }

// A player for tests and balance runs: always the same choices.
export function runBotChoose(run, opts = {}) {
  if (run.phase === 'map') { const a = availableNodes(run); return chooseNode(run, (a.find(n => n.type === 'fight' && n.trait === 'rich') || a.find(n => n.type === 'fight') || a[0]).id); }
  if (run.phase === 'event') { const e = currentEvent(run); return eventChoose(run, Math.max(0, e.choices.findIndex(c => eventCanPay(run, c)))); }
  if (run.phase === 'hangar') {
    if (opts.relay) for (const o of run.outposts || []) setOutpost(run, o.id, 'relay');
    if (opts.ai) while (aiLevel(run) < opts.ai && hangarUpgrade(run, 'ai'));
    for (const part of ['field', 'laser', 'hull']) hangarUpgrade(run, part);
    // wishes: yes when the ore left after paying still buys a few fighters, else the cheaper deal, else no
    while (run.wish) {
      const keep = opts.keep ?? 50, left = (c) => run.ore - (c.ore || 0);
      if (opts.ai && left(wishCost(run, run.wish)) >= keep && answerWish(run, 'yes')) continue;
      if (opts.ai && left(wishCost(run, run.wish, true)) >= keep && answerWish(run, 'deal')) continue;
      answerWish(run, 'no');
    }
    while (hangarMerge(run)); while (hangarBuild(run));
    if ((run.relicOffer || []).length) takeRelic(run, 0);
    if ((run.moduleOffer || []).length) { for (let k = 0; k < run.moduleOffer.length && (run.moduleOffer || []).length; k++) if (takeModule(run, k)) break; }
    pickCard(run, bestOffer(run)); while (hangarMerge(run)); leaveHangar(run); return true;
  }
  return false;
}

// ---------- AI chip and its wishes (PER-294) ----------
export const aiLevel = (run) => (run.ship && run.ship.ai) || 0;
// What a wish costs now: every wish granted before makes the AI greedier.
export function wishCost(run, id, deal = false) {
  const w = AI_WISHES.find(x => x.id === id), base = deal ? w.dealCost : w.cost, k = 1 + AI.greed * ((run.ai || {}).granted || 0), out = {};
  for (const [r, n] of Object.entries(base)) out[r] = Math.ceil(n * (r === 'crystal' ? 1 : k * (motherOf(run).wishCost || 1))); // Mind: ore wishes 30 % cheaper
  return out;
}
const canPay = (run, c) => (c.ore || 0) <= run.ore && (c.crystal || 0) <= run.crystal;
export const wishAffordable = (run, deal = false) => !!run.wish && canPay(run, wishCost(run, run.wish, deal));
export function grantWishes(run) {
  if (run.phase !== 'hangar' || run.wishGiven || aiLevel(run) < 2) return false;
  run.wishGiven = true; run.wishLeft = AI.wishesPerHangar; nextWish(run); return true;
}
// Pick the next wish of this hangar (never the same one twice in a run).
export function nextWish(run) {
  if (run.wishLeft <= 0) { run.wish = ''; return ''; }
  const left = AI_WISHES.filter(w => !run.ai.asked.includes(w.id));
  if (!left.length) { run.wish = ''; run.wishLeft = 0; return ''; }
  const r = makeRng(run.seed * 53 + run.jump * 131 + run.ai.asked.length * 17);
  const w = r.pick(left); run.ai.asked.push(w.id); run.wishLeft--; run.wish = w.id; return w.id;
}
// choice: 'yes' (pay the price), 'deal' (half price, weaker), 'no' (the AI sulks for two sectors). Returns false when it cannot be paid.
export function answerWish(run, choice) {
  if (run.phase !== 'hangar' || !run.wish) return false;
  const w = AI_WISHES.find(x => x.id === run.wish);
  if (choice === 'no') { run.ai.refused++; run.ai.sulk = AI.sulkSectors; }
  else {
    const deal = choice === 'deal';
    if (choice !== 'yes' && !deal) return false;
    const c = wishCost(run, w.id, deal);
    if (!canPay(run, c)) return false;
    run.ore -= c.ore || 0; run.crystal -= c.crystal || 0;
    run.wishMods.push(deal ? w.deal : w.yes);
    if (deal) run.ai.deals++; else run.ai.granted++;
    run.ai.sulk = 0;
  }
  run.wish = ''; nextWish(run); return true;
}

// ---------- outpost network (PER-308) ----------
// An outpost links to the one taken in the column before it (and after it). Returns each outpost with its links and its ore per second.
export function outpostNet(run) {
  const list = run.outposts || [];
  return list.map((o, i) => {
    const links = (i > 0 ? 1 : 0) + (i < list.length - 1 ? 1 : 0), D = OUTPOST[o.type] || OUTPOST.drill;
    return { ...o, links, flow: +((D.flow + D.link * links) * (OUTPOST.trait[o.trait] || 1)).toFixed(2) };
  });
}
export function outpostFlow(run) {
  const net = outpostNet(run), sum = net.reduce((a, o) => a + o.flow, 0);
  return +(sum * (1 + OUTPOST.chainBonus * Math.max(0, net.length - 2)) * ((motherOf(run).mods || {}).outpost || 1)).toFixed(2);
}
// In the hangar the newest outposts can be switched between Drill and Relay for free.
export function setOutpost(run, id, type) {
  const o = (run.outposts || []).find(x => x.id === id);
  if (run.phase !== 'hangar' || !o || !OUTPOST[type] || !OUTPOST[type].flow || o.type === type) return false;
  o.type = type; return true;
}
