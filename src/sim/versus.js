// Live 1v1 duel simulation (PER-309). Pure like duel.js: no DOM, no Math.random, no clock, only dmath for angles.
// Two motherships, left (side 0) and right (side 1), on a mirrored ore field. No hive: the rival is the enemy.
// Both browsers run this with the same seed and the same commands per tick (lockstep), so they get the same game.
// The player of a side changes the game only through command(s, side, cmd); every command is logged with its tick.
import { makeRng } from './rng.js';
import { sin, cos, atan2, hypot } from './dmath.js';
import { setFormation, setStance, stanceTarget, stanceOf, breakOff } from './stance.js';
import { UNITS, MERGES, OVERDRIVE, WORLD, COMBAT, REPAIR, FORMATIONS, VERSUS } from './data.js';

export const DT = 1 / 60;
const FIGHTERS = ['fighter', 'heavy', 'elite'];
const TIER = { fighter: 1, heavy: 3, elite: 8 };
const V = VERSUS;
export const isFighter = (u) => FIGHTERS.includes(u.kind);
const AUTO_KEYS = ['build', 'merge', 'attack', 'recall'];

function newPlayer(side) {
  const mx = side ? WORLD.w - V.mother.x : V.mother.x, dir = side ? -1 : 1;
  return {
    side, ore: V.start.ore, crystal: V.start.crystal, queue: [],
    order: { x: mx + dir * 70, y: V.mother.y, targetId: 0, mode: 'move' },
    overdrive: 0, odLeft: 0, odTotal: OVERDRIVE.time, recall: false, formation: 'wall',
    auto: { build: false, merge: false, attack: false, recall: false }, autoNext: 0, autoAttacking: false,
    stats: { built: 0, merged: 0, kills: 0, lost: 0, ore: 0, crystal: 0 },
  };
}

export function createVersus(seed) {
  const s = {
    versus: true, seed, rng: makeRng(seed), mods: {}, level: { name: 'Live duel', versus: true },
    t: 0, tick: 0, phase: 'play', winner: -1, nextId: 1,
    units: [], rocks: [], shots: [], events: [], log: [], rdrones: [],
    players: [newPlayer(0), newPlayer(1)],
  };
  makeField(s);
  for (const side of [0, 1]) {
    const mx = side ? WORLD.w - V.mother.x : V.mother.x, dir = side ? -1 : 1;
    add(s, 'mother', side, mx, V.mother.y);
    for (let i = 0; i < V.start.miners; i++) add(s, 'miner', side, mx + dir * 18, V.mother.y - 10 + i * 20);
  }
  return s;
}

// Rocks for the left half, then the same rocks mirrored for the right half: a fair field.
function makeField(s) {
  const f = V.field, r = s.rng, half = [];
  const clash = (x, y, rad, gap) => half.some(o => hypot(o.x - x, o.y - y) < o.r + rad + gap);
  let tries = 0;
  while (half.filter(o => o.kind === 'ore').length < f.rocks && tries++ < 2000) {
    const x = r.range(f.x0, f.x1), y = r.range(f.y0, f.y1), rad = r.range(6, 14);
    if (clash(x, y, rad, 10)) continue;
    half.push({ x, y, r: rad, ore: Math.round(rad * 7), kind: 'ore', look: r.int(0, 1e6) });
  }
  tries = 0;
  while (half.filter(o => o.kind === 'crystal').length < f.crystals && tries++ < 2000) {
    const x = r.range(255, 300), y = r.range(f.y0 + 20, f.y1 - 20), rad = r.range(7, 9);
    if (clash(x, y, rad, 12)) continue;
    half.push({ x, y, r: rad, ore: 2, kind: 'crystal', look: r.int(0, 1e6) });
  }
  for (const side of [0, 1]) for (const o of half) {
    s.rocks.push({ id: s.nextId++, x: side ? WORLD.w - o.x : o.x, y: o.y, r: o.r, ore: o.ore, max: o.ore, kind: o.kind, look: o.look + side, side });
  }
}

function add(s, kind, side, x, y) {
  const d = UNITS[kind];
  const u = { id: s.nextId++, kind, side, x, y, vx: 0, vy: 0, hp: d.hp, maxhp: d.hp, shield: d.shield || 0,
    cd: s.rng.range(0, 0.4), target: 0, state: 'seek', cargo: 0, cargoKind: 'ore', rockId: 0, mineT: 0,
    face: side === 0 ? 1 : -1, aimT: 0, lock: 0, elite: 0, fx: 0, fy: 0, flash: 0, born: s.t, slot: s.rng.next() * Math.PI * 2 };
  s.units.push(u);
  return u;
}

