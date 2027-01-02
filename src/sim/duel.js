// Rival duel simulation. Pure: no DOM, no drawing, no Math.random, no Date.
// The same level, seed and command log always give the same result.
import { makeRng } from './rng.js';
import { sin, cos, atan2, hypot } from './dmath.js';
import { autoThink, AUTO_KEYS } from './auto.js';
import { aiThink } from './ai.js';
import { minerThink } from './miners.js';
import { setFormation, setStance, stanceTarget, stanceOf, breakOff } from './stance.js';
import { mkOf, branchOf, branchFits, pickMerge, branchStep, wardTaken, branchSplit, arcJumps } from './branch.js';
import { AUTO_PLANS, MODULE_FX, UNITS, MERGES, AUTO, OVERDRIVE, LEVELS, WORLD, COMBAT, REPAIR, REPAIR_DRONE, RALLY, FORMATIONS, ELITES, VARIANTS, BOSS, AI, ECON, FIELD_UPGRADES, FIELD_STEP, WAVE_MAX, COMBAT_KINDS, TIER, MOTHERSHIPS, PLUNDER, SMELTER, CONVOY, BOUNTY, WRECKS, MINES, CRAFT, HAUL, BRANCHES } from './data.js';

export const DT = 1 / 60;
const FIGHTERS = COMBAT_KINDS; // every own ship that fights (fighter line and the faction roster, PER-339)
// The mothership of a duel (PER-339). A duel without one (title demo, tests) is a Prospector.
export const shipOf = (s) => MOTHERSHIPS[s.mother] || MOTHERSHIPS.prospector;
// May this mothership build that kind? Miners always.
export const canBuild = (s, kind) => kind === 'miner' || shipOf(s).ships.includes(kind);
// How many ships one build order makes (the Carrier builds Swarmlings in threes).
export const batchOf = (s, kind) => (kind === shipOf(s).main && shipOf(s).batch) || 1;

// `level` is a level number or a level object (sectorLevel). `opts` carries a run into the duel:
// { fleet: {fighter, heavy, elite}, crystal, mods } (see mergeMods in run.js). Without opts it is plain level 1.
export function createDuel(level = 1, seed, opts = {}) {
  const L = typeof level === 'object' ? level : LEVELS[level];
  const mods = opts.mods || {}, fleet = opts.fleet || {};
  const M = MOTHERSHIPS[opts.mother] || null;
  const s = {
    level: L, seed: seed ?? L.seed, rng: makeRng(seed ?? L.seed), mods, ...(M ? { mother: opts.mother } : {}),
    t: 0, tick: 0, phase: 'play', nextId: 1,
    autoLock: !!opts.autoLock && !(mods.autopilot), // run by a player: the autopilot card must be earned first
    units: [], rocks: [], shots: [], events: [], log: [], rdrones: [],
    tally: { miners: 0, od: 0 }, // counters for sector bounties (PER-321); not part of hash(), so old replays keep their fingerprint
    ...(opts.bounty ? { bounty: { id: opts.bounty, on: false } } : {}), // the sector's bounty offer: taken with the 'bounty' command
    player: {
      ore: Math.max(0, L.start.ore + (mods.ore || 0) + (L.startOre || 0)), crystal: L.start.crystal + (opts.crystal || 0) + (mods.crystal || 0), queue: [],
      order: { x: L.mother.x + 70, y: L.mother.y, targetId: 0, mode: 'move' },
      overdrive: Math.min(OVERDRIVE.max, OVERDRIVE.max * (mods.odStart || 0)), odLeft: 0, odTotal: OVERDRIVE.time * (mods.odTime || 1), recall: false, formation: FORMATIONS[opts.formation] ? opts.formation : 'wall', branch: opts.branch || 'swarmer', autoMode: '', auto: { build: false, merge: false, attack: false, recall: false, ...(opts.auto || {}) }, plan: AUTO_PLANS[opts.plan] ? opts.plan : 'balanced', autoNext: 0, manualUntil: 0, autoAttacking: false, // recall: miners stay home in the repair field
      stats: { built: 0, merged: 0, kills: 0, lost: 0, ore: 0, crystal: 0 },
      ...(M && M.alloy ? { alloy: opts.alloy || 0 } : {}),
      ...(M && M.crane ? { scrap: opts.scrap || 0, craneT: WRECKS.crane } : {}), // Scrapper (PER-341): scrap and the crane's clock
    },
    hive: { ore: L.hive.ore, spawnT: 2, waveT: L.hive.firstWave, waveSize: L.hive.waveStart, waves: 0, enraged: false,
      ...(L.hive.raid ? { raidT: L.hive.raid.first } : {}), ...(L.convoy ? { convoyT: L.convoy.first, convoys: 0 } : {}), ...(L.boss ? { phase: 1, shieldIn: BOSS.shield.first, shieldUp: 0, regrow: [], regrowLast: 0 } : {}) },
  };
  s.evo = { ...(opts.evo || {}) }; // PER-322: what a Mk III becomes in this run (evoMap in branch.js)
  makeField(s);
  if (mods.wrecks || L.wrecks) s.wrecks = []; // PER-341: wrecks only where something makes or holds them, so other duels keep their fingerprint
  if (L.wrecks) oldWrecks(s, L.wrecks);
  const mo = add(s, 'mother', 0, L.mother.x, L.mother.y);
  if (M && M.hp) mo.hp = mo.maxhp = M.hp;
  if (M && M.dome) { s.player.dome = M.dome.hp; s.player.domeMax = M.dome.hp; s.player.domeHit = -99; }
  if (mods.haul) { s.cache = { x: L.mother.x + HAUL.dx, y: L.mother.y + HAUL.dy }; s.player.cache = Math.round(HAUL.cap * HAUL.start); } // Guild (PER-342): outposts fill a cache, Haulers carry it home
  if (M && M.turrets) mo.tcd = Array.from({ length: M.turrets }, (_, i) => 0.2 + i * 0.15);
  if (mods.motherHp) mo.hp = mo.maxhp = Math.round(mo.maxhp * mods.motherHp);
  const co = add(s, 'core', 1, L.core.x, L.core.y);
  if (L.coreHp) co.hp = co.maxhp = L.coreHp;
  for (const p of L.spines) add(s, 'spine', 1, p.x, p.y);
  for (const p of L.mortars || []) add(s, 'mortar', 1, p.x, p.y);
  for (let i = 0; i < L.start.miners + (mods.miners || 0); i++) add(s, 'miner', 0, L.mother.x + 18, L.mother.y - 10 + i * 20);
  const roster = [];
  for (const k of FIGHTERS) for (let i = 0; i < (k === 'fighter' ? L.start.fighters + (mods.fighters || 0) : 0) + (fleet[k] || 0) + (k === 'merc' ? opts.hired || 0 : 0); i++) roster.push(k); // PER-342: hired squads
  roster.forEach((k, i) => add(s, s.evo[k] || k, 0, L.mother.x + 30 + (i % 4) * 9, L.mother.y - 30 + Math.floor(i / 4) * 10 + (i % 4) * 4));
  // ghost fleet (PER-295): another player's saved fleet guards the hive as a rival
  const gh = opts.ghost; if (gh) { let gi = 0; for (const k of ['fighter', 'heavy', 'elite']) for (let i = 0; i < Math.min(12, gh[k] || 0); i++, gi++) { const g = add(s, k, 1, L.core.x - 40 - (gi % 3) * 10, L.core.y - 40 + gi * 8); g.ghost = true; } }
  for (let i = 0; i < L.hive.harvesters; i++) add(s, 'harvester', 1, L.core.x - 24, L.core.y - 30 + i * 30);
  for (let i = 0; i < (L.hive.garrison || 0); i++) spawnDrone(s, co);
  return s;
}

function makeField(s) {
  const f = s.level.field, r = s.rng;
  let tries = 0;
  while (s.rocks.length < f.rocks && tries++ < 2000) {
    const x = r.range(f.x0, f.x1), y = r.range(f.y0, f.y1), rad = r.range(6, 14);
    if (s.rocks.some(o => hypot(o.x - x, o.y - y) < o.r + rad + 10)) continue;
    s.rocks.push({ id: s.nextId++, x, y, r: rad, ore: Math.round(rad * 7), max: Math.round(rad * 7), kind: 'ore', look: r.int(0, 1e6) });
  }
  tries = 0; let c = 0;
  while (c < f.crystals + (s.mods.crystalRocks || 0) && tries++ < 2000) {
    const x = r.range(290, 350), y = r.range(f.y0 + 20, f.y1 - 20), rad = r.range(7, 9);
    if (s.rocks.some(o => hypot(o.x - x, o.y - y) < o.r + rad + 12)) continue;
    s.rocks.push({ id: s.nextId++, x, y, r: rad, ore: 2, max: 2, kind: 'crystal', look: r.int(0, 1e6) }); c++;
  }
}

// Wreckfield (PER-341): wrecks of an old battle across the middle of the field; they never rust away.
function oldWrecks(s, W) {
  for (let i = 0; i < W.n; i++) s.wrecks.push({ id: s.nextId++, x: s.rng.range(W.x0, W.x1), y: s.rng.range(40, 320), scrap: W.scrap, until: 1e9, kind: 'old' });
}
// A ship that dies leaves a wreck (Scrapper); the oldest goes when there are too many.
function leaveWreck(s, u) {
  if (!s.wrecks || !s.mods.wrecks || u.kind === 'mother' || u.kind === 'core' || UNITS[u.kind].life || u.arrived || u.v === 'mite' || u.temp) return; // temp: split pieces and Matron ships (PER-322)
  s.wrecks.push({ id: s.nextId++, x: u.x, y: u.y, scrap: WRECKS.scrap[u.kind] || (u.side === 0 && WRECKS.scrap[['', '', 'heavy', 'elite'][mkOf(u.kind)]]) || WRECKS.base, until: s.t + WRECKS.life, kind: u.kind, side: u.side });
  if (s.wrecks.length > WRECKS.max) s.wrecks.shift();
}
// Scrap in (crane, Salvager): counted in the stats.
function gainScrap(s, n, x, y, from) {
  s.player.scrap += n; s.player.stats.scrap = (s.player.stats.scrap || 0) + n;
  ev(s, { type: 'scrap', x, y, n, from });
}

function add(s, kind, side, x, y) {
  const d = UNITS[kind];
  const u = { id: s.nextId++, kind, side, x, y, vx: 0, vy: 0, hp: d.hp, maxhp: d.hp, shield: d.shield || 0,
    cd: s.rng.range(0, 0.4), target: 0, state: 'seek', cargo: 0, cargoKind: 'ore', rockId: 0, mineT: 0,
    face: side === 0 ? 1 : -1, aimT: 0, lock: 0, elite: 0, fx: 0, fy: 0, flash: 0, wave: false, born: s.t, slot: s.rng.next() * Math.PI * 2 };
  if (UNITS[kind].spawn) u.spawnT = UNITS[kind].spawn.every; // PER-322: Swarm Matron
  if (UNITS[kind].ward) s.wards = true; // a Warden is in the duel: hurt() looks for it
  if (side === 1 && s.level.hiveHp && kind !== 'core') u.hp = u.maxhp = Math.round(u.maxhp * s.level.hiveHp * (s.bounty && s.bounty.on ? 1 + BOUNTY.hiveHp : 1));
  if (side === 0 && FIGHTERS.includes(kind) && s.mods.fighterHp) u.hp = u.maxhp = Math.round(u.maxhp * s.mods.fighterHp);
  if (side === 0 && FIGHTERS.includes(kind) && s.mods.shieldStart) u.shield += s.mods.shieldStart; // Ablative shields (PER-323): soaks the first hits, no refill
  s.units.push(u);
  return u;
}

