// Ghost League run (PER-417): rounds of dock (shop) then an auto fight against a ghost fleet, 10 wins crown, 4 hearts.
// Pure: plain JSON data in and out (the run is the save), dock random from (seed, round, rolls), no clock, no DOM.
import { LEAGUE, LSHIPS, LSHIP_KEYS, LSYSTEMS, LSYSTEM_KEYS, LMOTHERS, SP, LEAGUES } from './data/league.js';
import { makeRng } from './rng.js';

export const LEAGUE_VERSION = 1;
export const mix = (...xs) => { let h = 2166136261 >>> 0; for (const x of xs) { h ^= (x >>> 0) + 0x9e3779b9 + (h << 6) + (h >>> 2); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const at = (table, round) => table.reduce((v, [from, x]) => round >= from ? x : v, table[0][1]);

export const tierOpen = (round) => at(LEAGUE.tiers, round);
export const offerCount = (round) => at(LEAGUE.offers, round);
export const slotCount = (round, mother) => (round >= LEAGUE.slots7From ? LEAGUE.slots + 1 : LEAGUE.slots) + (round >= ((LMOTHERS[mother] || {}).slotsFrom || 0) ? (LMOTHERS[mother] || {}).slots || 0 : 0);
export const shipsIn = (run) => run.line.filter(Boolean);
export const sellPrice = (ship) => LEAGUE.sellBack[ship.mk] || 1;
export const leagueName = (wins) => LEAGUES.reduce((v, [w, n]) => wins >= w ? n : v, LEAGUES[0][1]);
const sys = (run, key) => run.systems.includes(key);

export function newRun(seed, mother = 'prospector', opts = {}) {
  const run = { v: LEAGUE_VERSION, seed: seed >>> 0, mother: LMOTHERS[mother] ? mother : 'prospector', round: 0, wins: 0, hearts: LEAGUE.hearts, ore: 0, bonus: 0,
    line: [], dock: [], frozen: false, rolls: 0, freeRolls: 0, sysOffer: null, systems: [], pick: null, streak: 0, lossStreak: 0,
    phase: 'dock', history: [], met: [], stats: { bought: 0, merged: 0, rerolls: 0, sold: 0 }, tutorial: !!opts.tutorial, last: null };
  openRound(run);
  return run;
}

// Ore for the round: 10, mothership, systems, Miners in the line, and what the last fight left (salvage, bounty).
export function oreFor(run) { const p = oreParts(run); return p.reduce((a, x) => a + x.n, 0); }
// where this round's ore comes from, for the dock line "Ore: 10 + 2 Miners + 1 Prospector" (veteran: Miner did nothing visible)
export function oreParts(run) {
  const parts = [{ what: 'base', n: LEAGUE.ore }], add = (what, n) => { if (n) { const p = parts.find(x => x.what === what); if (p) p.n += n; else parts.push({ what, n }); } };
  add(LMOTHERS[run.mother].name, LMOTHERS[run.mother].ore || 0); add('comeback', run.bonus);
  for (const k of run.systems) { const e = LSYSTEMS[k].eco; if (e && e.ore) add(LSYSTEMS[k].name, e.ore); }
  const deep = sys(run, 'deepcore') ? 1 : 0;
  for (const s of shipsIn(run)) if (LSHIPS[s.k].sp === 'ore') add('Miners', SP.ore * s.mk + deep);
  return parts;
}

function rollDock(run) {
  const rng = makeRng(mix(run.seed, run.round, run.rolls, 1)), top = tierOpen(run.round), n = offerCount(run.round);
  const pool = LSHIP_KEYS.filter(k => LSHIPS[k].tier <= top), w = pool.map(k => LEAGUE.tierWeight[LSHIPS[k].tier]), sum = w.reduce((a, b) => a + b, 0);
  const one = () => { let r = rng.next() * sum; for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r < 0) return pool[i]; } return pool[pool.length - 1]; };
  run.dock = Array.from({ length: n }, () => ({ k: one() }));
  // comeback: after 2 losses in a row one ship of the top open tier (research rule 4)
  if (run.lossStreak >= LEAGUE.comeback && run.rolls === 0) { const topKinds = pool.filter(k => LSHIPS[k].tier === top); run.dock[0] = { k: rng.pick(topKinds), comeback: true }; }
  if (run.round >= LEAGUE.sysFrom) { const free = LSYSTEM_KEYS.filter(k => !run.systems.includes(k)); run.sysOffer = free.length ? rng.pick(free) : null; } else run.sysOffer = null;
}