const byId = (s, id) => s.units.find(u => u.id === id);
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);
const ev = (s, e) => { e.t = s.t; s.events.push(e); };
const motherOf = (s, side) => s.units.find(u => u.kind === 'mother' && u.side === side);

// ---------- commands ----------
export function command(s, side, cmd) {
  if (s.phase !== 'play' || (side !== 0 && side !== 1)) return false;
  const ok = applyCmd(s, side, cmd);
  if (ok && !cmd.auto) s.log.push({ tick: s.tick, side, ...cmd });
  return ok;
}

function applyCmd(s, side, c) {
  const P = s.players[side], mother = motherOf(s, side);
  if (!mother || !c) return false;
  if (c.type === 'build') {
    const d = UNITS[c.kind];
    if (!d || !d.cost || (c.kind !== 'fighter' && c.kind !== 'miner') || P.ore < d.cost || P.queue.length >= 5) return false;
    P.ore -= d.cost; P.queue.push({ kind: c.kind, left: d.build, total: d.build });
    return true;
  }
  if (c.type === 'merge') return doMerge(s, side);
  if (c.type === 'order') {
    if (typeof c.x !== 'number' || typeof c.y !== 'number') return false;
    const hit = s.units.filter(u => u.side !== side && dist(u, c) < UNITS[u.kind].radius + 10).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const same = !hit && P.order.mode === 'move' && hypot(P.order.x - c.x, P.order.y - c.y) < 25; // the same spot again is no new break-off
    P.order = { x: c.x, y: c.y, targetId: hit ? hit.id : 0, mode: hit ? 'attack' : 'move' };
    if (!hit && !same) breakOff(s, P, side); // a move click: ships that are fighting let go (stance.js)
    if (!c.auto) P.manualUntil = s.t + 6;
    ev(s, { type: 'order', x: c.x, y: c.y, attack: !!hit, side });
    return true;
  }
  if (c.type === 'retreat') {
    P.recall = !P.recall;
    ev(s, { type: 'order', x: mother.x, y: mother.y, attack: false, recall: true, on: P.recall, side });
    return true;
  }
  if (c.type === 'auto') {
    const keys = c.key === 'all' ? AUTO_KEYS : AUTO_KEYS.filter(k => k === c.key);
    if (!keys.length) return false;
    const on = c.on === undefined ? !keys.every(k => P.auto[k]) : !!c.on;
    for (const k of keys) P.auto[k] = on;
    return true;
  }
  if (c.type === 'formation') {
    if (!setFormation(P, c.key)) return false;
    ev(s, { type: 'formation', key: c.key, x: mother.x, y: mother.y, side });
    return true;
  }
  if (c.type === 'stance') {
    if (!setStance(P, c.key)) return false;
    ev(s, { type: 'stance', key: c.key, x: mother.x, y: mother.y, side });
    return true;
  }
  if (c.type === 'overdrive') {
    if (P.overdrive < OVERDRIVE.max || P.odLeft > 0) return false;
    P.overdrive = 0; P.odLeft = P.odTotal; ev(s, { type: 'overdrive', side });
    return true;
  }
  return false;
}

export function mergeOptions(s, side) {
  const out = [];
  for (const m of MERGES) {
    const n = s.units.filter(u => u.side === side && u.kind === m.from).length;
    if (n >= 2 && s.players[side].crystal >= m.crystal) out.push(m);
  }
  return out;
}

function doMerge(s, side) {
  const opts = mergeOptions(s, side);
  if (!opts.length) return false;
  const m = opts[opts.length - 1];
  const list = s.units.filter(u => u.side === side && u.kind === m.from);
  let best = null, bd = 1e9;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const d = dist(list[i], list[j]); if (d < bd) { bd = d; best = [list[i], list[j]]; }
  }
  const [a, b] = best;
  s.units = s.units.filter(u => u !== a && u !== b);
  s.players[side].crystal -= m.crystal;
  const n = add(s, m.to, side, (a.x + b.x) / 2, (a.y + b.y) / 2);
  n.flash = 0.4; s.players[side].stats.merged++;
  ev(s, { type: 'merge', x: n.x, y: n.y, kind: m.to, ax: a.x, ay: a.y, bx: b.x, by: b.y, side });
  return true;
}

