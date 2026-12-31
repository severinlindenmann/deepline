// One run (an act): galaxy map, 3 duels, hangar and a card after each, then the boss. Pure: plain data in, plain data out,
// so it can be saved as JSON after each sector. Randomness only from seeded generators, never Math.random.
import { makeRng } from './rng.js';
import { UNITS, MERGES, CARDS, TRAITS, MUTATORS, HEAT, ACT, MAPS, NODE_WEIGHTS, UNKNOWN_ODDS, WRECKFIELDS, ELITE, SHOP, DOCK, EVENTS, SECTOR_NAMES, BOSS_NAME, SHIP_PARTS, SALVAGE, sectorLevel, AI, AI_WISHES, OUTPOST, MOTHERSHIPS, COMBAT_KINDS, SMELTER, CRAFT } from './data.js';
import { isFighter } from './duel.js';

export const RUN_VERSION = 8;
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
  return r.v === RUN_VERSION ? r : null;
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
    const r = makeRng(seed * 7919 + 13), names = [...SECTOR_NAMES], traits = Object.keys(TRAITS).filter(t => t !== 'convoy' && t !== 'wreckfield'), cols = []; // the old act has no convoys or wreckfields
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
  const r = makeRng(seed * 7919 + 29), names = [...SECTOR_NAMES], traits = Object.keys(TRAITS).filter(t => t !== 'wreckfield'), cols = [];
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
  for (const col of cols) { const f = col.filter(n => n.type === 'fight'); if (f.length && w.next() < WRECKFIELDS.perColumn) f[w.int(0, f.length - 1)].trait = 'wreckfield'; }
  return cols;
}