export function openRound(run) {
  run.round++; run.rolls = 0; run.phase = 'dock'; run.last = null;
  const n = slotCount(run.round, run.mother); while (run.line.length < n) run.line.push(null);
  const kept = Math.min(LEAGUE.keep, Math.max(0, run.round > 1 ? run.ore : 0)); run.kept = kept; // the hold keeps a little unspent ore
  run.ore = oreFor(run) + kept; run.bonus = 0;
  run.freeRolls = sys(run, 'broker') ? 1 : 0;
  if (run.frozen && run.dock.length) { run.frozen = false; const keep = run.dock.filter(Boolean); const want = offerCount(run.round); rollDock(run); run.dock = [...keep, ...run.dock].slice(0, Math.max(want, keep.length)); }
  else rollDock(run);
}

const stackable = (a, k) => a && a.k === k && a.mk < 3;
function addCopy(run, slot, copies) {
  const s = run.line[slot]; s.n += copies; let merged = false;
  while (s.mk < 3 && s.n >= LEAGUE.need[s.mk]) { s.n -= LEAGUE.need[s.mk]; s.mk++; merged = true; }
  if (s.mk >= 3) s.n = Math.min(s.n, 3);
  if (merged) {
    run.stats.merged++; run.last = { type: 'merge', slot, mk: s.mk, k: s.k };
    { // a merge always offers a pick; with full slots you swap one out (Severin persona: full systems stalled the snowball)
      const rng = makeRng(mix(run.seed, run.round, run.stats.merged, 7)), free = LSYSTEM_KEYS.filter(k => !run.systems.includes(k));
      const fit = free.filter(k => (LSYSTEMS[k].kind || []).includes(s.k)); // one for the ship you just merged, if there is one
      const a = fit.length && rng.next() < LEAGUE.fitPick ? rng.pick(fit) : rng.pick(free), b = rng.pick(free.filter(k => k !== a && !LSYSTEMS[k].kind)) || rng.pick(free.filter(k => k !== a)); run.pick = [a, b].filter(Boolean); // one that fits the merged ship, one for every ship
    }
  }
  return merged;
}
// Where a bought ship of kind k goes by itself: onto the same kind first (merge), then the first empty slot.
export function autoSlot(run, k) {
  const same = run.line.findIndex(s => stackable(s, k));
  return same >= 0 ? same : run.line.findIndex(s => !s);
}
export const canBuy = (run, i, slot) => {
  const o = run.dock[i]; if (!o || run.phase !== 'dock' || run.ore < LEAGUE.shipCost) return false;
  if (slot == null) slot = autoSlot(run, o.k);
  return slot >= 0 && slot < run.line.length && (!run.line[slot] || stackable(run.line[slot], o.k));
};

