// Frame drawing: scaling, sprites, health bars, light. Reads the duel state only.
import { K } from './palette.js';
// Draws one frame of a duel into a 640x360 pixel buffer, then scales it up by whole numbers.
import { WORLD, TELEGRAPH, UNITS, BOSS, STANCES, MOTHERSHIPS } from '../sim/data.js';
import { stanceOf } from '../sim/stance.js';
import { mkOf } from '../sim/branch.js';
import { STANCE_ICON } from './stanceicons.js';
import { sprite, rockSprite, glowDot } from './sprites.js';
import { blit, blitPixel } from './sheet.js';
import { thruster, thrustClass, THRUST_FRAMES, blast, mergeFlash, beamStrip, beamSpark, repairDrone, BLAST_FRAMES, MERGE_FRAMES, BEAM_FRAMES } from './anim.js';
import { turnOf, turned, TURN_FRAMES } from './turn.js';
import { buildBackground, makeLiveSky } from './background.js';
import { repairField } from '../sim/duel.js';

const PIPS = { fighter: [1, K.cyan3], heavy: [2, K.cyan2], elite: [3, K.gold2], lancer: [2, K.cyan2], bulwark: [2, K.cyan2], swarmer: [2, K.cyan2], lancer3: [3, K.gold2], bulwark3: [3, K.gold2], swarmer3: [3, K.gold2], arclancer: [3, K.gold2], raillancer: [3, K.gold2], warden: [3, K.gold2], citadel: [3, K.gold2], matron: [3, K.gold2], hornet: [3, K.gold2] }; // ship level marks: Mk I, II, III

// ships that turn to their heading (the mothership, the hive core and the spines stay put)
const TURNS = new Set(['fighter', 'heavy', 'elite', 'miner', 'drone', 'harvester', 'swarmling', 'dart', 'anvil', 'longbow', 'mender', 'raider', 'hook', 'convoy', 'salvager', 'minelayer', 'flare', 'hauler', 'merc', 'lancer', 'bulwark', 'swarmer', 'lancer3', 'bulwark3', 'swarmer3', 'arclancer', 'raillancer', 'warden', 'citadel', 'matron', 'hornet']);
const TAU = Math.PI * 2, wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

const UNITR = (u) => (UNITS[u.kind] ? UNITS[u.kind].radius : 5) + (u.elite || 0);

