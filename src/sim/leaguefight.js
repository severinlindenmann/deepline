// Ghost League fight (PER-417): two lines shoot by themselves, front ship hit first. Pure and deterministic like duel.js:
// no DOM, no Math.random, no clock, fixed step. Same (fleetA, fleetB, seed, Overdrive tick) gives the same fight (hash).
import { LEAGUE, LSHIPS, LSYSTEMS, LMOTHERS, SP, LFIGHT } from './data/league.js';
import { makeRng } from './rng.js';

const sysOf = (fleet) => (fleet.systems || []).map(k => LSYSTEMS[k]).filter(Boolean);
const has = (fleet, key) => (fleet.systems || []).includes(key);

// What a ship card shows: base times merge level, stacked copies, and the systems that count everywhere in the line.
export function cardStats(ship, systems = []) {
  const d = LSHIPS[ship.k], f = LEAGUE.mk[ship.mk] || 1, n = ship.n || 0;
  let atk = Math.round(d.atk * f) + n * LEAGUE.stackBonus.atk, hull = Math.round(d.hull * f) + n * LEAGUE.stackBonus.hull, rate = d.rate, armour = d.sp === 'armour' ? SP.armour * ship.mk : 0;
  for (const key of systems) {
    const s = LSYSTEMS[key]; if (!s) continue;
    if (s.all) { atk += s.all.atk || 0; hull += s.all.hull || 0; }
    if (s.boost && s.boost.kinds.includes(ship.k)) { atk += s.boost.atk || 0; hull += s.boost.hull || 0; if (s.boost.rate) rate *= s.boost.rate; }
    if (s.wall && (ship.k === 'bulwark' || ship.k === 'warden')) { armour += s.wall.armour; hull += s.wall.hull; }
  }
  return { atk, hull, rate, armour };
}
export const shipName = (ship) => ship.mk >= 3 ? LSHIPS[ship.k].mk3 : LSHIPS[ship.k].name + (ship.mk === 2 ? ' Mk II' : '');

function unit(f, side, ship, fleet, mini) {
  const id = ++f.nextId;
  if (mini) {
    const hv = (sysOf(fleet).find(s => s.hive) || {}).hive || { atk: 0, hull: 0 }, mk = mini.mk || 1;
    return keep(f, { id, side, k: 'swarmling', mk, name: 'Swarmling', sp: '', atk: SP.splitAtk * mk + hv.atk, hp: SP.splitHull * mk + hv.hull, maxhp: SP.splitHull * mk + hv.hull, rate: 1.0, cd: 0.4, armour: 0, mini: true, dealt: 0, taken: 0, kills: 0, spawns: 0 });
  }
  const c = cardStats(ship, fleet.systems);
  return keep(f, { id, side, k: ship.k, mk: ship.mk, name: shipName(ship), sp: LSHIPS[ship.k].sp, atk: c.atk, hp: c.hull, maxhp: c.hull, rate: c.rate, cd: 0, armour: c.armour, mini: false, dealt: 0, taken: 0, kills: 0, spawns: 0, spawnT: SP.spawnEvery });
}
const keep = (f, u) => { f.all.push(u); return u; };

// fleet = { mother, line: [ship | null, ...] (index 0 = front), systems: [keys], name }
export function createFight(fleetA, fleetB, seed = 1) {
  const f = { t: 0, tick: 0, seed, rng: makeRng(seed), nextId: 0, all: [], phase: 'play', winner: -1, events: [], log: [], fleets: [fleetA, fleetB], sides: [] };
  for (let s = 0; s < 2; s++) {
    const fleet = s ? fleetB : fleetA, m = LMOTHERS[fleet.mother] || {};
    const line = (fleet.line || []).filter(Boolean).map(sh => unit(f, s, sh, fleet));
    if (line.length && m.frontHull) { const u = line[0], add = Math.round(u.maxhp * m.frontHull); u.hp += add; u.maxhp += add; }
    for (const sy of sysOf(fleet)) {
      if (sy.front && line.length) { line[0].atk += sy.front.atk || 0; line[0].hp += sy.front.hull || 0; line[0].maxhp += sy.front.hull || 0; }
      if (sy.back && line.length) { const u = line[line.length - 1]; u.atk += sy.back.atk || 0; u.hp += sy.back.hull || 0; u.maxhp += sy.back.hull || 0; }
    }
    // rally: the neighbours of a Flare hit harder for the whole fight
    const add = line.map(() => 0);
    line.forEach((u, i) => { if (u.sp === 'rally') { const r = SP.rally * u.mk; if (i > 0) add[i - 1] += r; if (i < line.length - 1) add[i + 1] += r; } });
    line.forEach((u, i) => { u.atk += add[i]; });
    if (has(fleet, 'brood')) for (let i = line.length - 1; i >= 0; i--) if (line[i].k === 'swarmer') line.splice(i, 0, unit(f, s, null, fleet, { mk: line[i].mk }));
    line.forEach((u, i) => { u.cd = LFIGHT.firstShot + i * LFIGHT.stagger; });
    const od = (sysOf(fleet).find(x => x.od && x.od.recharge) || {}).od, cool = (sysOf(fleet).find(x => x.od && x.od.taken) || {}).od;
    f.sides.push({ line, lost: 0, revived: false, od: { used: false, uses: 0, next: LFIGHT.od.from, readyAt: LFIGHT.od.from, left: 0, at: -1, time: LFIGHT.od.time, recharge: od ? od.recharge : LFIGHT.od.recharge, taken: cool ? cool.taken : LFIGHT.od.taken, focus: 0 }, echo: has(fleet, 'echo'), chain: has(fleet, 'chainlink'), medbay: (sysOf(fleet).find(x => x.medbay) || {}).medbay || 1, carrier: !!(LMOTHERS[fleet.mother] || {}).revive, fleet, start: line.length });
  }
  // mines go off before the first shot
  for (let s = 0; s < 2; s++) for (const u of [...f.sides[s].line]) if (u.sp === 'mines') for (const e of [...f.sides[1 - s].line]) hit(f, e, SP.mines * u.mk, u, 'mine');
  checkEnd(f);
  return f;
}