const byId = (s, id) => s.units.find(u => u.id === id);
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
const ev = (s, e) => { e.t = s.t; s.events.push(e); };
export const isFighter = (u) => FIGHTERS.includes(u.kind);

// ---------- commands (the only way the player changes the game) ----------
export function command(s, cmd) {
  if (s.phase !== 'play') return false;
  const ok = applyCmd(s, cmd);
  if (ok) s.log.push({ tick: s.tick, ...cmd });
  return ok;
}

function applyCmd(s, c) {
  const P = s.player, mother = s.units.find(u => u.kind === 'mother');
  if (s.mods.lean && LEAN_OFF.includes(c.type)) return false; // PER-418: the lean game has no formations, stances, autopilot, field upgrades, bounties or crafting
  if (c.type === 'build') {
    const d = UNITS[c.kind], cost = buildCost(s, c.kind);
    if (!d || !d.cost || !canBuild(s, c.kind) || P.ore < cost || P.crystal < (d.crystal || 0) || P.queue.length >= 5) return false;
    const n = batchOf(s, c.kind), bt = d.build * n * (c.kind !== 'miner' && s.mods.fastBuild ? s.mods.fastBuild : 1);
    P.ore -= cost; P.crystal -= d.crystal || 0; P.queue.push({ kind: c.kind, left: bt, total: bt, ...(n > 1 ? { n } : {}) });
    return true;
  }
  if (c.type === 'merge') return doMerge(s, c.branch);
  if (c.type === 'branch') { if (!BRANCHES[c.branch] || P.branch === c.branch) return false; P.branch = c.branch; return true; } // the Mk II two Mk I merge into
  if (c.type === 'smelt') return smelt(s); // Foundry: ore to alloy
  if (c.type === 'craft') return craft(s, c.id); // Scrapper: scrap press, wreck rebuild (PER-341)
  if (c.type === 'order') {
    // Mind (PER-339): your own orders arrive late; the autopilot and the AI are on time. Logged now, carried out in step().
    if (s.mods.orderDelay && !c.auto && !c.late) { (P.late ||= []).push({ at: s.t + s.mods.orderDelay, c: { ...c, late: true } }); ev(s, { type: 'order', x: c.x, y: c.y, attack: false, late: true }); return true; }
    const hit = s.units.filter(u => u.side === 1 && dist(u, c) < UNITS[u.kind].radius + 10).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const same = !hit && P.order.mode === 'move' && hypot(P.order.x - c.x, P.order.y - c.y) < 25; // the same spot again is no new break-off
    P.order = { x: c.x, y: c.y, targetId: hit ? hit.id : 0, mode: hit ? 'attack' : 'move' };
    if (!hit && !same) breakOff(s, P, 0); // a move click: ships that are fighting let go (stance.js)
    if (!c.auto) P.manualUntil = s.t + AUTO.manualHold;
    ev(s, { type: 'order', x: c.x, y: c.y, attack: !!hit });
    return true;
  }
  if (c.type === 'retreat') { // R: miners home into the repair field, or back to work. Fighters keep their order.
    P.recall = !P.recall;
    ev(s, { type: 'order', x: mother.x, y: mother.y, attack: false, recall: true, on: P.recall });
    return true;
  }
  if ((c.type === 'auto' || c.type === 'autoplan') && s.autoLock) return false; // the autopilot card is not earned yet (PER-409)
  if (c.type === 'autoplan') { // the plan the autopilot follows (PER-409): balanced, eco, rush or turtle
    if (!AUTO_PLANS[c.plan]) return false;
    P.plan = c.plan; return true;
  }
  if (c.type === 'auto') { // switch one autopilot part (c.key) or all (c.key 'all') on or off
    const keys = c.key === 'all' ? AUTO_KEYS : AUTO_KEYS.filter(k => k === c.key);
    if (!keys.length) return false;
    const on = c.on === undefined ? !keys.every(k => P.auto[k]) : !!c.on;
    for (const k of keys) P.auto[k] = on;
    return true;
  }
  if (c.type === 'formation') { // Wall, Spear or Ring for the whole fleet; free to change at any time
    if (c.key === 'spear' && s.mods.noSpear) return false; // Bulwark: no Spear
    if (!setFormation(P, c.key)) return false;
    ev(s, { type: 'formation', key: c.key, x: mother.x, y: mother.y });
    return true;
  }
  if (c.type === 'stance') { // Aggressive, Protective or Defensive (Defensive is the Ring formation)
    if (!setStance(P, c.key)) return false;
    ev(s, { type: 'stance', key: c.key, x: mother.x, y: mother.y });
    return true;
  }
  if (c.type === 'field') return buyField(s, c.id);
  // a sector bounty (PER-321): take the offer in the first seconds; from then on new hive ships are tougher
  if (c.type === 'bounty') { if (!s.bounty || s.bounty.on || s.t > BOUNTY.takeBy) return false; s.bounty.on = true; ev(s, { type: 'bountyOn' }); return true; }
  if (c.type === 'overdrive') {
    if (P.overdrive < OVERDRIVE.max || P.odLeft > 0) return false;
    P.overdrive = 0; P.odLeft = P.odTotal; if (c.mode === 'bulwark') P.odMode = 'bulwark'; else delete P.odMode; ev(s, { type: 'overdrive', mode: c.mode === 'bulwark' ? 'bulwark' : 'burst' }); // PER-410: Burst leaves no trace (hash stays the same)
    if (s.tally) s.tally.od++;
    return true;
  }
  return false;
}

// Mid-round upgrades (PER-333): what the next one costs, and buying it. Bought ids live in P.field (created on the first buy,
// so a duel without upgrades has the same fingerprint as before).
export const fieldBought = (s) => Object.keys(s.player.field || {});
export function fieldCost(s, id) {
  const u = FIELD_UPGRADES.find(x => x.id === id);
  return u ? u.cost + FIELD_STEP * fieldBought(s).length : null;
}
export function fieldBlocked(s, id) { // why it cannot be bought now ('' = it can, except for ore)
  const u = FIELD_UPGRADES.find(x => x.id === id);
  if (!u) return 'unknown';
  if ((s.player.field || {})[id]) return 'bought';
  if (u.repairUp && (s.mods.repair || 0) >= REPAIR.length - 1) return 'top level';
  return '';
}
function buyField(s, id) {
  const u = FIELD_UPGRADES.find(x => x.id === id), P = s.player;
  if (!u || fieldBlocked(s, id) || P.ore < fieldCost(s, id)) return false;
  P.ore -= fieldCost(s, id);
  P.field = P.field || {}; P.field[id] = s.tick;
  for (const [k, v] of Object.entries(u.mods || {})) {
    if (k === 'motherHp') {
      const m = s.units.find(x => x.kind === 'mother');
      if (m) { const was = m.maxhp; m.maxhp = Math.round(was * v); m.hp = Math.min(m.maxhp, m.hp + (m.maxhp - was) + (u.heal || 0) * m.maxhp); }
    } else s.mods[k] = (s.mods[k] || 1) * v;
  }
  if (u.repairUp) s.mods.repair = Math.min(REPAIR.length - 1, (s.mods.repair || 0) + u.repairUp);
  if (u.charge) P.overdrive = Math.min(OVERDRIVE.max, P.overdrive + u.charge);
  ev(s, { type: 'field', id, x: s.units.find(x => x.kind === 'mother').x, y: s.units.find(x => x.kind === 'mother').y });
  return true;
}

// What a new ship costs right now (miners get dearer above ECON.minerFree, PER-332).
export function buildCost(s, kind) {
  const d = UNITS[kind];
  if (!d || !d.cost) return 0;
  const extra = kind === 'miner' ? s.mods.minerCost || 0 : 0; // Foundry: bigger ore tanks, dearer miners
  if (kind === 'fighter' && s.mods.fighterCost) return Math.round(d.cost * s.mods.fighterCost) * batchOf(s, kind); // Mass production (PER-323)
  if (kind !== 'miner' || !ECON.minerStep) return d.cost * batchOf(s, kind);
  const have = s.units.filter(u => u.side === 0 && u.kind === 'miner').length + s.player.queue.filter(q => q.kind === 'miner').length;
  return d.cost + extra + ECON.minerStep * Math.max(0, have - (ECON.minerFree + (s.mods.miners || 0)));
}
// Share of the ore the miners hand in that is kept after the fleet's upkeep (1 = all). Ships above ECON.supplyFree cost ECON.upkeep each.
export function incomeShare(s) {
  if (!ECON.upkeep) return 1;
  const n = s.units.filter(u => u.side === 0 && FIGHTERS.includes(u.kind)).length;
  return Math.max(ECON.upkeepFloor, 1 - ECON.upkeep * Math.max(0, n - ECON.supplyFree));
}
// What a miner's load is worth in ore (PER-318: the autopilot is a helper with a price: while any part of it is on, the miners deliver
// a few percent less, kept as a running total so small loads do not round the price away).
function delivered(s, cargo) {
  const P = s.player; let g = Math.round(cargo * incomeShare(s) * (1 + (s.mods.refine || 0)));
  if (s.mods.refine && P.odLeft <= 0) P.overdrive = Math.min(OVERDRIVE.max, P.overdrive + MODULE_FX.refine.od * (s.mods.odRate || 1)); // Ore refinery (PER-324)
  if (AUTO.fee && AUTO_KEYS.some(k => P.auto[k])) { P.feeAcc = (P.feeAcc || 0) + g * AUTO.fee; const k = Math.floor(P.feeAcc); P.feeAcc -= k; g -= k; }
  return g;
}