const CALM = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null; // PER-358
export function makeRenderer(screen) {
  const buf = document.createElement('canvas'); buf.width = WORLD.w; buf.height = WORLD.h;
  const g = buf.getContext('2d', { willReadFrequently: false });
  const sg = screen.getContext('2d');
  let bg = null, sky = null, scale = 1, ox = 0, oy = 0, portrait = false, camX = 320;
  const heads = new Map(); let lastT = 0; // smoothed heading angle per ship id
  const byId = new Map(), rockById = new Map(), order = []; // per-frame lookups (the lists were searched with find() for every ship)

  // Build the backdrop now (boot) and not inside the first frame; draw every sprite once so none is made mid-fight.
  function warm(kinds) {
    if (!bg) { bg = buildBackground(WORLD.w, WORLD.h, 7); sky = makeLiveSky(WORLD.w, WORLD.h); }
    for (const k of kinds) { sprite(k, 'base'); sprite(k, 'flash'); if (k !== 'core' && k !== 'spine' && k !== 'brute') sprite(k, 'amber'); }
    for (const k of kinds) if (TURNS.has(k)) for (const v of ['base', 'flash', 'amber']) { if (v === 'amber' && (k === 'miner')) continue; for (let i = 0; i < TURN_FRAMES; i++) turned(sprite(k, v), i); }
    for (let i = 0; i < 8; i++) { sprite('core', String(i)); sprite('boss', String(i)); sprite('boss2', String(i)); }
    // animation frames of the sheet
    for (const cls of ['s', 'm', 'l', 'xl']) for (const r of ['fire', 'cyan', 'gold', 'hive']) for (let i = 0; i < THRUST_FRAMES; i++) { thruster(cls, r, i, 1); thruster(cls, r, i, 0); }
    for (const cls of ['s', 'm', 'l']) for (const r of ['fire', 'hive']) for (let i = 0; i < BLAST_FRAMES; i++) blast(cls, r, i);
    for (const r of ['cyan', 'gold']) for (let i = 0; i < MERGE_FRAMES; i++) mergeFlash(r, i);
    for (const r of ['fire', 'hive']) for (let i = 0; i < BEAM_FRAMES; i++) { beamStrip(r, i); beamSpark(r, i); }
    for (let i = 0; i < 2; i++) repairDrone(i);
    for (const c of [K.gold2, K.fire3, K.acid1, K.cyan2, K.fire1, K.hive7, K.rep2, K.hive9, K.cyan3, K.fire4]) for (const r of [2, 3, 4, 5, 6, 7, 9, 10, 12, 14, 30]) glowDot(c, r);
  }

  function placeCam() {
    const half = screen.width / scale / 2;
    camX = Math.max(half, Math.min(WORLD.w - half, camX));
    ox = Math.round(screen.width / 2 - camX * scale);
  }
  function follow(s) {
    let sx = 0, n = 0;
    for (const u of s.units) if (u.side === 0 && u.kind !== 'miner') { sx += u.x; n++; }
    const mo = s.units.find(u => u.kind === 'mother'), want = n ? sx / n : mo ? mo.x + 120 : 320;
    camX += (want - camX) * 0.08; placeCam();
  }

  function resize() {
    const W = screen.parentElement.clientWidth, H = screen.parentElement.clientHeight, dpr = window.devicePixelRatio || 1;
    const fit = Math.min(W * dpr / WORLD.w, H * dpr / WORLD.h);
    scale = fit >= 1 ? Math.floor(fit) : fit;
    // Portrait phone (PER-302): show a bigger part of the field (about 65 %) and follow the fleet, instead of a thin strip.
    portrait = H > W * 1.2 && W < 800;
    // PER-317: on a phone held upright the field gets a tall stage (about 60 % of the screen height) between the top line and the bar
    if (portrait) scale = Math.max(fit * 1.5, Math.min(0.6 * H * dpr / WORLD.h, fit * 3));
    screen.width = Math.round(W * dpr); screen.height = Math.round(H * dpr);
    ox = Math.round((screen.width - WORLD.w * scale) / 2); if (portrait) placeCam(); oy = Math.round((screen.height - WORLD.h * scale) / 2 - (portrait ? 0.03 * screen.height : 0));
    screen.style.width = W + 'px'; screen.style.height = H + 'px';
  }

  function draw(s, fx, t, opts = {}) {
    if (!bg) { bg = buildBackground(WORLD.w, WORLD.h, 7); sky = makeLiveSky(WORLD.w, WORLD.h); }
    const light = [];
    byId.clear(); for (const u of s.units) byId.set(u.id, u);
    rockById.clear(); for (const r of s.rocks) rockById.set(r.id, r);
    // PER-358: prefers-reduced-motion turns off screen shake, kick and the white flash
    const calm = !!(CALM && CALM.matches);
    const sh = calm ? 0 : fx.shake, sx = calm ? 0 : Math.round((Math.random() - 0.5) * sh + fx.kickX), sy = calm ? 0 : Math.round((Math.random() - 0.5) * sh + fx.kickY);
    const hdt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    if (heads.size > 400) heads.clear();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(bg, 0, 0);
    sky(g, t);
    g.setTransform(1, 0, 0, 1, sx, sy);

    // rocks
    for (const r of s.rocks) {
      const img = rockSprite(r, r.ore / r.max);
      blit(g, img, Math.round(r.x - img.width / 2), Math.round(r.y - img.height / 2));
      if (r.kind === 'crystal' && r.ore > 0) light.push([r.x, r.y, K.gold2, 9 + Math.sin(t * 3 + r.id) * 2]);
    }
    // wrecks (PER-341): dark plates that fade in their last seconds; old Wreckfield wrecks glint gold
    for (const w of s.wrecks || []) {
      const img = sprite('wreck'), left = w.until - s.t;
      g.globalAlpha = left < 4 ? Math.max(0.2, left / 4) : 1;
      blit(g, img, Math.round(w.x - img.width / 2), Math.round(w.y - img.height / 2));
      g.globalAlpha = 1;
      light.push([w.x, w.y, w.kind === 'old' ? K.gold2 : K.fire3, 3 + (((t * 2 + w.id * 0.37) % 3) < 0.4 ? 4 : 0)]); // embers glow, now and then a spark
    }
    // Guild (PER-342): the outpost cache, a stack of crates that grows with its ore
    if (s.cache) {
      const n = Math.min(6, Math.ceil(s.player.cache / 15)), img = sprite('crate');
      for (let i = 0; i < n; i++) blit(g, img, Math.round(s.cache.x - 14 + (i % 3) * 11 - img.width / 2), Math.round(s.cache.y + 4 - Math.floor(i / 3) * 6 - img.height / 2));
      if (n) light.push([s.cache.x, s.cache.y, K.gold2, 6]);
    }
    // mines: a dark pip that blinks red once armed
    for (const m of s.mines || []) {
      const on = m.arm <= s.t && ((t * 3 + m.id * 0.21) % 1) < 0.35;
      g.fillStyle = K.ink; g.fillRect(Math.round(m.x) - 1, Math.round(m.y) - 1, 3, 3);
      g.fillStyle = on ? K.alert : K.steel3; g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      if (on) light.push([m.x, m.y, K.alert, 4]);
    }
    // a Salvager at work: a thin gold line to the wreck it cuts
    for (const u of s.units) if (u.kind === 'salvager' && u.rockId && u.state !== 'return') {
      const w = (s.wrecks || []).find(x => x.id === u.rockId); if (!w || Math.hypot(w.x - u.x, w.y - u.y) > 8) continue;
      g.strokeStyle = K.gold2; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(Math.round(u.x) + 0.5, Math.round(u.y) + 0.5); g.lineTo(Math.round(w.x) + 0.5, Math.round(w.y) + 0.5); g.stroke(); g.globalAlpha = 1;
      light.push([w.x, w.y, K.gold2, 4]);
    }
    // mining beams
    for (const u of s.units) {
      if (u.state !== 'mine' || (u.kind !== 'miner' && u.kind !== 'harvester')) continue;
      const r = rockById.get(u.rockId); if (!r) continue;
      const a = Math.atan2(r.y - u.y, r.x - u.x), ex = r.x - Math.cos(a) * (r.r - 1), ey = r.y - Math.sin(a) * (r.r - 1);
      const ramp = u.side === 0 ? 'fire' : 'hive', fr = (t * 14 | 0) % BEAM_FRAMES, strip = beamStrip(ramp, fr);
      const x0 = Math.round(u.x), y0 = Math.round(u.y), x1 = Math.round(ex), y1 = Math.round(ey), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) blitPixel(g, strip, k % 8, Math.round(x0 + (x1 - x0) * k / (n || 1)), Math.round(y0 + (y1 - y0) * k / (n || 1)));
      const sp = beamSpark(ramp, (t * 18 | 0) % BEAM_FRAMES); blit(g, sp, x1 - 3, y1 - 3);
      light.push([ex, ey, u.side === 0 ? K.fire3 : K.acid1, 5]);
    }
    // order marker
    const o = s.player.order;
    if (s.phase === 'play' && !opts.hideOrder) {
      const k = (t * 2) % 1, c = o.mode === 'attack' ? K.alert : o.mode === 'retreat' ? K.gold2 : K.cyan2;
      const tgt = o.targetId ? byId.get(o.targetId) : null;
      const mx = Math.round(tgt ? tgt.x : o.x), my = Math.round(tgt ? tgt.y : o.y), R = 7 + Math.round(k * 2) + (tgt ? 6 : 0);
      g.fillStyle = c;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.fillRect(mx + dx * R - (dx > 0 ? 2 : 0), my + dy * R, 3, 1); g.fillRect(mx + dx * R, my + dy * R - (dy > 0 ? 2 : 0), 1, 3);
      }
      g.fillRect(mx, my, 1, 1);
    }

    // repair field around the mothership: bright while the fleet is recalled, faint when it works on its own (level 2)
    let mo = null; for (const u of s.units) if (u.kind === 'mother') { mo = u; break; }
    if (mo && s.phase === 'play') {
      const f = repairField(s), on = s.player.recall;
      if (on || f.idle > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4), R = Math.round(f.radius + (on ? pulse * 2 : 0));
        g.fillStyle = on ? K.rep2 : K.rep1; g.globalAlpha = on ? 0.55 + 0.3 * pulse : 0.35;
        const n = Math.round(R * 0.9), rot = t * 0.4;
        for (let i = 0; i < n; i++) { if (i % 3 === 2) continue; const a = rot + i / n * Math.PI * 2; g.fillRect(Math.round(mo.x + Math.cos(a) * R), Math.round(mo.y + Math.sin(a) * R), 1, 1); }
        if (on) { g.globalAlpha = 0.06 + 0.03 * pulse; g.beginPath(); g.arc(Math.round(mo.x), Math.round(mo.y), R, 0, Math.PI * 2); g.fill(); }
        g.globalAlpha = 1;
        // a small green cross blinks on every ship that is being repaired
        for (const u of s.units) if (u.side === 0 && u !== mo && u.hp < u.maxhp && Math.hypot(u.x - mo.x, u.y - mo.y) < f.radius && ((t * 4 + u.id) | 0) % 2) {
          g.fillStyle = K.rep2; const cx = Math.round(u.x + 5), cy = Math.round(u.y - 7); g.fillRect(cx - 1, cy, 3, 1); g.fillRect(cx, cy - 1, 1, 3);
          light.push([cx, cy, K.rep2, 3]);
        }
      }
    }

    // lock-on: a thin dotted line from every ship that has a target to it, and a ring on each locked enemy (more lines = more focus)
    if (s.phase === 'play') {
      const locks = new Map();
      for (const u of s.units) {
        if (u.side !== 0 || !u.lock) continue;
        const e = byId.get(u.lock); if (!e) continue;
        locks.set(e.id, (locks.get(e.id) || 0) + 1);
        g.fillStyle = u.kind === 'mother' ? K.rep2 : K.cyan2; g.globalAlpha = 0.4;
        const n = Math.max(2, Math.round(Math.hypot(e.x - u.x, e.y - u.y) / 4));
        for (let i = 1; i < n; i += 2) g.fillRect(Math.round(u.x + (e.x - u.x) * i / n), Math.round(u.y + (e.y - u.y) * i / n), 1, 1);
        g.globalAlpha = 1;
      }
      for (const [id, n] of locks) {
        const e = byId.get(id); if (!e) continue;
        const rr = UNITR(e) + 4 + (((t * 3) | 0) % 2), a = Math.min(1, 0.45 + n * 0.1);
        g.strokeStyle = n >= 3 ? K.gold2 : K.hive9; g.globalAlpha = a; g.beginPath(); g.arc(Math.round(e.x) + 0.5, Math.round(e.y) + 0.5, rr, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
    }

    // stance (PER-346): the leash as a faint dotted ring (Protective: around the click, Defensive: around the mothership) and an icon over the fleet
    if (s.phase === 'play' && !opts.hideOrder) {
      const key = stanceOf(s.player), S = STANCES[key], col = key === 'aggressive' ? K.alert : key === 'protective' ? K.cyan2 : K.rep2;
      const mo2 = s.units.find(u => u.kind === 'mother' && u.side === 0);
      const ax = key === 'protective' ? (o.targetId && byId.get(o.targetId) ? byId.get(o.targetId).x : o.x) : mo2 && mo2.x;
      const ay = key === 'protective' ? (o.targetId && byId.get(o.targetId) ? byId.get(o.targetId).y : o.y) : mo2 && mo2.y;
      if (key !== 'aggressive' && ax !== undefined) {
        g.fillStyle = col; g.globalAlpha = 0.85;
        for (let i = 0; i < 140; i++) { if ((i + ((t * 4) | 0)) % 2) continue; const a = i / 140 * Math.PI * 2; g.fillRect(Math.round(ax + Math.cos(a) * S.leash), Math.round(ay + Math.sin(a) * S.leash), 1, 1); }
        g.globalAlpha = 1;
      }
    }

    // units, back to front
    const od = s.player.odLeft > 0 && s.player.odMode !== 'bulwark';
    order.length = 0; for (const u of s.units) order.push(u); order.sort((a, b) => (a.kind === 'core' ? -1e4 : a.y) - (b.kind === 'core' ? -1e4 : b.y)); const list = order;
    for (const u of list) {
      let key = u.kind, variant = u.flash > 0 ? 'flash' : 'base';
      if (u.elite === 2) key = 'brute'; else if (u.elite === 1 && u.flash <= 0) variant = 'amber';
      if (u.v) key = u.v === 'raider' ? 'hraider' : u.v; // hive variants (PER-319) have their own look (the hive Raider drone is 'hraider': 'raider' is a Corsair ship)
      if (u.kind === 'core') { variant = String((t * 8 | 0) % 8); if (s.level && s.level.boss) key = s.hive.enraged ? 'boss2' : 'boss'; }
      if (u.kind === 'mother' && s.mother && MOTHERSHIPS[s.mother]) key = MOTHERSHIPS[s.mother].look; // PER-339: each mothership its own look
      if (u.kind === 'spine') variant = u.flash > 0 ? 'flash' : 'base';
      const base = sprite(key, variant);
      let img = base, flip = u.face < 0 && u.kind !== 'core' && u.kind !== 'spine' && u.kind !== 'mortar', dx = flip ? -1 : 1, dy = 0, tn = null;
      if (TURNS.has(u.kind)) {
        // heading: at the target while shooting (or at the rock while mining), else where it flies, else as before
        let want = null;
        const tg = (u.aimT > 0 || u.state === 'mine') ? byId.get(u.target || u.lock) || (u.state === 'mine' ? rockById.get(u.rockId) : null) : null;
        if (tg && (tg.x !== u.x || tg.y !== u.y)) want = Math.atan2(tg.y - u.y, tg.x - u.x);
        else if (Math.hypot(u.vx, u.vy) > 8) want = Math.atan2(u.vy, u.vx);
        let h = heads.get(u.id); if (h === undefined) h = u.face < 0 ? Math.PI : 0;
        if (want !== null) h = wrap(h + wrap(want - h) * Math.min(1, hdt * 12));
        else if (Math.cos(h) * u.face < 0) h = wrap(h + wrap((u.face < 0 ? Math.PI : 0) - h) * Math.min(1, hdt * 6));
        heads.set(u.id, h); dx = Math.cos(h); dy = Math.sin(h);
        tn = turnOf(dx, dy); flip = tn.flip; img = turned(base, tn.idx);
      }
      const x = Math.round(u.x - img.width / 2), y = Math.round(u.y - img.height / 2);
      // thruster flame behind the ship (animated frames from the sheet); idle ships burn low
      if (u.kind !== 'core' && u.kind !== 'spine' && u.kind !== 'mortar') {
        const moving0 = Math.hypot(u.vx, u.vy) > 8, cls = thrustClass(u.kind), ramp = u.side === 1 ? 'hive' : (od && u.kind !== 'miner' ? 'gold' : 'cyan');
        let tf = thruster(cls, ramp, ((t * 16 | 0) + u.id) % THRUST_FRAMES, moving0 || u.kind === 'mother' ? 1 : 0);
        if (tn && tn.idx !== 6) tf = turned(tf, tn.idx);
        if (!tn) { blit(g, tf, flip ? x + img.width - 1 : x - tf.w + 1, Math.round(u.y - (tf.h - 1) / 2), flip); }
        else {
          const reach = base.width / 2 + (tf.w - 1) / 2 - (tn.idx === 6 ? 0 : 0.5), mag = Math.hypot(dx, dy) || 1;
          blit(g, tf, Math.round(u.x - dx / mag * reach - tf.w / 2), Math.round(u.y - dy / mag * reach - tf.h / 2), flip);
        }
      }
      blit(g, img, x, y, flip);
      if (u.kind === 'core' && u.flash > 0) { g.globalAlpha = 0.5; g.globalCompositeOperation = 'lighter'; blit(g, img, x, y); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      // lights and trails
      const moving = Math.hypot(u.vx, u.vy) > 8;
      if (u.kind === 'mother') {
        light.push([u.x - 29, u.y, od ? K.gold2 : K.cyan2, 12], [u.x + 4, u.y - 13, K.cyan2, 6], [u.x + 14, u.y + 1, K.cyan2, 10]);
        if ((t * 3 | 0) % 2) { g.fillStyle = K.alert; g.fillRect(Math.round(u.x + 29), Math.round(u.y - 1), 1, 1); }
      } else if (u.kind === 'core') light.push([u.x, u.y, K.acid1, 7 + Math.sin(t * 4) * 2], [u.x, u.y, K.hive7, 30]);
      else if (u.kind === 'spine') light.push([u.x, u.y - 3, K.hive9, 6]);
      else {
        const mg = Math.hypot(dx, dy) || 1, rx = u.x - dx / mg * base.width / 2, ry = u.y - dy / mg * base.width / 2, side = u.side;
        light.push([rx, ry, side === 0 ? (od && u.kind !== 'miner' ? K.gold2 : K.cyan2) : K.hive7, mkOf(u.kind) === 3 ? 7 : 5]);
        if (moving) fx.trail(rx - dx / mg, ry - dy / mg, side, od && u.kind !== 'miner');
      }
      // Bulwark dome (PER-339): a cyan bubble that fades as it is used up and blinks when it breaks
      if (u.kind === 'mother' && s.player && s.player.domeMax) {
        const f = s.player.dome / s.player.domeMax;
        g.strokeStyle = f > 0 ? K.cyan2 : K.hive9; g.globalAlpha = f > 0 ? 0.2 + 0.35 * f : (((t * 6) | 0) % 2 ? 0.25 : 0);
        g.beginPath(); g.ellipse(Math.round(u.x), Math.round(u.y), 36, 26, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
        if (f > 0) light.push([u.x, u.y - 20, K.cyan2, 8]);
      }
      // Cloak (PER-324): the mothership flickers violet while nothing can hurt it
      if (u.kind === 'mother' && s.player && s.player.cloakLeft > 0) { g.strokeStyle = K.violet2; g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 14); g.beginPath(); g.ellipse(Math.round(u.x), Math.round(u.y), 32, 22, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; light.push([u.x, u.y - 14, K.violet2, 8]); }
      // Hook (PER-340): a gold cable to what it holds; a held spine goes dark
      if (u.latch && u.side === 0) { const e = byId.get(u.latch); if (e) { g.strokeStyle = K.gold2; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(Math.round(u.x) + 0.5, Math.round(u.y) + 0.5); g.lineTo(Math.round(e.x) + 0.5, Math.round(e.y) + 0.5); g.stroke(); g.globalAlpha = 1; } }
      // a hive supply ship: a gold ring and its ore load shown above it so you see what to take
      if (u.kind === 'convoy') { g.strokeStyle = K.gold2; g.globalAlpha = 0.25 + 0.15 * Math.sin(t * 5); g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), 13, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
      if (u.kind === 'flare') light.push([u.x, u.y, K.fire3, 10 + Math.sin(t * 20 + u.id) * 3]); // a Flare burns bright: the swarm sees it
      // Mender: a faint gold ring of its repair reach while it mends
      if (u.kind === 'mender' && u.side === 0) { g.strokeStyle = K.gold2; g.globalAlpha = 0.18; g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), UNITS.mender.healRange, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
      // PER-322: Warden ward (a faint cyan ring of its reach), Citadel aura (a faint gold ring)
      if (u.side === 0 && UNITS[u.kind].ward) { g.strokeStyle = K.cyan2; g.globalAlpha = 0.14; g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), UNITS[u.kind].ward.range, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
      if (u.side === 0 && UNITS[u.kind].aura) { g.strokeStyle = K.gold2; g.globalAlpha = 0.14; g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), UNITS[u.kind].aura.range, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
      if ((u.kind === 'elite' || (u.side === 0 && mkOf(u.kind) === 3)) && u.shield > 0) {
        g.strokeStyle = K.cyan2; g.globalAlpha = 0.35 + 0.15 * Math.sin(t * 6); g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), 10, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
      // PER-319: aegis shield (a steel ring that fades as it breaks), mortar reach (a faint ring), the boss shield bubble and its warning
      if (u.v === 'aegis' && u.maxshield) {
        const f = u.shield / u.maxshield;
        g.strokeStyle = f > 0 ? K.steel6 : K.hive9; g.globalAlpha = f > 0 ? 0.3 + 0.5 * f : (((t * 10) | 0) % 2 ? 0.35 : 0); g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), 7, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
      if (u.kind === 'mortar' && s.phase === 'play') {
        g.strokeStyle = K.hive9; g.globalAlpha = 0.14; g.setLineDash([2, 4]); g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), UNITS.mortar.range, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
        light.push([u.x - 6, u.y, K.hive9, 6]);
      }
      if (u.kind === 'core' && s.hive && s.hive.phase === 2) {
        const up = s.hive.shieldUp > 0, warn = !up && s.hive.shieldIn < BOSS.shield.warn;
        if (up || warn) {
          g.strokeStyle = up ? K.cyan3 : K.gold2; g.lineWidth = up ? 2 : 1; g.globalAlpha = up ? 0.55 + 0.25 * Math.sin(t * 6) : (((t * 8) | 0) % 2 ? 0.8 : 0.2);
          g.beginPath(); g.arc(Math.round(u.x), Math.round(u.y), 30, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1; g.globalAlpha = 1;
          if (up) light.push([u.x, u.y, K.cyan2, 34]);
        }
      }
      // level marks above own fighters: one, two or three pips (Mk I, II, III)
      const pip = u.side === 0 && PIPS[u.kind];
      if (pip) {
        const [n, c] = pip, w = n * 2 + (n - 1), px = Math.round(u.x - w / 2), py = y - 3;
        g.fillStyle = K.ink; g.fillRect(px - 1, py - 1, w + 2, 3);
        g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(px + i * 3, py, 2, 1);
      }
      // health bar when hurt
      if (u.hp < u.maxhp && u.kind !== 'core' && u.kind !== 'mother') {
        const w = Math.max(6, Math.round(img.width * 0.8)), bx = Math.round(u.x - w / 2), by = y + img.height + 1;
        g.fillStyle = K.ink; g.fillRect(bx - 1, by - 1, w + 2, 3);
        g.fillStyle = u.side === 0 ? K.cyan2 : K.hive9; g.fillRect(bx, by, Math.max(1, Math.round(w * u.hp / u.maxhp)), 1);
      }
    }
    // repair drones (field level 3): small green drones, a thin green beam to the ship they are mending
    for (const d of s.rdrones || []) {
      const dx = Math.round(d.x), dy = Math.round(d.y);
      if (d.healing) { const tg = byId.get(d.target); if (tg) { g.strokeStyle = K.rep2; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(dx + 0.5, dy + 0.5); g.lineTo(Math.round(tg.x) + 0.5, Math.round(tg.y) + 0.5); g.stroke(); g.globalAlpha = 1; } }
      blit(g, repairDrone((t * 4 | 0) % 2), dx - 2, dy - 2);
      light.push([d.x, d.y, K.rep2, 5]);
    }
    // Overdrive ring around the mothership: fills while it charges, glows when ready, drains while it runs
    if (mo && s.phase === 'play') {
      const P = s.player, run = P.odLeft > 0, frac = run ? P.odLeft / P.odTotal : P.overdrive / 100, ready = !run && P.overdrive >= 100;
      const RR = 37, n = 48, col = run ? K.white : ready ? K.cyan2 : K.cyan1;
      for (let i = 0; i < n; i++) {
        const on = (i + 0.5) / n <= frac, a = -Math.PI / 2 + i / n * Math.PI * 2;
        g.fillStyle = on ? col : K.rep0; g.globalAlpha = on ? (ready ? 0.7 + 0.3 * Math.sin(t * 8) : 0.85) : 0.5;
        g.fillRect(Math.round(mo.x + Math.cos(a) * RR), Math.round(mo.y + Math.sin(a) * RR), on ? 2 : 1, on ? 2 : 1);
      }
      g.globalAlpha = 1;
      if (ready) light.push([mo.x, mo.y, K.cyan2, 30]);
    }
    // Swarm telegraph (PER-318): in the last seconds before a swarm, a dashed route from the hive core to the mothership,
    // one square per drone above the core and a bar that drains until they launch.
    if (mo && s.phase === 'play' && s.hive && !s.hive.enraged) { // (the live duel has no hive)
      const core = s.units.find(u => u.kind === 'core'), left = s.hive.waveT;
      if (core && left > 0 && left <= TELEGRAPH.lead && !s.units.some(u => u.kind === 'drone' && u.wave)) {
        const pulse = 0.55 + 0.45 * Math.sin(t * (left < 3 ? 14 : 7)), n = Math.round(s.hive.waveSize);
        const dx = mo.x - core.x, dy = mo.y - core.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        g.fillStyle = K.hive9; g.globalAlpha = 0.5 + 0.4 * pulse;
        for (let d = 28, i = 0; d < len - 30; d += 8, i++) if (((i + (t * 6 | 0)) % 2) === 0) g.fillRect(Math.round(core.x + ux * d), Math.round(core.y + uy * d), 3, 3);
        g.globalAlpha = 1;
        // arrow head near the mothership
        const ax = mo.x - ux * 34, ay = mo.y - uy * 34;
        g.fillStyle = K.hive10; g.globalAlpha = 0.5 + 0.5 * pulse;
        for (let k = 0; k < 4; k++) { g.fillRect(Math.round(ax - ux * k * 2 - uy * (3 - k)), Math.round(ay - uy * k * 2 + ux * (3 - k)), 2, 2); g.fillRect(Math.round(ax - ux * k * 2 + uy * (3 - k)), Math.round(ay - uy * k * 2 - ux * (3 - k)), 2, 2); }
        // count: one square per drone (rows of 8), over the core; countdown bar under it
        const cols = Math.min(n, 8), rows = Math.ceil(n / 8), w = cols * 7 + 2, x0 = Math.round(core.x - w / 2), y0 = Math.round(core.y - 36 - rows * 7);
        g.fillStyle = K.ink; g.globalAlpha = 0.85; g.fillRect(x0 - 1, y0 - 2, w + 2, rows * 7 + 8); g.globalAlpha = 1;
        g.fillStyle = K.hive10;
        for (let i = 0; i < n; i++) g.fillRect(x0 + 2 + (i % 8) * 7, y0 + (i / 8 | 0) * 7, 5, 5);
        g.fillStyle = K.hive7; g.fillRect(x0, y0 + rows * 7, Math.max(1, Math.round(w * left / TELEGRAPH.lead)), 3);
        g.globalAlpha = 1;
      }
    }
    // stance icon over the fleet, drawn after the ships so a dense fleet does not hide it (PER-346)
    if (s.phase === 'play' && !opts.hideOrder) {
      const key = stanceOf(s.player), col = key === 'aggressive' ? K.alert : key === 'protective' ? K.cyan2 : K.rep2;
      let n = 0, cx = 0, cy = 0;
      for (const u of s.units) if (u.side === 0 && u.kind !== 'miner' && u.kind !== 'mother') { n++; cx += u.x; cy += u.y; }
      if (n) {
        const x0 = Math.round(cx / n) - 3, y0 = Math.round(cy / n) - 17;
        g.fillStyle = '#05080f'; g.globalAlpha = 0.75; g.fillRect(x0 - 1, y0 - 1, 9, 9); g.globalAlpha = 1; g.fillStyle = col;
        for (const [dx, dy] of STANCE_ICON[key]) g.fillRect(x0 + dx, y0 + dy, 1, 1);
      }
    }

    // shots
    for (const b of s.shots) {
      const v = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / v, dy = b.vy / v;
      const len = b.kind === 'raillancer' ? 8 : mkOf(b.kind) === 3 ? 5 : mkOf(b.kind) === 2 ? 4 : b.kind === 'mortar' ? 5 : b.kind === 'spine' ? 3 : 2;
      const c = b.side === 0 ? (mkOf(b.kind) === 3 ? K.gold2 : K.cyan3) : (b.kind === 'spine' || b.kind === 'mortar' ? K.hive9 : K.hive10);
      g.strokeStyle = c; g.lineWidth = 1; g.beginPath();
      g.moveTo(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5); g.lineTo(Math.round(b.x - dx * len) + 0.5, Math.round(b.y - dy * len) + 0.5); g.stroke();
      light.push([b.x, b.y, b.side === 0 ? (mkOf(b.kind) === 3 ? K.gold2 : K.cyan2) : K.hive7, 4]);
    }
    fx.draw(g, light);

    // additive light
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, c, r] of light) {
      const R = Math.max(2, Math.round(r)), img = glowDot(c, R);
      g.globalAlpha = R >= 30 ? 0.28 : 0.55; blit(g, img, Math.round(x - R), Math.round(y - R)); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (od) { g.fillStyle = 'rgba(94,240,240,0.07)'; g.fillRect(0, 0, WORLD.w, WORLD.h); }
    if (fx.flash > 0 && !calm) { g.fillStyle = `rgba(255,240,220,${fx.flash * 0.5})`; g.fillRect(0, 0, WORLD.w, WORLD.h); }
    if (opts.dim) { g.fillStyle = `rgba(4,5,11,${opts.dim})`; g.fillRect(0, 0, WORLD.w, WORLD.h); }

    if (portrait) follow(s);
    sg.imageSmoothingEnabled = false;
    sg.fillStyle = K.void; sg.fillRect(0, 0, screen.width, screen.height);
    if (portrait && opts.hideOrder) { // PER-317: title, map, hangar and end screens on an upright phone: the sky covers the whole screen
      const cs = Math.max(screen.width / WORLD.w, screen.height / WORLD.h);
      sg.drawImage(buf, 0, 0, WORLD.w, WORLD.h, Math.round((screen.width - WORLD.w * cs) / 2), 0, WORLD.w * cs, WORLD.h * cs);
    } else sg.drawImage(buf, 0, 0, WORLD.w, WORLD.h, ox, oy, WORLD.w * scale, WORLD.h * scale);
    if (portrait && !opts.hideOrder) hiveArrow(s, t);
  }

  // PER-317: the hive is off screen on a phone held upright: a small arrow at the edge shows where it is
  function hiveArrow(s, t) {
    const mo = s.units.find(u => u.kind === 'mother'); if (mo && s.mods && s.mods.lean) edgeArrow(mo, 'ship', K.cyan2 || '#5ee0ff', '#d0f6ff', t, 34); // PER-418: the way home when the camera follows the fleet out
    const core = s.units.find(u => u.kind === 'core'); if (!core || core.hp <= 0) return;
    edgeArrow(core, 'hive', K.hive9 || '#ff5a8a', '#ffd0de', t);
  }
  function edgeArrow(core, label, fill, ink, t, half = 0) { // half: the ship's half length, so the arrow shows only once all of it is off screen
    const sx = core.x * scale + ox, sy = core.y * scale + oy, dpr = window.devicePixelRatio || 1;
    if (sx + half * scale >= 0 && sx - half * scale <= screen.width) return;
    const right = sx > screen.width, u = 3 * dpr, x = right ? screen.width - 14 * dpr : 14 * dpr;
    const y = Math.max(oy + 18 * dpr, Math.min(oy + WORLD.h * scale - 18 * dpr, sy)), d = right ? 1 : -1, pulse = 1 + 0.15 * Math.sin(t * 5);
    sg.save(); sg.globalAlpha = 0.9; sg.fillStyle = fill;
    sg.beginPath(); sg.moveTo(x + d * 4 * u * pulse, y); sg.lineTo(x - d * 3 * u, y - 5 * u); sg.lineTo(x - d * 3 * u, y + 5 * u); sg.closePath(); sg.fill();
    sg.font = `${Math.round(11 * dpr)}px sans-serif`; sg.textAlign = right ? 'right' : 'left'; sg.fillStyle = ink;
    if (label === 'ship') { sg.textAlign = 'center'; sg.fillText(label, x + 4 * dpr, y - 7 * u); } else sg.fillText(label, x - d * 6 * u, y + 4 * dpr);
    sg.restore();
  }

  // screen (CSS pixel) point to world point and back
  function toWorld(cx, cy) {
    const dpr = window.devicePixelRatio || 1;
    return { x: (cx * dpr - ox) / scale, y: (cy * dpr - oy) / scale };
  }
  function toScreen(x, y) {
    const dpr = window.devicePixelRatio || 1, r = screen.getBoundingClientRect();
    return { x: r.left + (x * scale + ox) / dpr, y: r.top + (y * scale + oy) / dpr };
  }
  function colourCount() {
    const d = g.getImageData(0, 0, WORLD.w, WORLD.h).data, set = new Set();
    for (let i = 0; i < d.length; i += 16) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return set.size;
  }
  return { warm, resize, draw, toWorld, toScreen, colourCount, get scale() { return scale; }, get rect() { return { ox, oy, scale }; } };
}