const sudden = (f) => f.t < LFIGHT.suddenAt ? 1 : 2 ** (1 + Math.floor((f.t - LFIGHT.suddenAt) / LFIGHT.suddenEvery));
const ev = (f, e) => { e.t = +f.t.toFixed(2); f.events.push(e); };

function target(enemy, snipe, focus) {
  const L = enemy.line; if (!L.length) return null;
  if (focus) { const u = L.find(x => x.id === focus); if (u) return u; } // Overdrive focus beats taunt and snipe
  if (snipe) return L[L.length - 1];
  return L.find(u => u.sp === 'taunt') || L[0];
}

function hit(f, u, dmg, src, how = 'shot', depth = 0) {
  if (u.hp <= 0) return;
  const side = f.sides[u.side];
  if (side.od.left > 0) dmg = Math.ceil(dmg * side.od.taken);
  dmg = Math.max(1, dmg - u.armour);
  u.hp -= dmg; u.taken += dmg; if (src) src.dealt += dmg;
  ev(f, { type: 'hit', id: u.id, side: u.side, dmg, how, by: src ? src.id : 0 });
  if (u.hp <= 0) { if (src) src.kills++; kill(f, u, src, depth); }
}

function kill(f, u, src, depth) {
  const side = f.sides[u.side], i = side.line.indexOf(u);
  if (i < 0) return;
  side.line.splice(i, 1); side.lost++;
  ev(f, { type: 'die', id: u.id, side: u.side, k: u.k, mini: u.mini });
  if (u.sp === 'splits') { const kids = Array.from({ length: SP.splitCount }, () => unit(f, u.side, null, side.fleet, { mk: u.mk })); side.line.splice(i, 0, ...kids); for (const k of kids) ev(f, { type: 'spawn', id: k.id, side: u.side, from: u.id }); }
  if (side.carrier && !side.revived && !u.mini) { side.revived = true; const b = unit(f, u.side, { k: u.k, mk: 1, n: 0 }, side.fleet); b.hp = Math.max(1, Math.round(b.maxhp * (LMOTHERS[side.fleet.mother].revive || 1))); b.cd = 1; side.line.push(b); ev(f, { type: 'revive', id: b.id, side: u.side, from: u.id }); }
  if (side.echo && !u.mini && depth < 3) { const e = target(f.sides[1 - u.side], u.sp === 'snipe'); if (e) { ev(f, { type: 'shot', id: u.id, side: u.side, to: e.id, echo: true }); hit(f, e, u.atk * sudden(f), null, 'echo', depth + 1); } }
}

function fire(f, u) {
  const me = f.sides[u.side], foe = f.sides[1 - u.side], t = target(foe, u.sp === 'snipe', me.od.left > 0 ? me.od.focus : 0);
  if (!t) return;
  const dmg = u.atk * sudden(f);
  ev(f, { type: 'shot', id: u.id, side: u.side, to: t.id, sp: u.sp });
  const next2 = foe.line.slice(foe.line.indexOf(t) + 1);
  hit(f, t, dmg, u);
  if (u.sp === 'pierce') { const n = me.chain ? 2 : 1; for (const b of next2.slice(0, n)) hit(f, b, Math.ceil(dmg * SP.pierceFrac), u, 'pierce'); }
  else if (u.sp === 'chain') { const n = SP.chainJumps + (me.chain ? 1 : 0); for (const b of next2.slice(0, n)) hit(f, b, Math.ceil(dmg * SP.chainFrac), u, 'chain'); }
  if (u.sp === 'repair') {
    const i = me.line.indexOf(u), a = i > 0 ? me.line[i - 1] : u, heal = SP.repair * u.mk * me.medbay;
    if (a && a.hp > 0 && a.hp < a.maxhp) { const h = Math.min(heal, a.maxhp - a.hp); a.hp += h; ev(f, { type: 'heal', id: a.id, side: a.side, by: u.id, amount: h }); }
  }
}