// Foundry (PER-340): a merge that costs a crystal costs alloy instead; missing alloy is smelted from ore on the spot (SMELTER).
export const mergeCost = (s, m) => (m.crystal && s.mods.mk3Free ? { crystal: 0, alloy: 0 } : shipOf(s).alloy && m.crystal ? { crystal: 0, alloy: m.crystal * (shipOf(s).mk3 || SMELTER.mk3) } : { crystal: m.crystal, alloy: 0 });
const alloyOre = (s, need) => Math.max(0, need - (s.player.alloy || 0)) * SMELTER.ore; // ore the Smelter needs to make up `need` alloy
function smelt(s) {
  const P = s.player, c = SMELTER.batch * SMELTER.ore;
  if (!shipOf(s).alloy || P.ore < c) return false;
  P.ore -= c; P.alloy += SMELTER.batch;
  const m = s.units.find(u => u.kind === 'mother'); ev(s, { type: 'smelt', x: m.x, y: m.y, n: SMELTER.batch });
  return true;
}
// Crafting in a duel (PER-341, CRAFT): what is missing for a recipe ('' = it can be made now).
export function craftBlocked(s, id) {
  const R = CRAFT[id], P = s.player;
  if (!R || R.where === 'hangar' || P.scrap === undefined) return 'none';
  if (P.scrap < (R.scrap || 0)) return 'scrap';
  if (P.ore < (R.ore || 0)) return 'ore';
  if (id === 'rebuild' && !nearWreck(s, R.reach)) return 'wreck';
  return '';
}
const nearWreck = (s, reach) => { const m = s.units.find(u => u.kind === 'mother'); let best = null, bd = reach; if (!m) return best; // PER-357: no mothership (duel lost), nothing in reach
  for (const w of s.wrecks || []) { const d = hypot(w.x - m.x, w.y - m.y); if (d < bd) { bd = d; best = w; } } return best; };
function craft(s, id) {
  if (craftBlocked(s, id)) return false;
  const R = CRAFT[id], P = s.player, m = s.units.find(u => u.kind === 'mother');
  P.scrap -= R.scrap || 0; P.ore -= R.ore || 0;
  if (id === 'press') { P.alloy += R.alloy; ev(s, { type: 'smelt', x: m.x, y: m.y, n: R.alloy }); }
  if (id === 'rebuild') {
    const w = nearWreck(s, R.reach); s.wrecks = s.wrecks.filter(x => x !== w);
    const n = add(s, shipOf(s).main, 0, w.x, w.y); n.flash = 0.4; P.stats.built++; P.stats.rebuilt = (P.stats.rebuilt || 0) + 1;
    ev(s, { type: 'merge', x: n.x, y: n.y, kind: n.kind, ax: w.x, ay: w.y, bx: m.x, by: m.y, rebuild: true });
  }
  P.stats.crafted = (P.stats.crafted || 0) + 1;
  return true;
}
// branch (PER-322): a Mk I merge counts only for the chosen branch, or for `branch` when the player picks one with this merge.
export function mergeOptions(s, branch) {
  const out = [], br = branch || branchOf(s);
  for (const m of MERGES) {
    if (!branchFits(m, br)) continue;
    const n = s.units.filter(u => u.side === 0 && u.kind === m.from && !u.temp).length, c = mergeCost(s, m); // temp: a Swarm Matron's ship, never merged
    if (n >= (m.n || 2) && s.player.crystal >= c.crystal && s.player.ore >= alloyOre(s, c.alloy)) out.push(m);
  }
  return out;
}

function doMerge(s, branch) {
  if (branch && !BRANCHES[branch]) return false;
  const m = pickMerge(mergeOptions(s, branch), branch); // with a branch: that Mk II now; else the highest merge that is possible
  if (!m) return false;
  if (branch) s.player.branch = branch;
  const list = s.units.filter(u => u.side === 0 && u.kind === m.from && !u.temp), k = m.n || 2;
  // the tightest group of k: each ship with its k-1 nearest, the group with the smallest spread wins
  let best = null, bd = 1e9;
  for (const a of list) {
    const near = list.filter(o => o !== a).sort((x, y) => dist(a, x) - dist(a, y) || x.id - y.id).slice(0, k - 1);
    const d = near.reduce((t, o) => t + dist(a, o), 0); if (d < bd) { bd = d; best = [a, ...near]; }
  }
  s.units = s.units.filter(u => !best.includes(u));
  const pay = mergeCost(s, m);
  if (pay.alloy) { const o = alloyOre(s, pay.alloy); s.player.ore -= o; s.player.alloy += o / SMELTER.ore - pay.alloy; }
  s.player.crystal -= pay.crystal;
  const [a, b] = best, cx = best.reduce((t, u) => t + u.x, 0) / k, cy = best.reduce((t, u) => t + u.y, 0) / k;
  const to = s.evo[m.to] || m.to, n = add(s, to, 0, cx, cy);
  n.flash = 0.4; s.player.stats.merged++;
  ev(s, { type: 'merge', x: n.x, y: n.y, kind: to, ax: a.x, ay: a.y, bx: b.x, by: b.y });
  if (to !== m.to) { (s.player.stats.evolved ||= []).push(to); ev(s, { type: 'evolve', x: n.x, y: n.y, kind: to }); }
  return true;
}

const BR_API = { add: (...a) => add(...a), ev: (...a) => ev(...a), hurt: (...a) => hurt(...a), dist: (a, b) => dist(a, b) };
const LEAN_OFF = ['auto', 'autoplan', 'bounty', 'craft', 'field', 'formation', 'smelt', 'stance'];
const AUTO_API = { apply: (s, c) => applyCmd(s, { ...c, auto: true }), merge: doMerge, options: mergeOptions, isFighter: (u) => FIGHTERS.includes(u.kind), tier: TIER, ship: shipOf, craftBlocked };

// ---------- one fixed step ----------
export function step(s) {
  if (s.phase !== 'play') { s.t += DT; return; }
  s.t += DT; s.tick++;
  const P = s.player, H = s.hive, L = s.level;
  const mother = s.units.find(u => u.kind === 'mother');
  const core = s.units.find(u => u.kind === 'core');

  // build queue
  if (P.queue.length) {
    const q = P.queue[0]; q.left -= DT;
    if (q.left <= 0) {
      P.queue.shift();
      for (let i = 0; i < (q.n || 1); i++) {
        const u = add(s, q.kind, 0, mother.x + 22, mother.y + (q.kind === 'miner' ? 9 : -2) + i * 5 - ((q.n || 1) - 1) * 2.5);
        u.vx = 60; P.stats.built++;
        if (FIGHTERS.includes(q.kind) && dist(P.order, mother) > RALLY.minOrder) { u.rally = true; u.rallyT = s.t; }
        ev(s, { type: 'launch', x: u.x, y: u.y, kind: q.kind });
      }
    }
  }
  // no soft-lock (PER-314): with no miner, none on the way and too little ore to build one, the hangar sends one for free
  if (!P.queue.length && P.ore < UNITS.miner.cost && !s.units.some(u => u.side === 0 && u.kind === 'miner')) {
    P.rescueT = (P.rescueT ?? COMBAT.rescueDelay) - DT;
    if (P.rescueT <= 0) { P.rescueT = COMBAT.rescueDelay; P.queue.push({ kind: 'miner', left: UNITS.miner.build, total: UNITS.miner.build, free: true }); P.stats.rescued = (P.stats.rescued || 0) + 1; ev(s, { type: 'rescue', x: mother.x, y: mother.y }); }
  } else P.rescueT = undefined;
  // rally: ships built during an attack order wait beside the mothership, then all fly out together
  { const w = s.units.filter(u => u.rally);
    if (w.length && (w.length >= RALLY.group || s.t - Math.min(...w.map(u => u.rallyT)) >= RALLY.maxWait)) for (const u of w) u.rally = false; }
  // outpost network: ore sent in from taken outposts
  if (s.mods.outFlow && s.cache) { P.cache = Math.min(HAUL.cap, P.cache + s.mods.outFlow * DT); } // Guild: the cache fills, a Hauler fetches it
  else if (s.mods.outFlow) { P.outAcc = (P.outAcc || 0) + s.mods.outFlow * DT; if (P.outAcc >= 1) { const n = Math.floor(P.outAcc); P.outAcc -= n; P.ore += n; P.stats.ore += n; P.stats.outpost = (P.stats.outpost || 0) + n; } }
  // Mind: orders given 1 s ago happen now (PER-339)
  while (P.late && P.late.length && P.late[0].at <= s.t + 1e-9) applyCmd(s, P.late.shift().c);
  // Bulwark dome: refills after a few seconds without a hit
  if (P.domeMax && P.dome < P.domeMax && s.t - P.domeHit > shipOf(s).dome.delay) P.dome = Math.min(P.domeMax, P.dome + shipOf(s).dome.regen * DT);
  // Scrapper (PER-341): wrecks rust away; the crane lifts one within reach of the mothership every few seconds
  if (s.wrecks) {
    if (s.wrecks.length && s.wrecks[0].until <= s.t) s.wrecks = s.wrecks.filter(w => w.until > s.t);
    if (P.craneT !== undefined && mother && (P.craneT -= DT) <= 0) {
      const R = shipOf(s).crane, w = s.wrecks.find(x => hypot(x.x - mother.x, x.y - mother.y) < R);
      if (w) { P.craneT = WRECKS.crane; s.wrecks = s.wrecks.filter(x => x !== w); gainScrap(s, w.scrap, w.x, w.y, 'crane'); } else P.craneT = 0.25;
    }
  }
  if (s.mines) mines(s);
  if (mother && (s.mods.flak || s.mods.cloak || s.mods.tractor)) moduleStep(s, mother);
  branchStep(s, DT, BR_API); // PER-322: aura ships mend, spawn ships build
  // overdrive
  if (P.odLeft > 0) P.odLeft = Math.max(0, P.odLeft - DT);
  else P.overdrive = Math.min(OVERDRIVE.max, P.overdrive + OVERDRIVE.perSecond * (s.mods.odRate || 1) * DT);
  const bul = P.odLeft > 0 && P.odMode === 'bulwark'; // PER-410: Bulwark choice
  const od = P.odLeft > 0 && !bul;
  if (bul) for (const u of s.units) if (u.side === 0 && !u.dead && FIGHTERS.includes(u.kind) && u.hp < u.maxhp) u.hp = Math.min(u.maxhp, u.hp + u.maxhp * OVERDRIVE.bulwark.heal * DT);
  if (od && s.mods.odHeal) for (const u of s.units) if (u.side === 0 && !u.dead && FIGHTERS.includes(u.kind) && u.hp < u.maxhp) u.hp = Math.min(u.maxhp, u.hp + s.mods.odHeal * DT); // Nano burst (PER-323)

  // hive brain
  if (core) {
    H.spawnT -= DT;
    const defenders = s.units.filter(u => u.kind === 'drone' && !u.wave).length;
    if (H.spawnT <= 0) {
      H.spawnT = (L.hive.spawnEvery || UNITS.core.spawnEvery) * (H.enraged ? 0.6 : 1);
      if (defenders < (L.hive.defCap || 8)) spawnDrone(s, core);
    }
    while (H.ore >= UNITS.drone.cost && defenders < 14) { H.ore -= UNITS.drone.cost; spawnDrone(s, core); break; }
    if (L.boss) bossStep(s, core);
    else if (!H.enraged && s.t >= COMBAT.overtime) { H.enraged = true; H.waveT = 0; H.waveSize *= 1.5; H.spawnT = 0; ev(s, { type: 'enrage', x: core.x, y: core.y }); } // overtime (PER-359)
    if (H.enraged && !L.boss) H.rage = 1 + COMBAT.rageStep * Math.floor((s.t - COMBAT.overtime) / COMBAT.rageEvery);
    if (L.convoy) { H.convoyT -= DT; if (H.convoyT <= 0) { H.convoyT = L.convoy.repeat ? L.convoy.every : 1e9; spawnConvoy(s, core, L.convoy); } }
    if (L.hive.raid) { // raiders: fast drones that hunt miners (answer: Recall)
      H.raidT -= DT;
      if (H.raidT <= 0) {
        H.raidT = L.hive.raid.every;
        for (let i = 0; i < L.hive.raid.n; i++) spawnVariant(s, core, 'raider').wave = true;
        ev(s, { type: 'raid', n: L.hive.raid.n, x: core.x, y: core.y });
      }
    }
    H.waveT -= DT;
    if (H.waveT <= 0) {
      H.waves++; H.waveT = L.hive.waveEvery;
      const n = Math.round(H.waveSize); H.waveSize = Math.min(WAVE_MAX, H.waveSize * L.hive.waveGrow);
      const idle = s.units.filter(u => u.kind === 'drone' && !u.wave);
      const adapt = L.adaptViolet ? adaptation(s) : 0;
      for (let i = 0; i < n; i++) { const d = idle[i] || spawnDrone(s, core); d.wave = true; if (adapt && !d.elite && s.rng.next() < adapt) makeElite(d, 2); }
      ev(s, { type: 'wave', n, x: core.x, y: core.y });
    }
  }

  for (const u of s.units) if (u.maxshield && u.shield < u.maxshield && s.t - u.hitT > VARIANTS[u.v].delay) u.shield = Math.min(u.maxshield, u.shield + VARIANTS[u.v].regen * DT);
  planFormation(s);
  autoThink(s, AUTO_API);
  aiThink(s, AUTO_API);
  minerThink(s, AUTO_API);
  for (const u of s.units) think(s, u, mother, core, od);
  separate(s);
  // repair field around the mothership: full rate while the fleet is recalled, a part of it later on (level 2)
  if (mother) {
    const f = repairField(s), on = P.recall, rate = s.mods.noRepair ? 0 : f.rate * (on ? 1 : f.idle); // Corsair: no repair field
    if (rate > 0) for (const u of s.units) if (u.side === 0 && u !== mother && u.hp < u.maxhp && dist(u, mother) < f.radius) u.hp = Math.min(u.maxhp, u.hp + rate * DT);
  }
  mendDrones(s, mother);
  for (const u of s.units) {
    const sp = UNITS[u.kind].speed * (u.spd || 1) * (u.side === 0 && s.mods.shipSpeed ? s.mods.shipSpeed : 1) * (od && u.side === 0 && isFighter(u) ? OVERDRIVE.speed : 1) * (u.side === 0 && u.kind === 'miner' && P.recall ? COMBAT.recallSpeed : 1);
    const v = hypot(u.vx, u.vy);
    if (v > sp && v > 0) { u.vx *= sp / v; u.vy *= sp / v; }
    u.x += u.vx * DT; u.y += u.vy * DT;
    u.x = Math.max(4, Math.min(WORLD.w - 4, u.x)); u.y = Math.max(4, Math.min(WORLD.h - 4, u.y));
    if (u.aimT > 0) u.aimT -= DT; // the nose points at what the ship shoots
    else if (Math.abs(u.vx) > 2) u.face = u.vx > 0 ? 1 : -1;
    if (u.flash > 0) u.flash -= DT;
  }
  moveShots(s);
  cleanup(s);
}

