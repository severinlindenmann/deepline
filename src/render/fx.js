// Particles and screen effects (sparks, wreck shards, shake, flashes) fed by the sim events; never changes the sim.
import { mkOf, evoOf } from '../sim/branch.js';
import { K } from './palette.js';
// Effects: particles, explosions, beams, floating numbers, screen shake. They only read the
// simulation's events and never change the game. Uses its own random numbers (not the sim's).
import { glowDot, pixelText } from './sprites.js';
import { blit } from './sheet.js';
import { blast, blastClass, BLAST, BLAST_FRAMES, mergeFlash, MERGE_FRAMES, MERGE_SIZE } from './anim.js';

const FIRE = [K.white, K.fire4, K.fire3, K.fire1, K.fire0, K.ash1, K.ash0];
const PINK = [K.white, K.hive10, K.hive9, K.hive7, K.hive5, K.hive2];
const CYAN = [K.white, K.cyan3, K.cyan2, K.cyan1, K.cyan0];
const GOLD = [K.white, K.gold3, K.gold2, K.gold1, K.gold0];

export function makeFx() {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const parts = [], lines = [], rings = [], texts = [], delayed = [], blasts = [], flashes = [], shards = [];
  let shake = 0, flash = 0, kx = 0, ky = 0, stop = 0;
  const MID = { x: 320, y: 180 };
  // the picture is pushed away from the hit and springs back (PER-316)
  const kick = (x, y, mag) => { const dx = MID.x - x, dy = MID.y - y, d = Math.hypot(dx, dy) || 1; kx += dx / d * mag; ky += dy / d * mag * 0.6; };
  // wreck shards: chunks of hull that tumble away from a dead ship
  const HULL0 = [K.steel5, K.steel4, K.steel3, K.cyan1, K.steel6], HULL1 = [K.hive7, K.hive5, K.hive9, K.hive3, K.hive10];
  const wreck = (x, y, side, n, speed) => {
    const cols = side === 1 ? HULL1 : HULL0;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, v = speed * (0.35 + rnd() * 0.8), life = 0.7 + rnd() * 0.7;
      shards.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: rnd() * 6.28, va: (rnd() - 0.5) * 16, len: 2 + (rnd() * 3 | 0), c: cols[i % cols.length], life, max: life });
    }
  };

  const burst = (x, y, n, ramp, speed, life, size = 1, glow = 0, drag = 0.94) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, v = speed * (0.3 + rnd() * 0.9);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + rnd() * 0.6), max: 0, ramp, size, glow, drag });
      parts[parts.length - 1].max = parts[parts.length - 1].life;
    }
  };

  function explode(e) {
    const big = e.size >= 18, mid = e.size >= 6;
    const ramp = e.side === 1 ? PINK : FIRE, cls = blastClass(e.size);
    blasts.push({ x: e.x, y: e.y, cls, ramp: e.side === 1 ? 'hive' : 'fire', age: 0, life: BLAST[cls].life });
    burst(e.x, e.y, big ? 90 : mid ? 26 : 12, FIRE, big ? 90 : mid ? 55 : 40, big ? 1.4 : 0.6, big ? 2 : 1, 1);
    burst(e.x, e.y, big ? 40 : mid ? 10 : 5, ramp, big ? 140 : 80, big ? 1.0 : 0.45, 1, 0, 0.97);
    burst(e.x, e.y, big ? 30 : 6, [K.steel3, K.steel2, K.steel1], big ? 115 : 68, big ? 1.1 : 0.55, 2, 0, 0.94); // smoke and debris
    const duration = big ? 0.32 : mid ? 0.2 : 0.14;
    rings.push({ x: e.x, y: e.y, r: 1, v: big ? 185 : 88, life: duration, max: duration, c: e.side === 1 ? K.hive9 : K.fire3 });
    wreck(e.x, e.y, e.side, big ? 22 : mid ? 7 : 3, big ? 120 : mid ? 80 : 55);
    shake = Math.max(shake, big ? 2.5 : mid ? 0.6 : 0);
    kick(e.x, e.y, big ? 4 : mid ? 1 : 0);
    if (big) flash = 0.5;
    // hit stop: the game holds its breath for a moment on big kills (not on the late ones of a won duel)
    if (!e.late) stop = Math.max(stop, big ? 0.09 : e.size >= 8 ? 0.035 : 0);
  }

  function onEvent(e, sim) {
    switch (e.type) {
      case 'explode': if (e.late) delayed.push({ at: e.late, e }); else explode(e); break;
      case 'hit':
      case 'shot': {
        const hit = e.type === 'hit';
        const ramp = e.side ? PINK : mkOf(e.kind) === 3 ? GOLD : CYAN;
        // Shot events originate at the centre. Offset to the facing gun.
        const ship = !hit && sim?.units?.find(u => u.kind === e.kind && u.side === e.side && Math.abs(u.x - e.x) < 2 && Math.abs(u.y - e.y) < 2);
        const reach = mkOf(e.kind) === 3 ? 10 : mkOf(e.kind) === 2 ? 8 : 6;
        const x = e.x + (hit ? 0 : (ship?.face || (e.side ? -1 : 1)) * reach);
        const life = hit ? 0.115 : 0.075;
        parts.push({ x, y: e.y, vx: 0, vy: 0, drag: 1, life, max: life, ramp, star: hit ? 5 : 3 });
        if (hit) burst(x, e.y, 5, ramp, 68, 0.2);
        break;
      }
      case 'beam': lines.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, life: e.tractor ? 0.5 : 0.1, max: e.tractor ? 0.5 : 0.1, c: e.tractor ? K.violet2 : e.flak ? K.gold2 : K.cyan2, w: e.tractor ? 2 : 1 }); burst(e.tx, e.ty, 5, CYAN, 50, 0.25, 1, 1); break;
      case 'cloak': rings.push({ x: e.x, y: e.y, r: 6, v: 90, life: 0.5, max: 0.5, c: K.violet2 }); burst(e.x, e.y, 14, CYAN, 40, 0.5, 1, 1); break; // Cloak (PER-324)
      case 'chain': lines.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, life: 0.16, max: 0.16, c: K.gold2, w: 1, zig: true }); break;
      case 'launch': burst(e.x, e.y, 8, CYAN, 30, 0.35, 1, 1); break;
      case 'spawn': burst(e.x, e.y, 6, PINK, 25, 0.4, 1, 1); break;
      case 'merge': {
        const gold = mkOf(e.kind) === 3;
        lines.push({ x: e.ax, y: e.ay, tx: e.x, ty: e.y, life: 0.25, max: 0.25, c: K.cyan3, w: 1 });
        lines.push({ x: e.bx, y: e.by, tx: e.x, ty: e.y, life: 0.25, max: 0.25, c: K.cyan3, w: 1 });
        rings.push({ x: e.x, y: e.y, r: 3, v: 105, life: 0.32, max: 0.32, c: gold ? K.gold2 : K.cyan2 });
        flashes.push({ x: e.x, y: e.y, ramp: gold ? 'gold' : 'cyan', age: 0, life: 0.5 });
        burst(e.x, e.y, 26, gold ? GOLD : CYAN, 70, 0.6, 1, 1);
        texts.push({ x: e.x, y: e.y - 12, s: e.spawn ? '+1' : gold ? 'x3' : 'x2', c: gold ? K.gold2 : K.cyan2, life: 1.0, max: 1.0 });
        kick(e.x, e.y, 1.6); flash = Math.max(flash, 0.22); stop = Math.max(stop, 0.03); break;
      }
      case 'evolve': { // PER-322: a Mk III became a named ship: a bigger gold ring, its name over it
        const E = evoOf(e.kind);
        rings.push({ x: e.x, y: e.y, r: 4, v: 150, life: 0.6, max: 0.6, c: K.gold2 }, { x: e.x, y: e.y, r: 2, v: 90, life: 0.5, max: 0.5, c: K.white });
        burst(e.x, e.y, 40, GOLD, 90, 0.8, 1, 1); flash = Math.max(flash, 0.3); stop = Math.max(stop, 0.06);
        if (E) texts.push({ x: e.x, y: e.y - 20, s: E.name, c: K.gold2, life: 1.8, max: 1.8 });
        break;
      }
      case 'deposit':
        if (e.side === 0) texts.push({ x: e.x, y: e.y - 8, s: '+' + e.n, c: e.kind === 'crystal' ? K.gold2 : K.fire3, life: 0.9, max: 0.9 });
        break;
      case 'mined': burst(e.x, e.y, 6, e.kind === 'crystal' ? GOLD : FIRE.slice(1), 30, 0.4, 1, 1); break;
      case 'overdrive': flash = 0.25; rings.push({ x: 70, y: 180, r: 4, v: 400, life: 0.8, max: 0.8, c: K.cyan2 }); break;
      case 'bounty': texts.push({ x: e.x, y: e.y - 8, s: '+' + e.n, c: e.tier === 2 ? K.violet3 : K.gold2, life: 1.1, max: 1.1 }); burst(e.x, e.y, 10, e.tier === 2 ? [K.white, K.violet3, K.violet2, K.violet1] : GOLD, 45, 0.5, 1, 1); break;
      case 'formation': rings.push({ x: e.x, y: e.y, r: 20, v: 80, life: 0.35, max: 0.35, c: K.gold2 }); break;
      case 'phase': flash = 0.3; rings.push({ x: e.x, y: e.y, r: 8, v: 220, life: 1.0, max: 1.0, c: K.hive9 }, { x: e.x, y: e.y, r: 4, v: 130, life: 0.9, max: 0.9, c: K.gold2 }); break;
      case 'shield': rings.push({ x: e.x, y: e.y, r: 10, v: e.on ? 90 : 60, life: 0.5, max: 0.5, c: e.on ? K.cyan3 : K.hive9 }); break;
      case 'regrow': burst(e.x, e.y, 14, PINK, 40, 0.6, 1, 1); rings.push({ x: e.x, y: e.y, r: 3, v: 50, life: 0.5, max: 0.5, c: K.hive9 }); break;
      case 'split': burst(e.x, e.y, 16, e.side === 0 ? CYAN : [K.acid2, K.acid1, K.acid0], 55, 0.5, 1, 1); break;
      case 'raid': rings.push({ x: e.x, y: e.y, r: 4, v: 110, life: 0.6, max: 0.6, c: K.fire3 }); break;
      case 'wave': rings.push({ x: e.x, y: e.y, r: 4, v: 90, life: 0.8, max: 0.8, c: K.hive7 }); break;
      case 'convoy': rings.push({ x: e.x, y: e.y, r: 4, v: 100, life: 0.9, max: 0.9, c: K.gold2 }); break;                              // a hive supply ship appears
      case 'convoyIn': texts.push({ x: e.x, y: e.y - 14, s: '+' + e.n + ' hive ore', c: K.hive9, life: 1.4, max: 1.4 }); rings.push({ x: e.x, y: e.y, r: 6, v: 70, life: 0.6, max: 0.6, c: K.hive7 }); break; // it reached the core
      case 'latch': burst(e.x, e.y, 8, GOLD, 40, 0.4, 1, 1); rings.push({ x: e.x, y: e.y, r: 3, v: 60, life: 0.4, max: 0.4, c: K.gold2 }); break; // a Hook grabs on
      case 'boarded': burst(e.x, e.y, 14, GOLD.concat(FIRE.slice(1)), 55, 0.5, 1, 1); break;
      case 'smelt': texts.push({ x: e.x, y: e.y - 26, s: '+' + e.n + ' alloy', c: K.cyan3, life: 1.1, max: 1.1 }); break;
      // Scrapper (PER-341): scrap brought in, a Salvager cutting, a mine going off, a Flare burning out
      case 'scrap': texts.push({ x: e.x, y: e.y - 10, s: '+' + e.n + ' scrap', c: K.gold2, life: 1.0, max: 1.0 }); if (e.from === 'crane') burst(e.x, e.y, 6, GOLD, 30, 0.4, 1, 1); break;
      case 'salvage': burst(e.x, e.y, 5, GOLD.concat(FIRE.slice(1)), 35, 0.3, 1, 1); break;
      case 'mine': flash = Math.max(flash, 0.06); rings.push({ x: e.x, y: e.y, r: 3, v: e.r * 4, life: 0.25, max: 0.25, c: K.fire3 }); burst(e.x, e.y, 16, FIRE, 70, 0.5, 1, 1); break;
      case 'fizzle': burst(e.x, e.y, 6, FIRE.slice(1), 20, 0.5, 1, 1); break;
    }
  }

  // engine trails, called every frame for moving ships
  function trail(x, y, side, od) {
    if (rnd() > 0.85) return;
    parts.push({ x: x + (rnd() - 0.5), y: y + (rnd() - 0.5), vx: 0, vy: 0, life: od ? 0.4 : 0.22, max: od ? 0.4 : 0.22,
      ramp: side === 0 ? (od ? GOLD : CYAN) : [K.hive10, K.hive7, K.hive3], size: 1, trail: true, glow: 0, drag: 1 });
  }

  function update(dt) {
    for (const d of delayed) { d.at -= dt; if (d.at <= 0) explode(d.e); }
    for (let i = delayed.length - 1; i >= 0; i--) if (delayed[i].at <= 0) delayed.splice(i, 1);
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= p.drag; p.vy *= p.drag; p.life -= dt; }
    for (const l of lines) l.life -= dt;
    for (const w of shards) { w.x += w.vx * dt; w.y += w.vy * dt; w.vx *= 0.985; w.vy *= 0.985; w.a += w.va * dt; w.life -= dt; }
    for (const r of rings) { r.r += r.v * dt; r.life -= dt; }
    for (const t of texts) { t.y -= 14 * dt; t.life -= dt; }
    for (const b of blasts) b.age += dt; for (const f of flashes) f.age += dt;
    for (const a of [blasts, flashes]) for (let i = a.length - 1; i >= 0; i--) if (a[i].age >= a[i].life) a.splice(i, 1);
    [parts, lines, rings, texts, shards].forEach(a => { for (let i = a.length - 1; i >= 0; i--) if (a[i].life <= 0) a.splice(i, 1); });
    shake *= Math.pow(0.02, dt); kx *= Math.pow(0.0004, dt); ky *= Math.pow(0.0004, dt); flash = Math.max(0, flash - dt);
  }

  function draw(g, light) {
    for (const b of blasts) { // explosion frames from the sprite sheet
      const f = blast(b.cls, b.ramp, Math.min(BLAST_FRAMES - 1, Math.floor(b.age / b.life * BLAST_FRAMES)));
      blit(g, f, Math.round(b.x - f.w / 2), Math.round(b.y - f.h / 2));
      if (b.age < b.life * 0.5) light.push([b.x, b.y, b.ramp === 'hive' ? K.hive7 : K.fire3, BLAST[b.cls].r * 1.3]);
    }
    for (const m of flashes) {
      const f = mergeFlash(m.ramp, Math.min(MERGE_FRAMES - 1, Math.floor(m.age / m.life * MERGE_FRAMES)));
      blit(g, f, Math.round(m.x - MERGE_SIZE / 2 + 0.5), Math.round(m.y - MERGE_SIZE / 2 + 0.5));
      if (m.age < m.life * 0.5) light.push([m.x, m.y, m.ramp === 'gold' ? K.gold2 : K.cyan2, 10]);
    }
    for (const w of shards) { // spinning pixel lines, blinking out at the end
      if (w.life < w.max * 0.3 && ((w.life * 30) | 0) % 2) continue;
      g.fillStyle = w.c; const cx = Math.cos(w.a), cy = Math.sin(w.a);
      for (let i = 0; i < w.len; i++) g.fillRect(Math.round(w.x + cx * i), Math.round(w.y + cy * i), 1, 1);
    }
    for (const r of rings) {
      const k = r.life / r.max; g.strokeStyle = r.c; g.globalAlpha = k; g.lineWidth = 1;
      g.beginPath(); g.arc(Math.round(r.x), Math.round(r.y), r.r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    }
    for (const p of parts) {
      const k = 1 - p.life / p.max, col = p.ramp[Math.min(p.ramp.length - 1, Math.floor(k * p.ramp.length))];
      g.fillStyle = col;
      if (p.star) {
        const x = Math.round(p.x), y = Math.round(p.y), r = Math.ceil(p.star * (1 - k));
        g.fillRect(x - r, y, r * 2 + 1, 1);
        g.fillRect(x, y - r, 1, r * 2 + 1);
        light.push([x, y, col, r + 2]);
        continue;
      }
      const s = p.trail && k < 0.28 ? 2 : p.size; g.fillRect(Math.round(p.x), Math.round(p.y), s, s);
      if (p.glow && k < 0.5) light.push([p.x, p.y, col, 4]);
    }
    for (const l of lines) {
      g.strokeStyle = l.c; g.globalAlpha = Math.min(1, l.life / l.max * 1.5); g.lineWidth = 1; g.beginPath(); g.moveTo(l.x, l.y);
      if (l.zig) { const mx = (l.x + l.tx) / 2 + (rnd() - 0.5) * 8, my = (l.y + l.ty) / 2 + (rnd() - 0.5) * 8; g.lineTo(mx, my); }
      g.lineTo(l.tx, l.ty); g.stroke(); g.globalAlpha = 1;
      light.push([l.tx, l.ty, l.c, 6]);
    }
    for (const t of texts) { g.globalAlpha = Math.min(1, t.life / t.max * 2); pixelText(g, t.s, t.x + 1, t.y + 1, K.ink); pixelText(g, t.s, t.x, t.y, t.c); g.globalAlpha = 1; }
  }

  return { onEvent, update, draw, trail, get shake() { return shake; }, get flash() { return flash; }, get kickX() { return kx; }, get kickY() { return ky; }, takeStop() { const v = stop; stop = 0; return v; }, glowDot };
}
