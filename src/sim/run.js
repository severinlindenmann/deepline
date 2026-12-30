// One run (an act): galaxy map, 3 duels, hangar and a card after each, then the boss. Pure: plain data in, plain data out,
// so it can be saved as JSON after each sector. Randomness only from seeded generators, never Math.random.
import { makeRng } from './rng.js';
import { UNITS, MERGES, CARDS, TRAITS, MUTATORS, HEAT, ACT, SECTOR_NAMES, BOSS_NAME, SHIP_PARTS, SALVAGE, sectorLevel, AI, AI_WISHES, OUTPOST } from './data.js';
import { isFighter } from './duel.js';

export const RUN_VERSION = 6;
// Older saves are brought up to date instead of being thrown away.
export function migrateRun(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.v === 1) { r.ship = { laser: 0, hull: 0, field: 0 }; r.v = 2; }
  if (r.v === 2) { r.formation = 'wall'; r.rank = 1; r.hard = false; r.xpGained = 0; r.v = 3; }
  if (r.v === 3) { r.ai = { sulk: 0, granted: 0, refused: 0, deals: 0, asked: [] }; r.wish = ''; r.wishLeft = 0; r.wishMods = []; r.v = 4; }
  if (r.v === 4) { r.outposts = []; r.v = 5; }
  if (r.v === 5) { r.heat = r.hard ? 1 : 0; r.mutator = ''; r.v = 6; }
  return r.v === RUN_VERSION ? r : null;
}
const FLEET_KINDS = ['fighter', 'heavy', 'elite'];

// heat: 0 normal, 1 to 5 the Heat ladder (true = 1, the old Veteran hive); mutator: the handicap chosen for a harder run (MUTATORS id)
export function newRun(seed, rank = 1, heat = 0, mutator = '') {
  heat = Math.max(0, Math.min(HEAT.length - 1, heat === true ? 1 : heat | 0));
  if (heat < 1 || !MUTATORS[mutator]) mutator = '';
  const r = makeRng(seed * 7919 + 13);
  const names = [...SECTOR_NAMES];
  const traits = Object.keys(TRAITS);
  const cols = [];
  for (let c = 1; c <= ACT.duels; c++) {
    const pool = [...traits], col = [];
    for (let i = 0; i < ACT.perColumn; i++) {
      const trait = pool.splice(r.int(0, pool.length - 1), 1)[0];
      const name = names.splice(r.int(0, names.length - 1), 1)[0];
      col.push({ id: `c${c}n${i}`, col: c, idx: i, name, trait, seed: seed * 101 + c * 17 + i * 5 });
    }
    cols.push(col);
  }
  cols.push([{ id: `c${ACT.duels + 1}n0`, col: ACT.duels + 1, idx: 0, name: BOSS_NAME, trait: null, boss: true, seed: seed * 101 + 99 }]);
  return {
    v: RUN_VERSION, seed, rank, hard: heat > 0, heat, mutator, formation: 'wall', xpGained: 0, phase: 'map', jump: 0, nodeId: '', map: cols,
    fleet: { fighter: 0, heavy: 0, elite: 0 }, crystal: 0, ore: 0, salvage: 0, ship: { laser: 0, hull: 0, field: 0, ai: 0 }, ai: { sulk: 0, granted: 0, refused: 0, deals: 0, asked: [] }, wish: '', wishLeft: 0, wishMods: [], outposts: [], cards: [], auto: { build: false, merge: false, attack: false, recall: false }, offer: [], offerPicked: true,
    stats: { duels: 0, kills: 0, lost: 0, merged: 0, time: 0, ore: 0 }, history: [],
  };
}

export const nodeById = (run, id) => run.map.flat().find(n => n.id === id);
export const currentNode = (run) => nodeById(run, run.nodeId);
export const availableNodes = (run) => (run.phase === 'map' ? run.map[run.jump] || [] : []);
export const totalJumps = () => ACT.duels + 1;
// How far the hive has spread over the map: one column per jump. Columns up to this are lost.
export const hiveColumn = (run) => run.jump;
export const pressure = (run) => Math.round(run.jump / totalJumps() * 100);