// Mothership modules with their own behaviour (PER-324): Flak turret, Cloak and Tractor beam. Clocks start the first time they are needed, so a ship without them keeps its fingerprint.
function moduleStep(s, mother) {
  const P = s.player, F = MODULE_FX;
  if (s.mods.flak) { // shoots down enemy shots that come close to the mothership
    P.flakT = (P.flakT ?? 0) - DT;
    if (P.flakT <= 0) {
      let n = 0;
      for (const sh of s.shots) if (n < F.flak.n && sh.side === 1 && sh.life > 0 && hypot(sh.x - mother.x, sh.y - mother.y) < F.flak.range) {
        sh.life = -1; n++; P.stats.flak = (P.stats.flak || 0) + 1;
        ev(s, { type: 'beam', x: mother.x - 6, y: mother.y - 8, tx: sh.x, ty: sh.y, side: 0, turret: true, flak: true });
      }
      P.flakT = n ? F.flak.every : 0.1;
    }
  }
  if (s.mods.cloak) { // once per fight, below half hull, the mothership cannot be hurt for a few seconds
    if (P.cloakLeft > 0) P.cloakLeft -= DT;
    else if (!P.cloakUsed && mother.hp < mother.maxhp * F.cloak.at) { P.cloakUsed = 1; P.cloakLeft = F.cloak.time; ev(s, { type: 'cloak', x: mother.x, y: mother.y }); }
  }
  if (s.mods.tractor) { // drags the toughest drone close and holds it, so the laser can burn it
    P.tractT = (P.tractT ?? F.tractor.every * 0.5) - DT;
    if (P.tractT <= 0) {
      let best = null;
      for (const o of s.units) if (o.side === 1 && !o.dead && o.kind === 'drone' && hypot(o.x - mother.x, o.y - mother.y) < F.tractor.range && !(o.pinT > s.t) && (!best || o.maxhp > best.maxhp)) best = o;
      if (best) {
        ev(s, { type: 'beam', x: mother.x + 6, y: mother.y + 6, tx: best.x, ty: best.y, side: 0, turret: true, tractor: true });
        best.x += (mother.x + 26 - best.x) * F.tractor.pull; best.y += (mother.y - best.y) * F.tractor.pull; best.vx = best.vy = 0; best.pinT = s.t + F.tractor.hold;
        P.tractT = F.tractor.every; P.stats.tractor = (P.stats.tractor || 0) + 1;
      } else P.tractT = 0.5;
    }
  }
}

// Elite drones: amber and violet, chosen when the drone is made (a number from the seeded generator only when the level has any).
function rollElite(s) {
  const e = s.level.hive.elite;
  if (!e || (!e.amber && !e.violet)) return 0;
  const r = s.rng.next();
  return r < e.violet ? 2 : r < e.violet + e.amber ? 1 : 0;
}
// The hive counters a spammed type: when one ship type is most of the fleet, the next swarm brings violet (shielded) drones.
function adaptation(s) {
  const fl = s.units.filter(u => u.side === 0 && FIGHTERS.includes(u.kind));
  if (fl.length < ECON.adaptMin) return 0;
  const top = Math.max(...FIGHTERS.map(k => fl.filter(u => u.kind === k).length));
  return top / fl.length >= ECON.adaptShare ? s.level.adaptViolet : 0;
}
function makeElite(d, tier) { const E = ELITES[tier]; d.elite = tier; d.hp = d.maxhp = Math.round(d.maxhp * E.hp); d.shield = E.shield; }
// Hive variants (PR 319): chosen when the drone is made (a number from the seeded generator only when the level has any).
function rollVariant(s) {
  const v = s.level.hive.variants;
  if (!v || (!v.aegis && !v.splitter)) return '';
  const r = s.rng.next();
  return r < v.aegis ? 'aegis' : r < v.aegis + v.splitter ? 'splitter' : '';
}
function makeVariant(s, d, vk) {
  const V = VARIANTS[vk];
  d.v = vk; d.hp = d.maxhp = Math.max(1, Math.round(d.maxhp * V.hp)); d.spd = V.speed;
  if (V.shield) { d.shield = d.maxshield = Math.round(V.shield * (s.level.hiveHp || 1)); d.hitT = -99; }
}
const spawnVariant = (s, core, vk) => spawnDrone(s, core, vk); // a drone of that variant, no elite or random roll
export const spawnHive = (s, vk, wave = true) => { const core = s.units.find(u => u.kind === 'core'), d = core && spawnVariant(s, core, vk); if (d) d.wave = wave; return d; }; // dev and test hook
// Boss phases (PER-319): 1 spines regrow; 2 shield cycle and guards; 3 the last stand (enraged).
function bossStep(s, core) {
  const H = s.hive, L = s.level, share = core.hp / core.maxhp;
  while (H.phase <= BOSS.phases.length && share < BOSS.phases[H.phase - 1]) {
    H.phase++; ev(s, { type: 'phase', n: H.phase, x: core.x, y: core.y });
    const n = BOSS.guards[H.phase - 2] || 0;
    for (let i = 0; i < n; i++) spawnVariant(s, core, 'aegis');
    if (H.phase === 2) H.shieldIn = BOSS.shield.first;
    if (H.phase === 3) { // the last stand
      H.enraged = true; H.waveT = 0; H.waveSize *= 1.5; H.spawnT = 0; H.shieldUp = 0; H.regrow = [];
      ev(s, { type: 'enrage', x: core.x, y: core.y });
    }
  }
  if (H.phase === 2) { // shield cycle: up for a few seconds, then down; the HUD and the core show it coming
    if (H.shieldUp > 0) { H.shieldUp -= DT; if (H.shieldUp <= 0) { H.shieldUp = 0; ev(s, { type: 'shield', on: false, x: core.x, y: core.y }); } }
    else { H.shieldIn -= DT; if (H.shieldIn <= 0) { H.shieldIn = BOSS.shield.every; H.shieldUp = BOSS.shield.up; ev(s, { type: 'shield', on: true, x: core.x, y: core.y }); } }
  }
  if (H.phase < 3 && H.regrow.length && s.t >= H.regrow[0].t) { // a lost spine grows back
    const r = H.regrow.shift(); add(s, 'spine', 1, r.x, r.y); ev(s, { type: 'regrow', x: r.x, y: r.y });
  }
}
// A hive supply ship crosses the field to the core with ore and escorts (PER-340). The escorts are wave drones: they follow it, and hunt once it is gone.
function spawnConvoy(s, core, cv) {
  const f = CONVOY.from, c = add(s, 'convoy', 1, f.x, f.y);
  c.cargo = cv.ore; c.face = 1;
  for (let i = 0; i < cv.escorts; i++) { const d = add(s, 'drone', 1, f.x - 14 + i * 9, f.y - 8 - (i % 2) * 9); d.escort = c.id; d.wave = true; }
  s.hive.convoys++;
  ev(s, { type: 'convoy', x: f.x, y: f.y, tx: core.x, ty: core.y, n: cv.ore });
}
function spawnDrone(s, core, forced) {
  const a = s.rng.range(0, Math.PI * 2);
  const d = add(s, 'drone', 1, core.x + cos(a) * 18, core.y + sin(a) * 18);
  const tier = forced ? 0 : rollElite(s);
  if (tier) { const E = ELITES[tier]; d.elite = tier; d.hp = d.maxhp = Math.round(d.maxhp * E.hp); d.shield = E.shield; }
  else { const vk = forced || rollVariant(s); if (vk) makeVariant(s, d, vk); }
  d.vx = cos(a) * 40; d.vy = sin(a) * 40;
  ev(s, { type: 'spawn', x: d.x, y: d.y });
  return d;
}