// Autopilot for one side: build, merge, attack the rival when strong enough, pull miners home when ships come near.
function autoThink(s, side) {
  const P = s.players[side], A = P.auto, AU = V.auto;
  if (!AUTO_KEYS.some(k => A[k]) || s.t < P.autoNext) return;
  P.autoNext = s.t + AU.every;
  const mother = motherOf(s, side), enemy = motherOf(s, 1 - side);
  if (!mother || !enemy) return;
  const mine = s.units.filter(u => u.side === side);
  const miners = mine.filter(u => u.kind === 'miner').length;
  const power = mine.filter(isFighter).reduce((a, u) => a + TIER[u.kind], 0);
  const auto = (c) => applyCmd(s, side, { ...c, auto: true });
  if (A.build) {
    if (miners + P.queue.filter(q => q.kind === 'miner').length < AU.miners && P.queue.length === 0) auto({ type: 'build', kind: 'miner' });
    else if (P.queue.length < 2) auto({ type: 'build', kind: 'fighter' });
  }
  if (A.merge && mergeOptions(s, side).length) doMerge(s, side);
  if (A.attack && s.t >= (P.manualUntil || 0)) {
    const near = s.units.filter(u => u.side !== side && isFighter(u) && dist(u, mother) < AU.homeRange).length;
    const home = { x: Math.round(mother.x + (side ? -40 : 40)), y: Math.round(mother.y) };
    let to = home;
    if (!near && (power >= AU.attackPower || (P.autoAttacking && power >= AU.keepAttack))) to = { x: Math.round(enemy.x), y: Math.round(enemy.y) };
    P.autoAttacking = to !== home;
    if (!(P.order.x === to.x && P.order.y === to.y)) auto({ type: 'order', x: to.x, y: to.y });
  }
  if (A.recall) {
    const danger = s.units.some(e => e.side !== side && isFighter(e) && mine.some(m => m.kind === 'miner' && dist(m, e) < 60));
    if (danger !== P.recall) auto({ type: 'retreat' });
  }
}

// ---------- one fixed step ----------
export function step(s) {
  if (s.phase !== 'play') { s.t += DT; return; }
  s.t += DT; s.tick++;
  for (const side of [0, 1]) {
    const P = s.players[side], mother = motherOf(s, side);
    if (P.queue.length && mother) {
      const q = P.queue[0]; q.left -= DT;
      if (q.left <= 0) {
        P.queue.shift();
        const dir = side ? -1 : 1;
        const u = add(s, q.kind, side, mother.x + dir * 22, mother.y + (q.kind === 'miner' ? 9 : -2));
        u.vx = 60 * dir; P.stats.built++;
        ev(s, { type: 'launch', x: u.x, y: u.y, kind: q.kind, side });
      }
    }
    if (P.odLeft > 0) P.odLeft = Math.max(0, P.odLeft - DT);
    else P.overdrive = Math.min(OVERDRIVE.max, P.overdrive + OVERDRIVE.perSecond * DT);
    autoThink(s, side);
  }
  planFormation(s, 0); planFormation(s, 1);
  for (const u of s.units) think(s, u);
  separate(s);
  for (const side of [0, 1]) { // repair field while the miners are recalled
    const mother = motherOf(s, side), P = s.players[side], f = REPAIR[0];
    if (mother && P.recall) for (const u of s.units) if (u.side === side && u !== mother && u.hp < u.maxhp && dist(u, mother) < f.radius) u.hp = Math.min(u.maxhp, u.hp + f.rate * DT);
  }
  if (s.t >= V.sudden) for (const u of s.units) if (u.kind === 'mother') hurt(s, u, V.decay * DT, -1);
  for (const u of s.units) {
    const P = s.players[u.side], od = P.odLeft > 0;
    const sp = UNITS[u.kind].speed * (od && isFighter(u) ? OVERDRIVE.speed : 1) * (u.kind === 'miner' && P.recall ? COMBAT.recallSpeed : 1);
    const v = hypot(u.vx, u.vy);
    if (v > sp && v > 0) { u.vx *= sp / v; u.vy *= sp / v; }
    u.x += u.vx * DT; u.y += u.vy * DT;
    u.x = Math.max(4, Math.min(WORLD.w - 4, u.x)); u.y = Math.max(4, Math.min(WORLD.h - 4, u.y));
    if (u.aimT > 0) u.aimT -= DT;
    else if (Math.abs(u.vx) > 2) u.face = u.vx > 0 ? 1 : -1;
    if (u.flash > 0) u.flash -= DT;
  }
  moveShots(s);
  cleanup(s);
}