// Every change to a run goes through here; returns true when it did something.
export function leagueCmd(run, c) {
  if (run.phase !== 'dock' || !c) return false;
  if (run.pick && c.t !== 'pick') return false; // a free system pick waits for an answer first
  switch (c.t) {
    case 'buy': {
      const o = run.dock[c.i]; let slot = c.slot == null ? autoSlot(run, o && o.k) : c.slot;
      if (!canBuy(run, c.i, slot)) return false;
      run.ore -= LEAGUE.shipCost; run.dock[c.i] = null; run.stats.bought++; run.last = { type: 'buy', slot, k: o.k };
      if (run.line[slot]) addCopy(run, slot, 1); else run.line[slot] = { k: o.k, mk: 1, n: 0 };
      return true;
    }
    case 'sell': {
      const s = run.line[c.slot]; if (!s) return false;
      run.ore += sellPrice(s); run.line[c.slot] = null; run.stats.sold++; run.last = { type: 'sell', slot: c.slot, k: s.k };
      return true;
    }
    case 'move': {
      const { a, b } = c; if (a === b || a < 0 || b < 0 || a >= run.line.length || b >= run.line.length || !run.line[a]) return false;
      const A = run.line[a], B = run.line[b];
      if (B && A.k === B.k && A.mk === B.mk && A.mk < 3) { run.line[a] = null; addCopy(run, b, 1 + A.n + (A.mk - 1) * LEAGUE.need[1]); return true; }
      run.line[a] = B; run.line[b] = A; run.last = { type: 'move', a, b };
      return true;
    }
    case 'reroll': {
      const free = run.freeRolls > 0; if (!free && run.ore < LEAGUE.reroll) return false;
      if (free) run.freeRolls--; else run.ore -= LEAGUE.reroll;
      run.rolls++; run.frozen = false; run.stats.rerolls++; rollDock(run); run.last = { type: 'reroll' };
      return true;
    }
    case 'freeze': run.frozen = !run.frozen; return true;
    case 'sys': {
      if (!run.sysOffer || run.ore < LEAGUE.sysCost || run.systems.length >= LEAGUE.sysSlots) return false;
      run.ore -= LEAGUE.sysCost; run.systems.push(run.sysOffer); run.last = { type: 'sys', k: run.sysOffer }; if (run.sysOffer === 'broker') run.freeRolls = 1; run.sysOffer = null;
      return true;
    }
    case 'pick': {
      if (!run.pick) return false;
      const k = run.pick[c.i], full = run.systems.length >= LEAGUE.sysSlots;
      if (k && full && !(c.drop >= 0 && c.drop < run.systems.length)) return false; // full: say which one goes
      if (k) { if (full) run.systems.splice(c.drop, 1); run.systems.push(k); run.last = { type: 'sys', k, free: true }; if (k === 'broker') run.freeRolls = 1; }
      run.pick = null; if (run.sysOffer && run.systems.includes(run.sysOffer)) run.sysOffer = null;
      return true;
    }
    case 'drop': { // take a system out to make room
      if (c.i < 0 || c.i >= run.systems.length) return false;
      run.systems.splice(c.i, 1); return true;
    }
  }
  return false;
}

// The fleet that fights: compacted line (index 0 = front), systems, mothership.
export const fleetOf = (run, name = 'You') => ({ name, mother: run.mother, line: run.line.filter(Boolean).map(s => ({ ...s })), systems: [...run.systems] });
export const ghostEntry = (run, name, who = 'you') => ({ round: run.round, wins: run.wins, hearts: run.hearts, who, name, fleet: fleetOf(run, name) });

// The result of the round's fight: a win, a loss (a heart) or a draw, then the next round opens (or the run ends).
export function finishRound(run, res) {
  if (run.phase !== 'dock') return false;
  const won = res.phase === 'won', lost = res.phase === 'lost';
  if (won) { run.wins++; run.streak++; run.lossStreak = 0; if (sys(run, 'bounty')) run.bonus += LSYSTEMS.bounty.eco.winOre; }
  else if (lost) { run.hearts--; run.streak = 0; run.lossStreak++; }
  else { run.streak = 0; }
  if (sys(run, 'salvage')) run.bonus += Math.floor((res.lost || 0) / LSYSTEMS.salvage.eco.salvage);
  run.history.push({ round: run.round, result: res.phase, ghost: res.ghost || '', who: res.who || 'bot', why: res.why || '', t: res.t || 0 });
  if (res.ghostId) run.met.push(res.ghostId);
  if (run.wins >= LEAGUE.wins) { run.phase = 'won'; return true; }
  if (run.hearts <= 0) { run.phase = 'lost'; return true; }
  openRound(run);
  return true;
}
export const runOver = (run) => run.phase === 'won' || run.phase === 'lost';

export function migrateLeague(r) {
  if (!r || typeof r !== 'object' || r.v !== LEAGUE_VERSION || !Array.isArray(r.line) || !LMOTHERS[r.mother]) return null;
  r.line = r.line.map(s => (s && LSHIPS[s.k] ? { k: s.k, mk: Math.min(3, Math.max(1, s.mk | 0)), n: Math.max(0, s.n | 0) } : null));
  r.systems = (r.systems || []).filter(k => LSYSTEMS[k]);
  return r;
}

// Matching a ghost (research rule 5): same round and the same wins first, then +/-1 win; never the same one twice in a run.
export function pickGhost(run, pool = []) {
  const ok = pool.filter(g => g && g.fleet && g.round === run.round && !run.met.includes(g.id) && g.fleet.line && g.fleet.line.length);
  const exact = ok.filter(g => g.wins === run.wins), near = ok.filter(g => Math.abs(g.wins - run.wins) <= 1);
  const list = exact.length ? exact : near;
  if (!list.length) return null;
  return list[mix(run.seed, run.round, 3) % list.length];
}