// The live choice: Overdrive on an enemy ship you pick. For 3 s every ship of yours fires twice as fast at that ship
// (past taunt, snipers too); pierce and chain still jump on. It recharges, so a fight has a few of these choices.
export function command(f, cmd) {
  if (f.phase !== 'play' || !cmd || cmd.type !== 'od') return false;
  const sd = cmd.side || 0, side = f.sides[sd], foe = f.sides[1 - sd];
  if (!canOverdrive(f, sd)) return false;
  const focus = foe.line.some(u => u.id === cmd.target) ? cmd.target : (foe.line[0] || {}).id || 0;
  side.od.used = true; side.od.uses++; side.od.left = side.od.time; side.od.at = f.tick; side.od.focus = focus; side.od.next = f.t + side.od.recharge;
  f.log.push({ tick: f.tick, side: sd, type: 'od', target: focus });
  ev(f, { type: 'od', side: sd, target: focus });
  return true;
}
// Overdrive recharges (Severin persona: one tap per fight left too much watching): ready again some seconds after each use.
export const canOverdrive = (f, side = 0) => f.phase === 'play' && f.sides[side].od.left <= 0 && f.t >= f.sides[side].od.next;
// The ghost (and a bot or Skip) fires Overdrive by a fixed rule: when its front ship drops under half hull, or at 9 s.
// The rule (ghost, bots, Skip): when its front drops under half hull, or a few seconds after it is ready, on the enemy ship that hits hardest.
export function autoOverdrive(f, side) {
  const s = f.sides[side], fr = s.line[0];
  if (!canOverdrive(f, side) || !((fr && fr.hp < fr.maxhp * LFIGHT.od.ghostFrontBelow) || f.t >= s.od.next + LFIGHT.od.ghostWait)) return;
  const foe = f.sides[1 - side].line, best = foe.reduce((a, u) => (!a || u.atk / u.rate > a.atk / a.rate ? u : a), null);
  command(f, { type: 'od', side, target: best ? best.id : 0 });
}

function checkEnd(f) {
  const a = f.sides[0].line.length, b = f.sides[1].line.length;
  if (a && b && f.t < LFIGHT.maxT) return;
  if (a && b) { const ha = f.sides[0].line.reduce((s, u) => s + u.hp, 0), hb = f.sides[1].line.reduce((s, u) => s + u.hp, 0); f.winner = ha > hb ? 0 : hb > ha ? 1 : -1; }
  else f.winner = a ? 0 : b ? 1 : -1;
  f.phase = f.winner === 0 ? 'won' : f.winner === 1 ? 'lost' : 'draw';
  ev(f, { type: 'end', winner: f.winner });
}

// One fixed step. auto = [side 0 uses the rule, side 1 uses the rule] (the ghost always does).
export function step(f, auto = [false, true]) {
  if (f.phase !== 'play') return;
  // the rule's Overdrive first, at the same tick a tap between steps would be logged, so a log replays exactly
  for (let s = 0; s < 2; s++) if (auto[s]) autoOverdrive(f, s);
  f.t += LFIGHT.dt; f.tick++;
  const order = f.tick % 2 ? [0, 1] : [1, 0];
  for (const s of order) {
    const side = f.sides[s], fast = side.od.left > 0 ? LFIGHT.od.fire : 1;
    if (side.od.left > 0) side.od.left = Math.max(0, side.od.left - LFIGHT.dt);
    for (const u of [...side.line]) {
      if (u.hp <= 0) continue;
      u.cd -= LFIGHT.dt * fast;
      if (u.cd <= 0) { u.cd += u.rate; fire(f, u); if (!f.sides[1 - s].line.length) break; }
      if (u.sp === 'spawn' && u.spawns < SP.spawnMax) {
        u.spawnT -= LFIGHT.dt;
        if (u.spawnT <= 0) { u.spawnT += SP.spawnEvery; u.spawns++; const k = unit(f, s, null, side.fleet, { mk: u.mk }); side.line.unshift(k); ev(f, { type: 'spawn', id: k.id, side: s, from: u.id }); }
      }
    }
  }
  checkEnd(f);
}