function planFormation(s, side) {
  const key = s.players[side].formation, F = FORMATIONS[key];
  const fl = s.units.filter(u => u.side === side && isFighter(u)), n = fl.length;
  fl.forEach((u, i) => {
    if (key === 'ring') { const a = i / n * Math.PI * 2 + s.t * 0.25; u.fx = cos(a) * F.orbit; u.fy = sin(a) * F.orbit; }
    else if (key === 'wall') { u.fx = 0; u.fy = (i - (n - 1) / 2) * 8; }
    else { const k = Math.ceil(i / 2); u.fx = 14 - k * 7; u.fy = (i % 2 ? 1 : -1) * k * 6; }
  });
}

function steer(u, x, y, speed, arrive = 8) {
  const dx = x - u.x, dy = y - u.y, d = hypot(dx, dy) || 1;
  const k = d < arrive ? d / arrive : 1;
  u.vx += ((dx / d) * speed * k - u.vx) * 0.12;
  u.vy += ((dy / d) * speed * k - u.vy) * 0.12;
}

function nearestEnemy(s, u, maxd, filter) {
  let best = null, bd = maxd;
  for (const o of s.units) {
    if (o.side === u.side || o.dead || (filter && !filter(o))) continue;
    const d = dist(u, o); if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// Fighters first, then miners, the mothership last (it is big and slow to kill).
const PRIORITY = { fighter: 0, heavy: 0, elite: 0, miner: 18, mother: 60 };
function bestTarget(s, u, maxd, from = u) {
  let best = null, bs = 1e9;
  for (const o of s.units) {
    if (o.side === u.side || o.dead) continue;
    const d = dist(from, o); if (d > maxd) continue;
    const sc = d + (PRIORITY[o.kind] || 0);
    if (sc < bs) { bs = sc; best = o; }
  }
  return best;
}

function fire(s, u, target, od) {
  const d = UNITS[u.kind];
  u.cd -= DT * (od ? OVERDRIVE.rate : 1);
  if (u.cd > 0 || !target || dist(u, target) > d.range) return;
  u.cd = d.rate;
  const P = s.players[u.side], fighter = isFighter(u);
  if (u.kind !== 'mother') { u.face = target.x >= u.x ? 1 : -1; u.aimT = COMBAT.aimTime; }
  const dmg = d.dmg * (fighter ? FORMATIONS[P.formation].dmg : 1);
  if (u.kind === 'mother') {
    hurt(s, target, dmg, u.side);
    ev(s, { type: 'beam', x: u.x + (u.side ? -10 : 10), y: u.y - 6, tx: target.x, ty: target.y, side: u.side });
    return;
  }
  const a = atan2(target.y - u.y, target.x - u.x), sp = 230;
  s.shots.push({ x: u.x, y: u.y, vx: cos(a) * sp, vy: sin(a) * sp, dmg, side: u.side, life: d.range / sp * 1.4, kind: u.kind, chain: d.chain || 0 });
  ev(s, { type: 'shot', x: u.x, y: u.y, kind: u.kind, side: u.side });
}

function think(s, u) {
  const d = UNITS[u.kind], P = s.players[u.side], mother = motherOf(s, u.side), od = P.odLeft > 0;
  if (u.kind === 'mother') { const t = nearestEnemy(s, u, d.range); u.lock = t ? t.id : 0; fire(s, u, t, false); u.vx = u.vy = 0; return; }
  if (u.kind === 'miner') {
    if (!mother) { u.vx *= 0.9; u.vy *= 0.9; return; }
    let rock = s.rocks.find(r => r.id === u.rockId);
    const deposit = () => {
      if (u.cargoKind === 'crystal') { P.crystal += u.cargo; P.stats.crystal += u.cargo; } else { P.ore += u.cargo; P.stats.ore += u.cargo; }
      ev(s, { type: 'deposit', x: u.x, y: u.y, n: u.cargo, kind: u.cargoKind, side: u.side }); u.cargo = 0;
    };
    if (P.recall) {
      if (u.cargo && dist(u, mother) < UNITS.mother.radius + 6) deposit();
      steer(u, mother.x + (u.side ? 6 : -6) + cos(u.slot) * 30, mother.y + sin(u.slot) * 26, d.speed, 10);
      u.state = u.cargo ? 'return' : 'seek'; return;
    }
    if (u.state === 'seek') {
      if (!rock || rock.ore <= 0) {
        const far = (r) => hypot(r.x - mother.x, r.y - mother.y) - (r.kind === 'crystal' && P.crystal < 2 ? 120 : 0);
        const want = s.rocks.filter(r => r.ore > 0).sort((a, b) => far(a) - far(b) || a.id - b.id);
        rock = want.find(r => !s.units.some(o => o !== u && o.rockId === r.id && o.state !== 'return')) || want[0];
        u.rockId = rock ? rock.id : 0;
      }
      if (!rock) { steer(u, mother.x + 30 * (u.side ? -1 : 1), mother.y, d.speed * 0.3); return; }
      if (hypot(rock.x - u.x, rock.y - u.y) < rock.r + 5) { u.state = 'mine'; u.mineT = d.mineTime; }
      else steer(u, rock.x, rock.y, d.speed);
    } else if (u.state === 'mine') {
      u.vx *= 0.85; u.vy *= 0.85;
      if (!rock || rock.ore <= 0) { u.state = 'seek'; return; }
      u.mineT -= DT;
      if (u.mineT <= 0) {
        const take = rock.kind === 'crystal' ? 1 : Math.min(d.cargo, rock.ore);
        rock.ore -= take; u.cargo = take; u.cargoKind = rock.kind; u.state = 'return';
        ev(s, { type: 'mined', x: rock.x, y: rock.y, kind: rock.kind, rock: rock.id });
      }
    } else if (u.state === 'return') {
      if (dist(u, mother) < UNITS.mother.radius + 6) { deposit(); u.state = 'seek'; }
      else steer(u, mother.x, mother.y, d.speed);
    }
    return;
  }
  // fighters: same rules as in a hive duel (docs/combat.md), aimed at the rival
  if (!mother) { u.vx *= 0.9; u.vy *= 0.9; return; }
  const o = P.order, F = FORMATIONS[P.formation];
  let tgt = o.targetId ? byId(s, o.targetId) : null;
  if (o.targetId && !tgt) { o.targetId = 0; o.mode = 'move'; }
  const { t, key } = stanceTarget(s, P, o, tgt, mother, u, d, (maxd, from) => bestTarget(s, u, maxd, from), COMBAT.engage);
  if (t) {
    const dd = dist(u, t);
    if (dd > d.range * F.near) steer(u, t.x, t.y, d.speed);
    else steer(u, t.x - cos(u.slot) * d.range * F.hold, t.y - sin(u.slot) * d.range * F.hold, d.speed * 0.6, 14);
    u.target = t.id;
  } else if (key === 'defensive') { steer(u, mother.x + u.fx, mother.y + u.fy, d.speed, 10); u.target = 0; }
  else {
    const gx = tgt ? tgt.x : o.x, gy = tgt ? tgt.y : o.y;
    const dx = gx - mother.x, dy = gy - mother.y, dl = hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
    steer(u, gx + ux * u.fx - uy * u.fy, gy + uy * u.fx + ux * u.fy, d.speed);
    u.target = 0;
  }
  const shot = t && dist(u, t) <= d.range ? t : bestTarget(s, u, d.range);
  u.lock = shot ? shot.id : 0;
  fire(s, u, shot, od);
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

function hurt(s, u, dmg, fromSide) {
  if (isFighter(u)) dmg *= FORMATIONS[s.players[u.side].formation].taken;
  if (u.shield > 0) { const k = Math.min(u.shield, dmg); u.shield -= k; dmg -= k; }
  u.hp -= dmg; if (fromSide >= 0) u.flash = 0.12;
  if (u.hp <= 0 && !u.dead) {
    u.dead = true; u.killedBy = fromSide;
    if (fromSide >= 0) {
      const K = s.players[fromSide];
      K.stats.kills++;
      if (K.odLeft <= 0) K.overdrive = Math.min(OVERDRIVE.max, K.overdrive + OVERDRIVE.perKill);
    }
  }
}

function moveShots(s) {
  for (const sh of s.shots) {
    sh.x += sh.vx * DT; sh.y += sh.vy * DT; sh.life -= DT;
    for (const u of s.units) {
      if (u.side === sh.side || u.dead) continue;
      if (hypot(u.x - sh.x, u.y - sh.y) < UNITS[u.kind].radius + 2) {
        hurt(s, u, sh.dmg, sh.side); sh.life = -1;
        ev(s, { type: 'hit', x: sh.x, y: sh.y, side: sh.side, kind: sh.kind });
        if (sh.chain) {
          const n = nearestEnemy(s, u, 50, o => o !== u);
          if (n) { hurt(s, n, Math.round(sh.dmg * 0.6), sh.side); ev(s, { type: 'chain', x: u.x, y: u.y, tx: n.x, ty: n.y }); }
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
    ev(s, { type: 'explode', x: u.x, y: u.y, kind: u.kind, side: u.side, size: UNITS[u.kind].radius });
    if (u.kind !== 'mother') s.players[u.side].stats.lost++;
  }
  s.units = s.units.filter(u => !u.dead);
  const gone = [0, 1].filter(side => dead.some(u => u.kind === 'mother' && u.side === side));
  if (gone.length) {
    s.phase = 'over';
    s.winner = gone.length === 2 ? 2 : 1 - gone[0]; // 2 = draw: both motherships fell in the same tick
    ev(s, { type: 'versusEnd', winner: s.winner });
  }
}

// ---------- reading the state ----------
// The view of one player: the same game mirrored so that the own ship is always on the left and side 0 means "mine".
// The renderer, effects and sound then work unchanged. Drawing only; never pass a view back into step().
export function viewOf(s, me) {
  const W = WORLD.w;
  const P = s.players[me];
  const phase = s.phase === 'play' ? 'play' : s.winner === me ? 'won' : 'lost';
  if (me === 0) return { ...s, player: P, rival: s.players[1], phase };
  const flip = (o) => ({ ...o, x: W - o.x, vx: -(o.vx || 0), face: -(o.face || 1), side: o.side === undefined ? undefined : 1 - o.side });
  return {
    ...s, phase, rival: s.players[0],
    player: { ...P, order: { ...P.order, x: W - P.order.x } },
    units: s.units.map(flip), shots: s.shots.map(flip), rocks: s.rocks.map(r => ({ ...r, x: W - r.x })),
  };
}
// Turn an event of the game into one for this player's view (mirrored and side-swapped for side 1).
export function viewEvent(e, me) {
  if (me === 0) return e;
  const W = WORLD.w, out = { ...e };
  for (const k of ['x', 'tx', 'ax', 'bx']) if (typeof out[k] === 'number') out[k] = W - out[k];
  if (out.side === 0 || out.side === 1) out.side = 1 - out.side;
  return out;
}
// A click in a player's view goes back to game coordinates.
export const toGame = (x, me) => (me === 1 ? WORLD.w - x : x);

export function summary(s, me) {
  const P = s.players[me], R = s.players[1 - me];
  const count = (side, k) => s.units.filter(u => u.side === side && u.kind === k).length;
  const mo = motherOf(s, me), rm = motherOf(s, 1 - me);
  const power = (side) => s.units.filter(u => u.side === side && isFighter(u)).reduce((a, u) => a + TIER[u.kind], 0);
  return {
    phase: s.phase, winner: s.winner, t: +s.t.toFixed(2), tick: s.tick, me,
    ore: P.ore, crystal: P.crystal, queue: P.queue.map(q => q.kind),
    miners: count(me, 'miner'), fighters: count(me, 'fighter'), heavies: count(me, 'heavy'), elites: count(me, 'elite'),
    power: power(me), rivalPower: power(1 - me),
    motherHp: mo ? Math.round(mo.hp) : 0, motherMax: mo ? mo.maxhp : 1, rivalHp: rm ? Math.round(rm.hp) : 0, rivalMax: rm ? rm.maxhp : 1,
    overdrive: Math.round(P.overdrive), odLeft: +P.odLeft.toFixed(2), odTotal: P.odTotal, formation: P.formation, stance: stanceOf(P),
    auto: { ...P.auto }, recall: P.recall, sudden: s.t >= V.sudden, suddenIn: Math.max(0, Math.ceil(V.sudden - s.t)),
    stats: { ...P.stats }, rivalStats: { ...R.stats },
  };
}

// Fingerprint of the whole duel (same idea as hash() in duel.js): exact bits of every number.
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
  mixAny(s.rng.state()); num(s.tick); num(s.t); str(s.phase); num(s.winner); num(s.nextId);
  mixAny(s.players);
  for (const list of [s.units, s.rocks, s.shots]) { word(list.length); for (const u of list) mixAny(u); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Replay a whole duel from its seed and log (both sides' commands by tick): the same seed and log give the same hash.
export function replay(seed, log, ticks) {
  const s = createVersus(seed);
  let i = 0;
  while (s.tick < ticks && s.phase === 'play') {
    while (i < log.length && log[i].tick === s.tick) { const { tick, side, ...c } = log[i++]; command(s, side, c); }
    step(s);
    s.events.length = 0;
  }
  return s;
}