// heat: 0 normal, 1 to 5 the Heat ladder (true = 1, the old Veteran hive); mutator: the handicap chosen for a harder run (MUTATORS id)
// mother: the mothership (MOTHERSHIPS id, PER-339); its start kit goes into the fleet, the Mind starts with its AI chip.
export function newRun(seed, rank = 1, heat = 0, mutator = '', mode = 'full', mother = 'prospector') {
  heat = Math.max(0, Math.min(HEAT.length - 1, heat === true ? 1 : heat | 0));
  if (heat < 1 || !MUTATORS[mutator]) mutator = '';
  if (!MAPS[mode]) mode = 'full';
  if (!MOTHERSHIPS[mother]) mother = 'prospector';
  const M = MOTHERSHIPS[mother], fleet = emptyFleet();
  for (const [k, n] of Object.entries(M.kit || {})) fleet[k] += n;
  return {
    v: RUN_VERSION, mode, seed, rank, hard: heat > 0, heat, mutator, mother, formation: 'wall', xpGained: 0, phase: 'map', jump: 0, nodeId: '', map: buildMap(seed, mode),
    fleet, crystal: 0, ...(M.alloy ? { alloy: 0 } : {}), ...(M.crane ? { scrap: M.scrap || 0, crafted: [] } : {}), ore: 0, salvage: 0, ship: { laser: 0, hull: 0, field: 0, ai: M.ai || 0 }, ai: { sulk: 0, granted: 0, refused: 0, deals: 0, asked: [] }, wish: '', wishLeft: 0, wishMods: [], outposts: [], cards: [], auto: { build: false, merge: false, attack: false, recall: false }, offer: [], offerPicked: true,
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
export function mergeMods(cardIds, ship = {}, extras = []) {
  const m = {};
  const addMods = (mods) => {
    for (const [k, v] of Object.entries(mods)) {
      if (['fastBuild', 'motherHp', 'odRate', 'odTime', 'dmg', 'motherDmg', 'fighterHp', 'aiMine', 'minerCargo', 'rate', 'taken'].includes(k)) m[k] = (m[k] || 1) * v;
      else if (k === 'salvage' || k === 'repair' || k === 'ai' || k === 'aiMerge') m[k] = Math.max(m[k] || 0, v);
      else m[k] = (m[k] || 0) + v;
    }
  };
  for (const id of cardIds) { const c = CARDS.find(x => x.id === id); if (c) addMods(c.mods); }
  for (const x of extras || []) addMods(x);
  for (const [part, lvl] of Object.entries(ship || {})) if (SHIP_PARTS[part]) addMods(SHIP_PARTS[part].mods[lvl] || {});
  return m;
}

// Mothership parts in the hangar: what the next level costs (null = at the top).
// Foundry (PER-340): a part is paid in alloy (SMELTER.part x the ore price); alloy in stock is used first, the Smelter makes up the rest from ore.
const oreCost = (run, part) => { const P = SHIP_PARTS[part], l = (run.ship || {})[part] || 0; return P && l < P.cost.length ? Math.round(P.cost[l] * (run.shop ? SHOP.partDiscount : 1)) : null; };
export const alloyShort = (run, need) => Math.max(0, need - (run.alloy || 0));
export const partCost = (run, part) => { if (part === 'laser' && motherOf(run).laser === 0) return null; // the Carrier has no laser to upgrade
  if (part === 'field' && (motherOf(run).mods || {}).noRepair) return null; // the Corsair has no repair field
  const c = oreCost(run, part); if (c === null) return null;
  return motherOf(run).alloy ? alloyShort(run, Math.ceil(c * SMELTER.part)) * SMELTER.ore : c; }; // what it costs in ore now
export function hangarUpgrade(run, part) {
  const c = partCost(run, part);
  if (run.phase !== 'hangar' || c === null || run.ore < c) return false;
  if (motherOf(run).alloy) { const need = Math.ceil(oreCost(run, part) * SMELTER.part), short = alloyShort(run, need); run.alloy = (run.alloy || 0) + short - need; }
  run.ore -= c; run.ship[part] = (run.ship[part] || 0) + 1;
  if (part === 'ai') grantWishes(run); // the chip reaches level 2 in this hangar: the AI starts asking at once
  return true;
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
    const left = EVENTS.filter(e => !(run.seenEvents || []).includes(e.id)), pool = left.length ? left : EVENTS;
    const e = makeRng(run.seed * 61 + n.seed).pick(pool); (run.seenEvents ||= []).push(e.id);
    run.event = e.id; run.phase = 'event'; return true;
  }
  const r = makeRng(run.seed * 67 + n.seed);
  if (n.type === 'dock') { run.fleet.fighter += DOCK.fighters; run.crystal += DOCK.crystal; enterHangar(run, [], `Repair dock: ${DOCK.fighters} new fighters and ${DOCK.crystal} crystal, free.`); }
  else { // shop
    const left = CARDS.filter(c => !run.cards.includes(c.id) && (c.rank || 1) <= (run.rank || 1)), out = [];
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
  run.phase = 'hangar'; run.offer = offer; run.offerPicked = offer.length === 0; run.shop = false; run.hangarNote = note;
  run.wishLeft = 0; run.wish = ''; run.wishGiven = false; grantWishes(run);
}

// ---------- shop and events (PER-320) ----------
export const cardPrice = (id) => { const c = CARDS.find(x => x.id === id); return c ? SHOP.price[c.rarity] || SHOP.price.common : 0; };
export function buyCard(run, i) {
  const id = run.shop && run.offer[i];
  if (!id || (run.sold || []).includes(id) || run.ore < cardPrice(id)) return false;
  run.ore -= cardPrice(id); run.cards.push(id); run.sold.push(id); return true;
}
export function buyCrystal(run) {
  if (!run.shop || (run.crystalBought || 0) >= SHOP.crystalMax || run.ore < SHOP.crystal) return false;
  run.ore -= SHOP.crystal; run.crystal++; run.crystalBought = (run.crystalBought || 0) + 1; return true;
}
export const currentEvent = (run) => EVENTS.find(e => e.id === run.event);
// A choice can be taken when you can pay what it costs (ore, ships).
export function eventCanPay(run, c) {
  const fx = c.fx || {};
  return run.ore + (fx.ore || 0) >= 0 && run.fleet.fighter + (fx.fighter || 0) >= 0 && run.fleet.heavy + (fx.heavy || 0) >= 0 && run.crystal + (fx.crystal || 0) >= 0;
}
export function eventChoose(run, i) {
  const e = currentEvent(run), c = e && e.choices[i];
  if (run.phase !== 'event' || !c || !eventCanPay(run, c)) return false;
  const fx = c.fx || {}, r = makeRng(run.seed * 73 + run.jump * 19 + i);
  run.ore += fx.ore || 0; run.crystal += fx.crystal || 0; run.fleet.fighter += fx.fighter || 0; run.fleet.heavy += fx.heavy || 0;
  if (fx.card) {
    const left = CARDS.filter(x => !run.cards.includes(x.id) && (x.rank || 1) <= (run.rank || 1) && (fx.card === 'any' || (fx.card === 'rare' ? x.rarity !== 'common' : x.rarity === 'common')));
    if (left.length) run.cards.push(r.pick(left).id);
  }
  if (fx.next) run.next = { hiveHp: ((run.next || {}).hiveHp || 0) + (fx.next.hiveHp || 0) };
  run.event = null; enterHangar(run, [], `${e.name}: ${c.text}`);
  return true;
}

// Ghost fleet (PER-295): another player's saved fleet, fetched when the run starts (run.ghost = {name, rank, fleet}).
// It guards the hive in the second duel of the act.
export const GHOST_COLUMN = 2;
export const ghostFor = (run, n) => (run.ghost && n && n.col === GHOST_COLUMN && !n.boss ? run.ghost.fleet : null);
export const cleanGhost = (g) => (g && g.fleet && ['fighter', 'heavy', 'elite'].some(k => g.fleet[k] > 0)
  ? { name: String(g.name || 'Unknown pilot').replace(/[^A-Za-z0-9 .'-]/g, '').slice(0, 20).trim() || 'Unknown pilot', rank: g.rank | 0, won: !!g.won, fleet: { fighter: Math.max(0, Math.min(12, g.fleet.fighter | 0)), heavy: Math.max(0, Math.min(12, g.fleet.heavy | 0)), elite: Math.max(0, Math.min(12, g.fleet.elite | 0)) } } : null);

// What the duel needs from the run.
export function duelSetup(run) {
  const n = currentNode(run);
  const level = sectorLevel(n, run.jump + 1, run.heat || 0);
  if (run.next && run.next.hiveHp) level.hiveHp = +(level.hiveHp * (1 + run.next.hiveHp)).toFixed(2);
  const M = motherOf(run);
  return { level, seed: n.seed, opts: { mother: run.mother || 'prospector', ...(M.alloy ? { alloy: run.alloy || 0 } : {}), ...(M.crane ? { scrap: run.scrap || 0 } : {}), auto: { ...(run.auto || {}) }, formation: run.formation || 'wall', fleet: { ...run.fleet }, crystal: run.crystal, ghost: ghostFor(run, n), mods: { ...mergeMods(run.cards, run.ship, [...run.wishMods, ...(MUTATORS[run.mutator] ? [MUTATORS[run.mutator].mods] : []), ...(M.mods ? [M.mods] : []), ...(run.crafted || []).map(id => CRAFT[id].mods)]), outFlow: outpostFlow(run), ...((run.ai || {}).sulk > 0 && (run.ship.ai || 0) >= 1 ? { aiSlow: M.sulk || AI.sulk } : {}) } } };
}

// Take the result of a finished duel into the run (call once, when the duel phase is won or lost).
export function finishDuel(run, s) {
  const st = s.player.stats, n = currentNode(run);
  run.stats.duels += s.phase === 'won' ? 1 : 0; run.stats.kills += st.kills; run.stats.lost += st.lost;
  run.stats.merged += st.merged; run.stats.time = +(run.stats.time + s.t).toFixed(1); run.stats.ore += st.ore;
  run.history.push({ node: n.id, name: n.name, won: s.phase === 'won', t: +s.t.toFixed(1), lost: st.lost, kills: st.kills });
  run.next = null;
  if (run.ai && run.ai.sulk > 0) run.ai.sulk--;
  if (s.phase !== 'won') { run.phase = 'lost'; return run; }
  const fleet = emptyFleet();
  for (const u of s.units) if (u.side === 0 && isFighter(u)) fleet[u.kind]++;
  run.salvage = (MUTATORS[run.mutator] || {}).noSalvage ? 0 : Math.round((SALVAGE.base + SALVAGE.perJump * (n.k ?? run.jump)) * (n.type === 'elite' ? ELITE.salvage : 1));
  run.auto = { ...s.player.auto }; run.formation = s.player.formation;
  run.fleet = fleet; run.crystal = s.player.crystal; run.ore = s.player.ore + run.salvage; if (s.player.alloy !== undefined) run.alloy = s.player.alloy; if (s.player.scrap !== undefined) run.scrap = s.player.scrap;
  run.outposts = run.outposts || [];
  if (!n.boss) run.outposts.push({ id: n.id, name: n.name, trait: n.trait, col: n.col, type: 'drill' });
  run.jump++;
  if (n.boss) { run.phase = 'won'; return run; }
  enterHangar(run, pickOffer(run, n.trait === 'nest' ? TRAITS.nest.cards : 3, n.type === 'elite'), n.type === 'elite' ? 'Elite guard destroyed: the first card is rare or better.' : '');
  run.offerPicked = false;
  return run;
}

export function pickOffer(run, count, elite = false) {
  const r = makeRng(run.seed * 31 + run.jump * 977);
  const left = CARDS.filter(c => !run.cards.includes(c.id) && (c.rank || 1) <= (run.rank || 1));
  const out = [];
  // an elite sector guarantees a rare card (and a chance of a legendary one)
  if (elite) { const rare = left.filter(c => c.rarity === 'rare'), leg = left.filter(c => c.rarity === 'legendary'); if (rare.length) out.push(r.pick(rare).id); if (leg.length && r.next() < 0.5) out.push(r.pick(leg).id); }
  // the first offer shows one of each rarity so the player sees what a rare or legendary is
  const byR = (rar) => left.filter(c => c.rarity === rar && !out.includes(c.id));
  if (!elite) for (const rar of ['common', 'rare', 'legendary']) { const l = byR(rar); if (l.length && out.length < count) out.push(r.pick(l).id); }
  while (out.length < count && left.some(c => !out.includes(c.id))) out.push(r.pick(left.filter(c => !out.includes(c.id))).id);
  return out;
}

export function pickCard(run, i) {
  if (run.phase !== 'hangar' || run.offerPicked || !run.offer[i]) return false;
  run.cards.push(run.offer[i]); run.offerPicked = true; return true;
}

// Foundry: a merge that costs a crystal costs SMELTER.mk3 alloy instead (made from ore on the spot when there is none in stock).
export const runMergeCost = (run, m) => (motherOf(run).alloy && m.crystal ? { crystal: 0, alloy: m.crystal * (motherOf(run).mk3 || SMELTER.mk3) } : { crystal: m.crystal, alloy: 0 });
export function hangarMergeOptions(run) {
  return MERGES.filter(m => { const c = runMergeCost(run, m); return (run.fleet[m.from] || 0) >= (m.n || 2) && run.crystal >= c.crystal && run.ore >= alloyShort(run, c.alloy) * SMELTER.ore; });
}
export function hangarMerge(run) {
  const o = hangarMergeOptions(run);
  if (run.phase !== 'hangar' || !o.length) return false;
  const m = o[o.length - 1], c = runMergeCost(run, m);
  if (c.alloy) { const short = alloyShort(run, c.alloy); run.ore -= short * SMELTER.ore; run.alloy = (run.alloy || 0) + short - c.alloy; }
  run.fleet[m.from] -= m.n || 2; run.fleet[m.to] = (run.fleet[m.to] || 0) + 1; run.crystal -= c.crystal; run.stats.merged++;
  return true;
}
// The hangar builds the mothership's main ship (Carrier: three Swarmlings for one price of three).
export const hangarBuildCost = (run) => { const M = motherOf(run); return UNITS[M.main].cost * (M.batch || 1); };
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
  run.phase = 'map'; run.shop = false; run.hangarNote = ''; return true;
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
export function suggestCard(run) {
  return run.offer.reduce((b, id, k) => (CARD_ORDER.indexOf(id) < CARD_ORDER.indexOf(run.offer[b]) ? k : b), 0);
}

// A player for tests and balance runs: always the same choices.
const CARD_ORDER = ['chain', 'plate', 'salvage', 'twin', 'charge', 'hull', 'miner', 'cache', 'vein', 'quick', 'glass', 'iron'];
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
    const i = run.offer.reduce((b, id, k) => (CARD_ORDER.indexOf(id) < CARD_ORDER.indexOf(run.offer[b]) ? k : b), 0);
    pickCard(run, i); while (hangarMerge(run)); leaveHangar(run); return true;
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
  return +(sum * (1 + OUTPOST.chainBonus * Math.max(0, net.length - 2))).toFixed(2);
}
// In the hangar the newest outposts can be switched between Drill and Relay for free.
export function setOutpost(run, id, type) {
  const o = (run.outposts || []).find(x => x.id === id);
  if (run.phase !== 'hangar' || !o || !OUTPOST[type] || !OUTPOST[type].flow || o.type === type) return false;
  o.type = type; return true;
}