// Cards and mothership parts as one set of duel modifiers.
export function mergeMods(cardIds, ship = {}, extras = []) {
  const m = {};
  const addMods = (mods) => {
    for (const [k, v] of Object.entries(mods)) {
      if (['fastBuild', 'motherHp', 'odRate', 'odTime', 'dmg', 'motherDmg', 'fighterHp', 'aiMine'].includes(k)) m[k] = (m[k] || 1) * v;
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
export const partCost = (run, part) => { const P = SHIP_PARTS[part], l = (run.ship || {})[part] || 0; return P && l < P.cost.length ? P.cost[l] : null; };
export function hangarUpgrade(run, part) {
  const c = partCost(run, part);
  if (run.phase !== 'hangar' || c === null || run.ore < c) return false;
  run.ore -= c; run.ship[part] = (run.ship[part] || 0) + 1;
  if (part === 'ai') grantWishes(run); // the chip reaches level 2 in this hangar: the AI starts asking at once
  return true;
}

export function chooseNode(run, id) {
  const n = availableNodes(run).find(x => x.id === id);
  if (!n) return false;
  run.nodeId = id; run.phase = 'duel';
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
  return { level: sectorLevel(n, run.jump + 1, run.heat || 0), seed: n.seed, opts: { auto: { ...(run.auto || {}) }, formation: run.formation || 'wall', fleet: { ...run.fleet }, crystal: run.crystal, ghost: ghostFor(run, n), mods: { ...mergeMods(run.cards, run.ship, [...run.wishMods, ...(MUTATORS[run.mutator] ? [MUTATORS[run.mutator].mods] : [])]), outFlow: outpostFlow(run), ...((run.ai || {}).sulk > 0 && (run.ship.ai || 0) >= 1 ? { aiSlow: AI.sulk } : {}) } } };
}

// Take the result of a finished duel into the run (call once, when the duel phase is won or lost).
export function finishDuel(run, s) {
  const st = s.player.stats, n = currentNode(run);
  run.stats.duels += s.phase === 'won' ? 1 : 0; run.stats.kills += st.kills; run.stats.lost += st.lost;
  run.stats.merged += st.merged; run.stats.time = +(run.stats.time + s.t).toFixed(1); run.stats.ore += st.ore;
  run.history.push({ node: n.id, name: n.name, won: s.phase === 'won', t: +s.t.toFixed(1), lost: st.lost, kills: st.kills });
  if (run.ai && run.ai.sulk > 0) run.ai.sulk--;
  if (s.phase !== 'won') { run.phase = 'lost'; return run; }
  const fleet = { fighter: 0, heavy: 0, elite: 0 };
  for (const u of s.units) if (u.side === 0 && isFighter(u)) fleet[u.kind]++;
  run.salvage = (MUTATORS[run.mutator] || {}).noSalvage ? 0 : SALVAGE.base + SALVAGE.perJump * run.jump;
  run.auto = { ...s.player.auto }; run.formation = s.player.formation;
  run.fleet = fleet; run.crystal = s.player.crystal; run.ore = s.player.ore + run.salvage;
  run.outposts = run.outposts || [];
  if (!n.boss) run.outposts.push({ id: n.id, name: n.name, trait: n.trait, col: n.col, type: 'drill' });
  run.jump++;
  if (n.boss) { run.phase = 'won'; return run; }
  run.phase = 'hangar';
  run.offer = pickOffer(run, n.trait === 'nest' ? TRAITS.nest.cards : 3);
  run.offerPicked = false;
  run.wishLeft = 0; run.wish = ''; run.wishGiven = false;
  grantWishes(run);
  return run;
}

export function pickOffer(run, count) {
  const r = makeRng(run.seed * 31 + run.jump * 977);
  const left = CARDS.filter(c => !run.cards.includes(c.id) && (c.rank || 1) <= (run.rank || 1));
  const out = [];
  // the first offer shows one of each rarity so the player sees what a rare or legendary is
  const byR = (rar) => left.filter(c => c.rarity === rar && !out.includes(c.id));
  for (const rar of ['common', 'rare', 'legendary']) { const l = byR(rar); if (l.length && out.length < count) out.push(r.pick(l).id); }
  while (out.length < count && left.some(c => !out.includes(c.id))) out.push(r.pick(left.filter(c => !out.includes(c.id))).id);
  return out;
}

export function pickCard(run, i) {
  if (run.phase !== 'hangar' || run.offerPicked || !run.offer[i]) return false;
  run.cards.push(run.offer[i]); run.offerPicked = true; return true;
}

export function hangarMergeOptions(run) {
  return MERGES.filter(m => run.fleet[m.from] >= 2 && run.crystal >= m.crystal);
}
export function hangarMerge(run) {
  const o = hangarMergeOptions(run);
  if (run.phase !== 'hangar' || !o.length) return false;
  const m = o[o.length - 1];
  run.fleet[m.from] -= 2; run.fleet[m.to]++; run.crystal -= m.crystal; run.stats.merged++;
  return true;
}
export function hangarBuild(run) {
  if (run.phase !== 'hangar' || run.ore < UNITS.fighter.cost) return false;
  run.ore -= UNITS.fighter.cost; run.fleet.fighter++; return true;
}
export function leaveHangar(run) {
  if (run.phase !== 'hangar' || !run.offerPicked || run.wish) return false;
  run.phase = 'map'; return true;
}

// Autopilot for the hangar (one click): upgrade parts, merge, build. The card stays the player's choice.
export function hangarAuto(run) {
  if (run.phase !== 'hangar') return false;
  for (const part of ['field', 'laser', 'hull']) hangarUpgrade(run, part);
  while (hangarMerge(run)); while (hangarBuild(run));
  for (const part of ['ai']) hangarUpgrade(run, part);
  while (run.wish) { if (!answerWish(run, 'yes') && !answerWish(run, 'deal')) answerWish(run, 'no'); }
  return true;
}
// The card the game would pick for you (shown as "Suggested").
export function suggestCard(run) {
  return run.offer.reduce((b, id, k) => (CARD_ORDER.indexOf(id) < CARD_ORDER.indexOf(run.offer[b]) ? k : b), 0);
}

// A player for tests and balance runs: always the same choices.
const CARD_ORDER = ['chain', 'plate', 'salvage', 'twin', 'charge', 'hull', 'miner', 'cache', 'vein', 'quick', 'glass', 'iron'];
export function runBotChoose(run, opts = {}) {
  if (run.phase === 'map') { const a = availableNodes(run); return chooseNode(run, (a.find(n => n.trait === 'rich') || a[0]).id); }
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
  for (const [r, n] of Object.entries(base)) out[r] = Math.ceil(n * (r === 'crystal' ? 1 : k));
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