function nearestEnemy(s, u, maxd, filter) {
  let best = null, bd = maxd;
  for (const o of s.units) {
    if (o.side === u.side || (filter && !filter(o))) continue;
    const d = dist(u, o); if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// The enemy a fighter should shoot: close ones first, but a drone before a harvester before a spine before the core.
// `from` is where the distance is measured from (the ship, or the mothership when guarding it).
function bestTarget(s, u, maxd, from = u) {
  let best = null, bs = 1e9;
  for (const o of s.units) {
    if (o.side === u.side || o.dead) continue;
    const d = dist(from, o); if (d > maxd) continue;
    // AI chip 1: the fleet likes to finish wounded enemies (focus fire)
    const sc = d + (COMBAT.priority[o.kind] || 0) - ((UNITS[u.kind].prefer || {})[o.kind] || 0) - (u.side === 0 && s.mods.ai >= 1 ? (1 - Math.min(1, o.hp / o.maxhp)) * AI.focus : 0);
    if (sc < bs) { bs = sc; best = o; }
  }
  return best;
}
// Close in to weapon range, then hold a spot on a ring around the target (each ship its own slot).
// A ship with `standoff` (Longbow) keeps that share of its range from the target, out of reach of spines.
function fightAt(s, u, t, d) {
  if (d.vanguard) { // Bulwark role (PER-407): no slot on the ring, it flies straight at the target and stays in its face, so it takes the hits
    if (dist(u, t) > d.range * d.vanguard) steer(u, t.x, t.y, d.speed);
    return;
  }
  const dd = dist(u, t), F = FORMATIONS[s.player.formation], near = d.standoff ? Math.max(F.near, d.standoff) : F.near, hold = d.standoff || F.hold;
  if (dd > d.range * near) steer(u, t.x, t.y, d.speed);
  else if (d.standoff && dd < d.range * hold * 0.85) steer(u, u.x + (u.x - t.x), u.y + (u.y - t.y), d.speed * 0.8, 14); // too close: back off
  else steer(u, t.x - cos(u.slot) * d.range * hold, t.y - sin(u.slot) * d.range * hold, d.speed * 0.6, 14);
}
// What a hive gun shoots (or a swarm drone flies at): the nearest own ship in reach, but a ship with `taunt` (Anvil) counts as that much closer.
function hiveAim(s, u, maxd, filter) {
  let best = null, bs = 1e9;
  for (const o of s.units) {
    if (o.side === u.side || (filter && !filter(o))) continue;
    const d = dist(u, o); if (d >= maxd + (UNITS[o.kind].lure && UNITS[u.kind].speed > 0 ? UNITS[o.kind].lure : 0)) continue; // a Flare lures flying hive ships from further away
    const sc = d - (UNITS[o.kind].taunt || 0); if (sc < bs) { bs = sc; best = o; }
  }
  return best;
}

// Where each fighter stands in the formation: Wall = a line across the way, Spear = an arrow head, Ring = around the mothership.
// Read by think(); (fx, fy) is along/across the line from the mothership to the goal, or an offset from the mothership for Ring.
function planFormation(s) {
  const key = s.player.formation, F = FORMATIONS[key];
  const fl = s.units.filter(u => u.side === 0 && FIGHTERS.includes(u.kind)), n = fl.length;
  fl.forEach((u, i) => {
    if (key === 'ring') { const a = i / n * Math.PI * 2 + s.t * 0.25; u.fx = cos(a) * F.orbit; u.fy = sin(a) * F.orbit; }
    else if (key === 'wall') { u.fx = 0; u.fy = (i - (n - 1) / 2) * 8; }
    else { const k = Math.ceil(i / 2); u.fx = 14 - k * 7; u.fy = (i % 2 ? 1 : -1) * k * 6; }
  });
}

// Repair drones (field level 3): each flies to the most hurt own ship that nobody else is mending, heals it, then returns.
function mendDrones(s, mother) {
  const n = s.mods.noRepair ? 0 : repairField(s).drones || 0, R = REPAIR_DRONE;
  if (!mother) return;
  while (s.rdrones.length < n) s.rdrones.push({ x: mother.x, y: mother.y, vx: 0, vy: 0, a: s.rdrones.length * Math.PI, target: 0, healing: false });
  const claimed = new Set();
  for (const d of s.rdrones) {
    let best = null, bf = R.minHurt;
    for (const u of s.units) {
      if (u.side !== 0 || claimed.has(u.id) || u.dead) continue;
      const f = u.hp / u.maxhp;
      if (f < bf && (u === mother || dist(u, mother) < R.reach)) { bf = f; best = u; }
    }
    d.healing = false; d.target = best ? best.id : 0;
    if (best) {
      claimed.add(best.id);
      steer(d, best.x, best.y, R.speed, 6);
      if (hypot(best.x - d.x, best.y - d.y) < 9) { best.hp = Math.min(best.maxhp, best.hp + (best === mother ? R.motherMend : R.mend) * DT); d.healing = true; }
    } else steer(d, mother.x + cos(d.a + s.t * 1.4) * 38, mother.y + sin(d.a + s.t * 1.4) * 24, R.speed * 0.7, 6);
    d.x += d.vx * DT; d.y += d.vy * DT;
  }
}

function steer(u, x, y, speed, arrive = 8) {
  const dx = x - u.x, dy = y - u.y, d = hypot(dx, dy) || 1;
  const k = d < arrive ? d / arrive : 1;
  u.vx += ((dx / d) * speed * k - u.vx) * 0.12;
  u.vy += ((dy / d) * speed * k - u.vy) * 0.12;
}

export const repairField = (s) => REPAIR[Math.min(REPAIR.length - 1, (s.mods.repair || 0) + (s.mods.repairPlus || 0))];
const rangeOf = (s, u, extra = 0) => UNITS[u.kind].range * (u.side === 0 && s.mods.fRange && FIGHTERS.includes(u.kind) ? s.mods.fRange : 1) + (u.kind === 'mother' ? (s.mods.motherRange || 0) : 0) + extra;

function fire(s, u, target, od) {
  const d = UNITS[u.kind];
  u.cd -= DT * (od ? OVERDRIVE.rate : 1);
  if (u.cd > 0 || !target || dist(u, target) > rangeOf(s, u)) return;
  const m = s.mods, mine = u.side === 0 && FIGHTERS.includes(u.kind);
  u.cd = d.rate * (mine && m.rate ? m.rate : 1); // Overclock (PER-341)
  if (u.kind !== 'mother' && u.kind !== 'spine' && u.kind !== 'mortar') { u.face = target.x >= u.x ? 1 : -1; u.aimT = COMBAT.aimTime; }
  const F = FORMATIONS[s.player.formation], fm = s.player.formation;
  const formK = mine ? (fm === 'spear' && m.spearDmg ? m.spearDmg : 1) * (fm === 'ring' && m.ringDmg ? m.ringDmg : 1) : 1; // Spear lances, Pack hunters (PER-323)
  const dmg = formK * (mine && m.dmg ? d.dmg * m.dmg : d.dmg) * (mine ? F.dmg * ((F.give && F.give[target.kind]) || 1) : 1) * (u.elite ? ELITES[u.elite].dmg : 1) * (u.v ? VARIANTS[u.v].dmg : 1) * (u.kind === 'mother' && m.motherDmg ? m.motherDmg : 1) * (u.kind === 'mother' && u.side === 0 ? shipOf(s).laser ?? 1 : 1) * (u.side === 1 && s.level.hiveDmg ? s.level.hiveDmg : 1) * (u.side === 1 && s.hive && s.hive.rage ? s.hive.rage : 1);
  if (u.kind === 'mother') { // hitscan beam
    hurt(s, target, dmg, u.side, 'mother');
    ev(s, { type: 'beam', x: u.x + 10, y: u.y - 6, tx: target.x, ty: target.y, side: 0 });
    return;
  }
  const a = atan2(target.y - u.y, target.x - u.x), sp = 230;
  s.shots.push({ x: u.x, y: u.y, vx: cos(a) * sp, vy: sin(a) * sp, dmg, side: u.side,
    life: d.range / sp * 1.4, kind: u.kind, chain: (d.chain || 0) + (mine && m.chain ? m.chain : 0) + (mine && fm === 'spear' && m.spearChain ? m.spearChain : 0), ...(d.arc ? { arc: d.arc } : {}) });
  ev(s, { type: 'shot', x: u.x, y: u.y, kind: u.kind, side: u.side });
}

// Bulwark turrets (PER-339): extra guns on the hull, each on its own clock, each at the next-nearest enemy so they spread out.
function turrets(s, u) {
  const M = shipOf(s), r = rangeOf(s, u), d = UNITS.mother;
  const near = s.units.filter(o => o.side !== u.side && !o.dead && dist(u, o) <= r).sort((a, b) => dist(u, a) - dist(u, b) || a.id - b.id);
  for (let i = 0; i < u.tcd.length; i++) {
    u.tcd[i] -= DT;
    const t = near[(i + 1) % Math.max(1, near.length)];
    if (u.tcd[i] > 0 || !t) continue;
    u.tcd[i] = d.rate;
    hurt(s, t, d.dmg * M.turretDmg * (s.mods.motherDmg || 1), 0, 'mother');
    ev(s, { type: 'beam', x: u.x - 8 + i * 16, y: u.y + (i ? 8 : -10), tx: t.x, ty: t.y, side: 0, turret: true });
  }
}
// Mender (PER-339): no gun. Flies with the fleet (to its middle, or the most hurt ship near it) and mends every own ship close to it.
function mend(s, u, d, mother) {
  const fl = s.units.filter(o => o.side === 0 && o !== u && FIGHTERS.includes(o.kind) && !UNITS[o.kind].heal);
  let gx = mother ? mother.x + 30 : u.x, gy = mother ? mother.y : u.y;
  if (fl.length) {
    gx = fl.reduce((a, o) => a + o.x, 0) / fl.length; gy = fl.reduce((a, o) => a + o.y, 0) / fl.length;
    let worst = null, wf = 0.9;
    for (const o of fl) { const f = o.hp / o.maxhp; if (f < wf && hypot(o.x - gx, o.y - gy) < 80) { wf = f; worst = o; } }
    if (worst) { gx = worst.x; gy = worst.y; }
  }
  // stay a little behind: towards the mothership
  if (mother) { const dx = mother.x - gx, dy = mother.y - gy, l = hypot(dx, dy) || 1; gx += dx / l * 14; gy += dy / l * 14; }
  steer(u, gx, gy, d.speed, 12);
  for (const o of s.units) if (o.side === 0 && o.kind !== 'mother' && o !== u && o.hp < o.maxhp && dist(o, u) < d.healRange) o.hp = Math.min(o.maxhp, o.hp + d.heal * DT);
  u.target = 0; u.lock = 0;
}

// Hook (PER-340): flies alone to a spine, mortar, harvester or convoy, latches on for a few seconds. A latched spine is switched off;
// a latched harvester or convoy is taken (destroyed, and a Corsair plunders its cargo). Then it rests before the next boarding.
function hookThink(s, u, d, mother) {
  const L = d.latch, o = s.player.order;
  let t = u.latch ? byId(s, u.latch) : null;
  if (u.latch && (!t || t.dead)) { u.latch = 0; u.coolT = s.t + L.cool; t = null; }
  if (t) {
    u.x = t.x + 3; u.y = t.y - 3; u.vx = u.vy = 0; t.pinT = s.t + 0.1; u.target = t.id; u.lock = t.id; u.latchLeft -= DT;
    if (u.latchLeft <= 0) {
      u.latch = 0; u.coolT = s.t + L.cool; u.target = 0; u.lock = 0;
      ev(s, { type: 'boarded', x: t.x, y: t.y, kind: t.kind });
      if (t.kind === 'harvester' || t.kind === 'convoy') hurt(s, t, 1e9, 0, 'hook');
    }
    return;
  }
  const BONUS = { convoy: 80, harvester: 60, mortar: 20, spine: 0 };
  let g = null, bs = 1e9;
  if ((u.coolT || 0) <= s.t) for (const e of s.units) {
    if (e.side !== 1 || e.dead || !(e.kind in BONUS)) continue;
    const dd = dist(u, e); if (dd > L.reach) continue;
    const sc = dd - BONUS[e.kind] - (o.targetId === e.id ? 400 : 0); if (sc < bs) { bs = sc; g = e; }
  }
  if (g) {
    steer(u, g.x, g.y, d.speed); u.target = g.id;
    if (dist(u, g) < UNITS[g.kind].radius + 6) { u.latch = g.id; u.latchLeft = L.time; ev(s, { type: 'latch', x: g.x, y: g.y, kind: g.kind }); }
  } else { u.target = 0; steer(u, mother.x + 40 + cos(u.slot) * 18, mother.y + sin(u.slot) * 24, d.speed * 0.6, 12); }
  const shot = nearestEnemy(s, u, d.range); u.lock = shot ? shot.id : 0;
  fire(s, u, shot, false);
}

// Salvager (PER-341): flies to the nearest wreck nobody else is on, takes its scrap, brings it home. With no wreck it waits behind the fleet.
function salvagerThink(s, u, d, mother) {
  const S = d.salvage; u.target = 0; u.lock = 0;
  if (!mother) return;
  const home = () => { if (dist(u, mother) < UNITS.mother.radius + 8) { if (u.cargo) gainScrap(s, u.cargo, u.x, u.y, 'salvager'); u.cargo = 0; u.state = 'seek'; } else steer(u, mother.x, mother.y, d.speed); };
  if (u.state === 'return') return home();
  let w = (s.wrecks || []).find(x => x.id === u.rockId && x.scrap > 0);
  if (!w) {
    let bd = 1e9; w = null;
    for (const x of s.wrecks || []) { if (x.scrap <= 0 || s.units.some(o => o !== u && o.rockId === x.id && o.kind === 'salvager')) continue; const dd = dist(u, x) + dist(x, mother) * 0.5; if (dd < bd) { bd = dd; w = x; } }
    u.rockId = w ? w.id : 0; u.mineT = S.time;
  }
  if (!w) { if (u.cargo) { u.state = 'return'; return home(); } steer(u, mother.x + 34 + cos(u.slot) * 10, mother.y + sin(u.slot) * 30, d.speed * 0.5, 12); return; }
  if (hypot(w.x - u.x, w.y - u.y) > 6) { steer(u, w.x, w.y, d.speed); return; }
  u.vx *= 0.8; u.vy *= 0.8; u.mineT -= DT;
  if (u.mineT > 0) return;
  const take = Math.min(S.cargo - u.cargo, w.scrap); w.scrap -= take; u.cargo += take; u.mineT = S.time;
  ev(s, { type: 'salvage', x: w.x, y: w.y, wreck: w.id });
  if (w.scrap <= 0) s.wrecks = s.wrecks.filter(x => x !== w);
  if (u.cargo >= S.cargo || w.scrap <= 0) { u.state = 'return'; u.rockId = 0; }
}
// Minelayer (PER-341): keeps behind the fleet (or in front of the mothership when the fleet is home) and drops a mine every few seconds.
function layerThink(s, u, d, mother) {
  u.target = 0; u.lock = 0;
  if (!mother) return;
  const fl = s.units.filter(o => o.side === 0 && FIGHTERS.includes(o.kind) && !UNITS[o.kind].mines && !UNITS[o.kind].salvage);
  let gx = mother.x + 60, gy = mother.y + cos(u.slot) * 30;
  if (fl.length) { gx = fl.reduce((a, o) => a + o.x, 0) / fl.length; gy = fl.reduce((a, o) => a + o.y, 0) / fl.length; const dx = mother.x - gx, dy = mother.y - gy, l = hypot(dx, dy) || 1, back = Math.min(30, l * 0.5); gx += dx / l * back + sin(u.slot + s.t * 0.4) * 12; gy += dy / l * back + cos(u.slot + s.t * 0.4) * 22; }
  steer(u, gx, gy, d.speed, 12);
  u.layT = (u.layT ?? d.mines.every * 0.5) - DT;
  if (u.layT > 0) return;
  u.layT = d.mines.every;
  s.mines ||= [];
  if (s.mines.filter(m => m.by === u.id).length >= MINES.max) return;
  s.mines.push({ id: s.nextId++, x: u.x, y: u.y, arm: s.t + MINES.arm, until: s.t + MINES.life, by: u.id });
  ev(s, { type: 'minelaid', x: u.x, y: u.y });
}
// Mines go off when a hive ship comes close: damage to every hive ship in the blast.
function mines(s) {
  if (!s.mines.length) return;
  const keep = [];
  for (const m of s.mines) {
    if (m.until <= s.t) continue;
    const hit = m.arm <= s.t && s.units.find(o => o.side === 1 && !o.dead && UNITS[o.kind].speed > 0 && hypot(o.x - m.x, o.y - m.y) < MINES.trigger + UNITS[o.kind].radius);
    if (!hit) { keep.push(m); continue; }
    for (const o of s.units) if (o.side === 1 && !o.dead && o.kind !== 'core' && hypot(o.x - m.x, o.y - m.y) < MINES.blast + UNITS[o.kind].radius) hurt(s, o, MINES.dmg * (s.mods.dmg || 1), 0, 'minelayer');
    s.player.stats.mines = (s.player.stats.mines || 0) + 1;
    ev(s, { type: 'mine', x: m.x, y: m.y, r: MINES.blast });
  }
  s.mines = keep;
}
// Flare (PER-341): a short-lived decoy. It flies out between the fleet and the nearest swarm (or to the fleet's order) and burns out after its life.
function flareThink(s, u, d, mother) {
  u.target = 0; u.lock = 0;
  if (s.t - u.born >= d.life) { u.dead = true; u.fizzle = true; return; }
  const sw = mother && nearestEnemy(s, mother, 220, o => o.kind === 'drone');
  const o = s.player.order, gx = sw ? sw.x : o.x + 20, gy = sw ? sw.y : o.y;
  steer(u, gx + cos(u.slot + s.t * 2) * 16, gy + sin(u.slot + s.t * 2) * 16, d.speed, 8);
}

// Hauler (PER-342): fetches ore from the outpost cache and brings it to the mothership. With little in the cache it waits beside the mothership.
function haulerThink(s, u, d, mother) {
  const P = s.player; u.target = 0; u.lock = 0;
  if (!mother) return;
  if (u.state === 'return') {
    if (dist(u, mother) < UNITS.mother.radius + 8) { P.ore += u.cargo; P.stats.ore += u.cargo; P.stats.outpost = (P.stats.outpost || 0) + u.cargo; ev(s, { type: 'deposit', x: u.x, y: u.y, n: u.cargo, kind: 'ore', side: 0 }); u.cargo = 0; u.state = 'seek'; }
    else steer(u, mother.x, mother.y, d.speed);
    return;
  }
  const C = s.cache;
  if (!C) { steer(u, mother.x + 30, mother.y + 24, d.speed * 0.5, 12); return; }
  if (u.state === 'load') { // at the cache: takes its load, then flies home
    u.vx *= 0.8; u.vy *= 0.8; u.mineT -= DT;
    if (u.mineT > 0) return;
    u.cargo = Math.min(d.cargo, Math.floor(P.cache)); P.cache -= u.cargo; u.state = u.cargo > 0 ? 'return' : 'seek'; return;
  }
  if (P.cache < HAUL.depart && dist(u, C) > 14) { steer(u, mother.x + 30 + cos(u.slot) * 8, mother.y + 24 + sin(u.slot) * 8, d.speed * 0.5, 12); return; }
  if (dist(u, C) > 6) { steer(u, C.x, C.y, d.speed); return; }
  u.state = 'load'; u.mineT = d.haul.load;
}

function think(s, u, mother, core, od) {
  const d = UNITS[u.kind], P = s.player;
  if (u.kind === 'mother') {
    const mt = nearestEnemy(s, u, rangeOf(s, u)); u.lock = mt ? mt.id : 0; u.vx = u.vy = 0;
    if ((shipOf(s).laser ?? 1) > 0) fire(s, u, mt, false); // the Carrier has no gun
    if (u.tcd) turrets(s, u);
    return;
  }
  if (u.kind === 'core') { u.vx = u.vy = 0; return; }
  if (u.side === 1 && u.pinT > s.t) { u.vx = u.vy = 0; return; } // a Hook holds it: a spine does not shoot, a convoy or harvester does not move
  if (u.kind === 'spine' || u.kind === 'mortar') { fire(s, u, hiveAim(s, u, d.range), false); u.vx = u.vy = 0; return; }
  if (u.kind === 'convoy') {
    if (!core) return;
    steer(u, core.x, core.y, d.speed, 4);
    if (dist(u, core) < UNITS.core.radius + 12) { s.hive.ore += u.cargo; ev(s, { type: 'convoyIn', x: core.x, y: core.y, n: u.cargo }); u.cargo = 0; u.dead = true; u.arrived = true; }
    return;
  }
  if (u.side === 0 && d.latch) { hookThink(s, u, d, mother); return; }

  if (u.kind === 'miner' || u.kind === 'harvester') {
    const home = u.side === 0 ? mother : core;
    if (!home) { u.vx *= 0.9; u.vy *= 0.9; return; }
    let rock = s.rocks.find(r => r.id === u.rockId);
    const ai = u.side === 0 ? (s.mods.ai || 0) : 0;
    // AI chip 1: a miner turns home on its own when a swarm drone comes close
    const flee = ai >= 1 && s.units.some(o => o.side === 1 && o.kind === 'drone' && o.wave && dist(o, u) < AI.fleeRange);
    if (u.side === 0 && (P.recall || flee)) { // recalled: fly home, hand in what you carry, wait in the field behind the mothership
      if (u.cargo && dist(u, home) < UNITS[home.kind].radius + 6) {
        if (u.cargoKind === 'crystal') { P.crystal += u.cargo; P.stats.crystal += u.cargo; } else { const g = delivered(s, u.cargo); P.ore += g; P.stats.ore += g; }
        ev(s, { type: 'deposit', x: u.x, y: u.y, n: u.cargo, kind: u.cargoKind, side: 0 }); u.cargo = 0;
      }
      steer(u, home.x - 6 + cos(u.slot) * 30, home.y + sin(u.slot) * 26, d.speed, 10);
      u.state = u.cargo ? 'return' : 'seek'; return;
    }
    if (u.state === 'seek') {
      if (!rock || rock.ore <= 0) {
        const fromHome = (r) => hypot(r.x - home.x, r.y - home.y);
        const richer = (r) => (ai >= 1 && r.kind === 'ore' ? Math.min(r.ore, 40) * 1.2 : 0); // AI chip 1: prefers rocks with plenty left
        const want = s.rocks.filter(r => r.ore > 0 && (u.side === 0 || r.kind === 'ore'))
          .sort((a, b) => (fromHome(a) - richer(a) - (u.side === 0 && a.kind === 'crystal' && P.crystal < 2 ? 120 : 0)) -
                          (fromHome(b) - richer(b) - (u.side === 0 && b.kind === 'crystal' && P.crystal < 2 ? 120 : 0)));
        // spread miners over rocks
        rock = want.find(r => !s.units.some(o => o !== u && o.rockId === r.id && o.state !== 'return')) || want[0];
        u.rockId = rock ? rock.id : 0;
      }
      if (!rock) { steer(u, home.x + 30 * u.face, home.y, d.speed * 0.3); return; }
      if (hypot(rock.x - u.x, rock.y - u.y) < rock.r + 5) { u.state = 'mine'; u.mineT = d.mineTime * (ai >= 1 ? AI.mineTime * (s.mods.aiMine || 1) * (s.mods.aiSlow || 1) : 1); }
      else steer(u, rock.x, rock.y, d.speed);
    } else if (u.state === 'mine') {
      u.vx *= 0.85; u.vy *= 0.85;
      if (!rock || rock.ore <= 0) { u.state = 'seek'; return; }
      u.mineT -= DT;
      if (u.mineT <= 0) {
        const take = rock.kind === 'crystal' ? 1 : Math.min(Math.round(d.cargo * (u.side === 0 ? s.mods.minerCargo || 1 : 1)), rock.ore);
        rock.ore -= take; u.cargo = take; u.cargoKind = rock.kind; u.state = 'return';
        ev(s, { type: 'mined', x: rock.x, y: rock.y, kind: rock.kind, rock: rock.id });
      }
    } else if (u.state === 'return') {
      if (dist(u, home) < UNITS[home.kind].radius + 6) {
        if (u.side === 0) {
          if (u.cargoKind === 'crystal') { P.crystal += u.cargo; P.stats.crystal += u.cargo; }
          else { const g = delivered(s, u.cargo); P.ore += g; P.stats.ore += g; }
        } else s.hive.ore += u.cargo;
        ev(s, { type: 'deposit', x: u.x, y: u.y, n: u.cargo, kind: u.cargoKind, side: u.side });
        u.cargo = 0; u.state = 'seek';
      } else steer(u, home.x, home.y, d.speed);
    }
    return;
  }

  if (u.side === 0 && d.heal) { mend(s, u, d, mother); return; }
  if (u.side === 0 && d.salvage) { salvagerThink(s, u, d, mother); return; }
  if (u.side === 0 && d.mines) { layerThink(s, u, d, mother); return; }
  if (u.side === 0 && d.haul) { haulerThink(s, u, d, mother); return; }
  if (u.side === 0 && d.life) { flareThink(s, u, d, mother); return; }
  if (u.side === 0) { // player fighters (rules: docs/combat.md)
    const o = P.order;
    let tgt = o.targetId ? byId(s, o.targetId) : null;
    if (o.targetId && !tgt) { o.targetId = 0; o.mode = 'move'; }
    // Stance (stance.js): who may be fought. A move click breaks off: no new fight until the break-off time is over.
    const stance = stanceTarget(s, P, o, tgt, mother, u, d, (maxd, from) => bestTarget(s, u, maxd, from), COMBAT.engage);
    const { t, key } = stance;
    let tt = t;
    if (!tt && d.roam && key === 'aggressive' && !stance.breaking) tt = bestTarget(s, u, d.roam.range); // Drone role (PER-407): hunts what is near on its own
    if (tt) { fightAt(s, u, tt, d); u.target = tt.id; }
    else if (key === 'defensive' && mother) { steer(u, mother.x + u.fx, mother.y + u.fy, d.speed, 10); u.target = 0; }
    else if (u.rally && dist(o, mother) > RALLY.minOrder) { steer(u, mother.x + RALLY.offset, mother.y + u.fy * 1.5, d.speed, 8); u.target = 0; }
    else {
      const gx = tgt ? tgt.x : o.x, gy = tgt ? tgt.y : o.y;
      const dx = gx - mother.x, dy = gy - mother.y, dl = hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
      steer(u, gx + ux * u.fx - uy * u.fy, gy + uy * u.fx + ux * u.fy, d.speed);
      u.target = 0;
    }
    const shot = t && dist(u, t) <= d.range ? t : bestTarget(s, u, d.range);
    u.lock = shot && dist(u, shot) <= d.range ? shot.id : 0;
    fire(s, u, shot, od);
    return;
  }

  if (u.ghost) { // a rival fleet: guards the core, goes for what comes near, fights like a fighter
    const t = nearestEnemy(s, u, d.range + COMBAT.engage + 60, o => o.side === 0 && o.kind !== 'miner') || (mother && dist(u, core || u) < 260 ? nearestEnemy(s, u, d.range + 40) : null);
    if (t) { const dd = dist(u, t); steer(u, t.x, t.y, dd > d.range * 0.8 ? d.speed : 0); fire(s, u, t, false); }
    else if (core) steer(u, core.x - 40 + cos(u.slot + s.t * 0.5) * 26, core.y + sin(u.slot + s.t * 0.5) * 40, d.speed * 0.5, 14);
    return;
  }

  if (u.kind === 'drone') {
    if (!mother) return;
    let t; const spd = d.speed * (u.spd || 1);
    if (u.escort) { // guards a convoy: stays by it, fights what comes close; once it is gone this is an ordinary wave drone
      const c = byId(s, u.escort);
      if (c && !c.dead) {
        const e = nearestEnemy(s, u, 60, o => o.kind !== 'mother');
        steer(u, e ? e.x : c.x + cos(u.slot) * 20, e ? e.y : c.y + sin(u.slot) * 16, e ? spd : spd * 0.6, 10);
        fire(s, u, hiveAim(s, u, d.range), false); return;
      }
      u.escort = 0;
    }
    if (u.v === 'raider') { // goes for the nearest miner anywhere; with none left it attacks like a swarm drone
      t = nearestEnemy(s, u, 1e9, o => o.kind === 'miner') || nearestEnemy(s, u, 70, o => o.kind !== 'mother') || mother;
      steer(u, t.x, t.y, spd);
      fire(s, u, nearestEnemy(s, u, d.range, o => o.kind === 'miner') || nearestEnemy(s, u, d.range), false);
      return;
    }
    if (u.wave) {
      t = hiveAim(s, u, 70, o => o.kind !== 'mother') || mother;
      steer(u, t.x, t.y, spd);
    } else {
      t = core ? nearestEnemy(s, core, 120) : null;
      if (t && dist(u, core) < 150) steer(u, t.x, t.y, d.speed);
      else if (core) steer(u, core.x - 34 + cos(u.slot + s.t * 0.7) * 22, core.y + sin(u.slot + s.t * 0.7) * 44, d.speed * 0.5, 14);
    }
    fire(s, u, hiveAim(s, u, d.range), false);
  }
}

function separate(s) {
  const mob = s.units.filter(u => UNITS[u.kind].speed > 0);
  for (let i = 0; i < mob.length; i++) for (let j = i + 1; j < mob.length; j++) {
    const a = mob[i], b = mob[j];
    const min = UNITS[a.kind].radius + UNITS[b.kind].radius + 2;
    const dx = b.x - a.x, dy = b.y - a.y, d = hypot(dx, dy);
    if (d > 0 && d < min) {
      const push = (min - d) / d * 0.5 * (a.side === b.side ? 1 : 0.3);
      a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
    }
  }
}

function hurt(s, u, dmg, fromSide, fromKind) {
  if (u.kind === 'mother' && u.side === 0 && s.player.cloakLeft > 0) return; // Cloak (PER-324): nothing hurts it
  if (u.side === 0 && s.player.odLeft > 0 && s.player.odMode === 'bulwark' && (FIGHTERS.includes(u.kind) || u.kind === 'mother' || u.kind === 'miner')) dmg *= OVERDRIVE.bulwark.taken; // PER-410
  if (u.kind === 'core' && s.level.coreShield && s.units.some(o => o.kind === 'spine' || o.kind === 'mortar')) dmg *= s.level.coreShield; // spines guard the core
  if (u.kind === 'core' && s.level.corePlate && s.player.formation !== 'spear') dmg *= s.level.corePlate; // PER-411 C: armoured core, Spear breaks it
  if (u.kind === 'miner' && u.side === 0 && s.level.raidGuard) dmg *= s.player.formation === 'ring' ? s.level.raidGuard.ring : s.level.raidGuard.open; // PER-411 C: raid sector, Ring guards the miners
  if (u.kind === 'core' && s.hive.shieldUp > 0) dmg *= BOSS.shield.taken; // boss shield cycle (phase 2)
  if (u.kind === 'core' && s.hive.rage > 1) dmg *= s.hive.rage; // overtime (PER-359): the enraged core cracks as fast as its swarms grow
  if (u.side === 1 && u.kind === 'drone' && fromSide === 0 && s.level.armor) dmg = Math.max(1, dmg - s.level.armor); // armour: small guns lose to it
  if (u.side === 0 && FIGHTERS.includes(u.kind)) dmg *= FORMATIONS[s.player.formation].taken * ((FORMATIONS[s.player.formation].from || {})[fromKind] || 1); // formation: Wall and Ring are tougher, Spear is not
  if (u.side === 0 && s.mods.wallTaken && s.player.formation === 'wall' && FIGHTERS.includes(u.kind)) dmg *= s.mods.wallTaken; // Bastion (PER-323)
  if (u.side === 0 && u.kind === 'mother' && s.mods.lastStand && u.hp < u.maxhp / 3) dmg *= s.mods.lastStand; // Last stand (PER-323)
  // armour (PER-339, the counter triangle): flat damage off every hit, at least 1 stays; artillery (pierce) ignores it
  if (u.side === 0 && FIGHTERS.includes(u.kind) && s.mods.taken) dmg *= s.mods.taken; // Overclock: ships take more damage (PER-341)
  const armor = (UNITS[u.kind].armor || 0) + (u.elite ? ELITES[u.elite].armor || 0 : 0) + (u.side === 0 && s.mods.plating && mkOf(u.kind) ? s.mods.plating : 0); // Armour plating (PER-341)
  if (armor && !(UNITS[fromKind] && UNITS[fromKind].pierce)) dmg = Math.max(1, dmg - armor);
  // Bulwark dome: soaks what hits the mothership while it holds
  if (u.kind === 'mother' && u.side === 0 && s.player.domeMax) { s.player.domeHit = s.t; if (s.player.dome > 0) { const k = Math.min(s.player.dome, dmg); s.player.dome -= k; dmg -= k; if (s.player.dome <= 0) ev(s, { type: 'dome', on: false, x: u.x, y: u.y }); } }
  if (u.side === 0 && u.kind !== 'mother' && s.wards) dmg *= wardTaken(s, u, dist); // Warden close by (PER-322)
  if (u.shield > 0) { const k = Math.min(u.shield, dmg); u.shield -= k; dmg -= k; }
  u.hp -= dmg; u.flash = 0.12; if (u.maxshield) u.hitT = s.t;
  if (u.hp <= 0 && !u.dead) {
    u.dead = true; u.killedBy = fromSide;
    if (fromSide === 0) {
      const E = ELITES[u.elite || 0];
      if (s.mods.killOre && u.side === 1) { s.player.ore += s.mods.killOre; s.player.stats.ore += s.mods.killOre; } // Scrap hunters (PER-323)
      s.player.stats.kills++; s.player.overdrive = Math.min(OVERDRIVE.max, s.player.overdrive + (s.player.odLeft > 0 ? 0 : OVERDRIVE.perKill * (s.mods.odRate || 1) * (E ? E.od : 1)));
      const V = u.v && VARIANTS[u.v];
      if (V) { s.player.overdrive = Math.min(OVERDRIVE.max, s.player.overdrive + (s.player.odLeft > 0 ? 0 : V.od * (s.mods.odRate || 1))); if (V.bounty) { s.player.ore += V.bounty; s.player.stats.ore += V.bounty; ev(s, { type: 'bounty', x: u.x, y: u.y, n: V.bounty, tier: 1 }); } }
      if (u.side === 1 && (u.kind === 'harvester' || u.kind === 'convoy' || (u.kind === 'drone' && s.mods.plunder))) { // plunder (Corsair) and the convoy bounty (everybody)
        const loot = (UNITS[fromKind] && UNITS[fromKind].loot) || 1;
        const gain = s.mods.plunder ? Math.round(((u.kind === 'harvester' ? PLUNDER.harvester : u.kind === 'drone' ? PLUNDER.drone : 0) + (u.cargo || 0) * PLUNDER.cargo) * loot) : u.kind === 'convoy' ? CONVOY.bounty : 0;
        if (gain > 0) { s.player.ore += gain; s.player.stats.ore += gain; s.player.stats.plunder = (s.player.stats.plunder || 0) + gain; ev(s, { type: 'bounty', x: u.x, y: u.y, n: gain, tier: 1 }); }
      }
      if (E) { s.player.ore += E.bounty; s.player.stats.ore += E.bounty; s.player.stats.elites = (s.player.stats.elites || 0) + 1; ev(s, { type: 'bounty', x: u.x, y: u.y, n: E.bounty, tier: u.elite }); }
    }
  }
}

function moveShots(s) {
  for (const sh of s.shots) {
    sh.x += sh.vx * DT; sh.y += sh.vy * DT; sh.life -= DT;
    for (const u of s.units) {
      if (u.side === sh.side || u.dead) continue;
      if (hypot(u.x - sh.x, u.y - sh.y) < UNITS[u.kind].radius + 2 + (u.elite || u.v === 'splitter' ? 1 : 0)) {
        hurt(s, u, sh.dmg, sh.side, sh.kind); sh.life = -1;
        ev(s, { type: 'hit', x: sh.x, y: sh.y, side: sh.side, kind: sh.kind });
        if (sh.arc) arcJumps(s, u, sh, BR_API); // Arc Lancer: several jumps (PER-322)
        else if (sh.chain) {
          const n = nearestEnemy(s, u, 50, o => o !== u && !o.dead && o.side !== sh.side);
          if (n) { hurt(s, n, Math.round(sh.dmg * 0.6), sh.side, sh.kind); ev(s, { type: 'chain', x: u.x, y: u.y, tx: n.x, ty: n.y }); }
        }
        break;
      }
    }
  }
  s.shots = s.shots.filter(sh => sh.life > 0);
}

function cleanup(s) {
  const dead = s.units.filter(u => u.dead);
  if (!dead.length) return;
  for (const u of dead) {
    if (!u.arrived) ev(s, { type: u.fizzle ? 'fizzle' : 'explode', x: u.x, y: u.y, kind: u.kind, side: u.side, size: UNITS[u.kind].radius });
    if (u.side === 0 && u.kind !== 'mother' && !u.fizzle) s.player.stats.lost++;
    if (u.side === 0 && u.kind === 'miner' && s.tally) s.tally.miners++;
    if (!u.fizzle) leaveWreck(s, u);
    if (u.side === 1 && u.kind === 'spine' && s.level.boss && s.hive.phase < 3) { // the heart grows a lost spine back, one at a time
      s.hive.regrowLast = Math.max(s.t, s.hive.regrowLast) + BOSS.regrowEvery; s.hive.regrow.push({ x: u.x, y: u.y, t: s.hive.regrowLast });
    }
    branchSplit(s, u, BR_API); // Swarmer: bursts into Mk I (PER-322)
    if (u.v === 'splitter') { // bursts into mites that fly straight at the fleet
      for (let i = 0; i < VARIANTS.splitter.split; i++) {
        const a = u.slot + i * 2.094, m = add(s, 'drone', 1, u.x + cos(a) * 5, u.y + sin(a) * 5);
        makeVariant(s, m, 'mite'); m.wave = true; m.vx = cos(a) * 60; m.vy = sin(a) * 60;
      }
      ev(s, { type: 'split', x: u.x, y: u.y });
    }
  }
  s.units = s.units.filter(u => !u.dead);
  if (s.mods.salvage) for (const u of dead) if (u.kind === 'drone' && u.v !== 'mite' && u.killedBy === 0 && s.rng.next() < s.mods.salvage) {
    const n = add(s, 'fighter', 0, u.x, u.y); n.flash = 0.4; ev(s, { type: 'merge', x: n.x, y: n.y, kind: 'fighter', ax: n.x, ay: n.y, bx: n.x, by: n.y });
  }
  if (dead.some(u => u.kind === 'core')) {
    s.phase = 'won';
    for (const u of s.units) if (u.side === 1) { u.dead = true; ev(s, { type: 'explode', x: u.x, y: u.y, kind: u.kind, side: 1, size: UNITS[u.kind].radius, late: s.rng.range(0.1, 1.2) }); }
    s.units = s.units.filter(u => !u.dead);
    ev(s, { type: 'won' });
  } else if (dead.some(u => u.kind === 'mother')) {
    s.phase = 'lost'; ev(s, { type: 'lost' });
  }
}

// ---------- reading the state ----------
export function summary(s) {
  const mine = s.units.filter(u => u.side === 0);
  const count = (k) => mine.filter(u => u.kind === k).length;
  const mother = s.units.find(u => u.kind === 'mother'), core = s.units.find(u => u.kind === 'core');
  return {
    phase: s.phase, t: +s.t.toFixed(2), tick: s.tick,
    ore: s.player.ore, outFlow: s.mods.outFlow || 0, outOre: s.player.stats.outpost || 0, crystal: s.player.crystal, queue: s.player.queue.map(q => q.kind),
    miners: count('miner'), fighters: count('fighter'), heavies: mine.filter(u => mkOf(u.kind) === 2).length, elites: mine.filter(u => mkOf(u.kind) === 3).length, // every Mk II / Mk III, branches too (PER-322)
    mother: s.mother || 'prospector', alloy: s.player.alloy ?? null, scrap: s.player.scrap ?? null, cache: s.cache ? Math.round(s.player.cache) : null, wrecks: s.wrecks ? s.wrecks.length : null, mines: s.mines ? s.mines.length : 0, flares: s.units.filter(u => u.kind === 'flare').length, convoys: s.units.filter(u => u.kind === 'convoy').length, ships: Object.fromEntries(FIGHTERS.map(k => [k, count(k)])), dome: s.player.domeMax ? Math.round(s.player.dome) : null,
    power: mine.filter(isFighter).reduce((a, u) => a + TIER[u.kind], 0),
    motherHp: mother ? Math.round(mother.hp) : 0, coreHp: core ? Math.round(core.hp) : 0,
    spines: s.units.filter(u => u.kind === 'spine' || u.kind === 'mortar').length, mortars: s.units.filter(u => u.kind === 'mortar').length,
    bossPhase: s.hive.phase || 0, shieldUp: +(s.hive.shieldUp || 0).toFixed(1), shieldIn: +(s.hive.shieldIn || 0).toFixed(1), regrowing: (s.hive.regrow || []).length,
    harvesters: s.units.filter(u => u.kind === 'harvester').length, enraged: s.hive.enraged, boss: !!s.level.boss,
    drones: s.units.filter(u => u.kind === 'drone').length,
    overdrive: Math.round(s.player.overdrive), odMode: s.player.odMode || 'burst', odLeft: +s.player.odLeft.toFixed(2), odTotal: +s.player.odTotal.toFixed(2), formation: s.player.formation, stance: stanceOf(s.player), rdrones: s.rdrones.length, eliteAlive: s.units.filter(u => u.elite).length,
    auto: { ...s.player.auto }, plan: s.player.plan, autoLock: s.autoLock, order: { ...s.player.order }, recall: s.player.recall, waves: s.hive.waves, nextWave: +s.hive.waveT.toFixed(1), nextWaveSize: Math.round(s.hive.waveSize),
    field: Object.keys(s.player.field || {}), stats: { ...s.player.stats }, ai: { level: s.mods.ai || 0, hint: s.player.hint && s.player.hint.until > s.t ? s.player.hint.text : '', acts: s.player.aiActs || 0, defending: !!s.player.aiDefending },
  };
}

// Fingerprint of the whole state, for lockstep checks (PER-296): every number of every unit, rock, shot, drone,
// the generator state and the player, mixed bit by bit (exact doubles, no rounding), so one tiny difference shows.
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
export function hash(s) {
  let h = 2166136261;
  const word = (w) => { h ^= w; h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 15; };
  const num = (n) => { F64[0] = n; word(U32[0]); word(U32[1]); };
  const str = (v) => { for (let i = 0; i < v.length; i++) word(v.charCodeAt(i)); word(0x9e37); };
  const mixAny = (v) => {
    if (typeof v === 'number') num(v);
    else if (typeof v === 'string') str(v);
    else if (typeof v === 'boolean') word(v ? 1 : 2);
    else if (v && typeof v === 'object') { for (const k of Object.keys(v).sort()) { str(k); mixAny(v[k]); } }
    else word(3);
  };
  mixAny(s.rng.state ? s.rng.state() : 0);
  num(s.tick); num(s.t); str(s.phase); num(s.nextId);
  mixAny(s.player); mixAny(s.hive);
  for (const list of [s.units, s.rocks, s.shots, s.rdrones]) { word(list.length); for (const u of list) mixAny(u); }
  for (const list of [s.wrecks, s.mines]) if (list) { word(list.length); for (const u of list) mixAny(u); } // PER-341: only duels that have them
  return (h >>> 0).toString(16).padStart(8, '0');
}