// Whole fight at once (bots, balance, Skip): odTick = the tick the player fired Overdrive (-1 = never, 'auto' = by the rule).
// odTick: 'auto' (the rule), -1 (never), a tick number (with odTarget), or the fight's own log of taps [{ tick, target }].
export function runFight(fleetA, fleetB, seed = 1, odTick = 'auto', odTarget = 0) {
  const f = createFight(fleetA, fleetB, seed), plan = Array.isArray(odTick) ? odTick : typeof odTick === 'number' ? [{ tick: odTick, target: odTarget }] : [];
  while (f.phase === 'play') {
    for (const o of plan) if (o.tick === f.tick) command(f, { type: 'od', side: 0, target: o.target });
    step(f, [odTick === 'auto', true]);
    f.events.length = 0;
  }
  return f;
}

// What each ship of a fleet brings into the fight (position bonuses, rally, mothership included), by compact line index.
export function lineStats(fleet) {
  const f = createFight(fleet, { mother: 'prospector', line: [], systems: [] }, 1);
  return f.all.filter(u => u.side === 0 && !u.mini).map(u => ({ atk: u.atk, hull: u.maxhp }));
}

// One line on the result screen: why this fight went the way it did.
export function whyLine(f) {
  const best = (side) => { const st = f.all.filter(u => u.side === side && !u.mini); return st.length ? st.reduce((a, b) => b.dealt > a.dealt ? b : a) : null; };
  const me = best(0), them = best(1), t = Math.round(f.t);
  if (f.phase === 'won') return me ? `Won in ${t} s: your ${me.name} did the most damage (${me.dealt}${me.kills ? `, ${me.kills} kill${me.kills > 1 ? 's' : ''}` : ''}).` : `Won in ${t} s.`;
  if (f.phase === 'lost') return them ? `Lost in ${t} s: their ${them.name} did ${them.dealt} damage${them.sp ? ` (${them.sp})` : ''}. ${f.sides[1].line.length === 1 ? '1 of their ships was' : `${f.sides[1].line.length} of their ships were`} left.` : `Lost in ${t} s.`;
  return `Draw after ${t} s: both lines ran out at the same time. No heart lost.`;
}

// Under the result line: ship counts, damage dealt, and one tip that says what to change (from the ship that beat you).
const TIPS = {
  snipe: 'Their snipers shot your back ship: give your last ship more hull (Rear Guns) or bring a Longbow of your own.',
  splits: 'Their Swarmers split into more ships: Lancers (pierce) and Rail Lancers (chain) hit several at once.',
  armour: 'Their armour ate your small shots: big single hits (Anvil, Longbow, Mk II ships) beat armour.',
  taunt: 'Their Warden made you shoot it first: Longbows aim past it at the back.',
  heavy: 'Their Anvil hits hard but slowly: a tough front ship with armour (Bulwark) soaks its shots.',
  pierce: 'Their Lancers hit two ships at once: fewer, tougher ships do better.',
  chain: 'Their Rail Lancer jumps along your line: fewer, tougher ships do better.',
  repair: 'Their Mender kept repairing the front: hit harder, or snipe the Mender at the back.',
  spawn: 'Their Matron kept launching swarmlings: pierce and chain clear small ships fast.',
  mines: 'Their mines hit every ship at the start: fewer, tougher ships lose less to mines.',
  rally: 'Their Flare made its neighbours hit harder: snipe it with a Longbow.',
};
export function fightFacts(f) {
  const dealt = (s) => f.all.filter(u => u.side === s).reduce((a, u) => a + u.dealt, 0);
  const start = [f.sides[0].start, f.sides[1].start], facts = { ships: start, dealt: [dealt(0), dealt(1)], tip: '' };
  if (f.phase === 'lost') {
    const them = f.all.filter(u => u.side === 1 && !u.mini).reduce((a, b) => (!a || b.dealt > a.dealt ? b : a), null);
    if (start[0] < start[1]) facts.tip = `They had more ships (${start[1]} against your ${start[0]}): fill every slot, an empty slot is wasted.`;
    else if (them && TIPS[them.sp]) facts.tip = TIPS[them.sp];
    else facts.tip = 'Merge copies into a Mk II: it has double attack and hull.';
  } else if (f.phase === 'won') facts.tip = 'Next: merge your best ship, or add a system that fits your line.';
  return facts;
}

export function hash(f) {
  let h = 2166136261 >>> 0;
  const add = (x) => { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } };
  add(f.tick); add(f.phase);
  for (const s of f.sides) for (const u of s.line) { add(u.k); add(u.hp); add(u.cd.toFixed(3)); }
  return h.toString(16);
}
