// Ghost League fight view (PER-417): draws the two lines of a league fight from its state and events, with the game's
// sprites, blasts and palette. Phone (tall canvas): your line below, the ghost above; wide canvas: you left, ghost right.
// Reads the fight only; its effects keep their own clock. Damage numbers float, the front ship has a ring.
import { sprite } from './sprites.js';
import { blit, frameCanvas, get, canvas } from './sheet.js';
import { turned } from './turn.js';
import { blast, BLAST_FRAMES } from './anim.js';
import { buildBackground } from './background.js';
import { K } from './palette.js';
import { LSHIPS, LMOTHERS } from '../sim/data/league.js';

const SPR = (k) => (LSHIPS[k] ? LSHIPS[k].sprite : 'swarmling');
// a ghost ship: the same sprite with a violet sheen on its own pixels only (kept in the atlas)
function ghostFrame(f) {
  return get('lg-ghost:' + f.key, () => { const c = canvas(f.w, f.h), g = c.getContext('2d'); blit(g, f, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.38; g.fillStyle = K.violet2; g.fillRect(0, 0, f.w, f.h); return c; }, 'turned');
}
const SHOT = { '': K.cyan2, fast: K.cyan3, pierce: K.cyan2, chain: K.violet2, snipe: K.gold2, heavy: K.fire2, repair: K.rep2, mines: K.fire1 };

export function makeLeagueView(cv) {
  const g = cv.getContext('2d');
  let W = 0, H = 0, tall = false, bg = null, scale = 2;
  const pos = new Map(), fx = { shots: [], nums: [], blasts: [], rings: [] };
  let shake = 0;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = 1;
    tall = r.height > r.width * 1.05;
    scale = Math.max(1, Math.round(Math.min(r.width, r.height) / (tall ? 190 : 200)));
    W = Math.max(120, Math.round(r.width * dpr / scale)); H = Math.max(120, Math.round(r.height * dpr / scale));
    cv.width = W; cv.height = H; g.imageSmoothingEnabled = false; bg = buildBackground(W, H, 17);
  }
  // where slot i of side s stands: fronts face each other across the middle
  function slot(s, i) {
    const gap = tall ? Math.min(22, (H / 2 - 34) / 7) : Math.min(30, (W / 2 - 50) / 7), zig = (i % 2 ? 1 : -1) * (tall ? 14 : 10);
    if (tall) return { x: W / 2 + zig, y: s ? H / 2 - 22 - i * gap : H / 2 + 22 + i * gap };
    return { x: s ? W / 2 + 26 + i * gap : W / 2 - 26 - i * gap, y: H / 2 + zig };
  }
  function frameOf(k, s) {
    const f = sprite(SPR(k));
    if (!tall) return { f, flip: s === 1 };
    return { f: turned(f, s ? 12 : 0), flip: false };
  }
  function onEvent(e, f) {
    const p = pos.get(e.id);
    if (e.type === 'shot' && p) { const q = pos.get(e.to); if (q) fx.shots.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, c: e.echo ? K.gold3 : SHOT[e.sp] || K.cyan2, age: 0, life: e.sp === 'heavy' ? 0.22 : 0.14, w: e.sp === 'heavy' ? 2 : 1, side: e.side }); }
    if (e.type === 'hit' && p) { fx.nums.push({ x: p.x + (fx.nums.length % 3 - 1) * 4, y: p.y - 6, text: '-' + e.dmg, c: e.how === 'mine' ? K.fire2 : e.side ? K.white : K.alert, age: 0 }); if (e.dmg >= 8) shake = Math.min(3, shake + 1); }
    if (e.type === 'heal' && p) fx.nums.push({ x: p.x, y: p.y - 6, text: '+' + e.amount, c: K.rep2, age: 0 });
    if (e.type === 'die' && p) { fx.blasts.push({ x: p.x, y: p.y, cls: e.mini ? 's' : 'm', ramp: e.side ? 'violet' : 'fire', age: 0, life: e.mini ? 0.35 : 0.5 }); p.dead = true; p.deadAt = 0; }
    if (e.type === 'spawn' || e.type === 'revive') { const from = pos.get(e.from); if (from) pos.set(e.id, { x: from.x, y: from.y }); if (e.type === 'revive') fx.rings.push({ id: e.id, c: K.rep2, age: 0 }); }
    if (e.type === 'od') { for (const u of f.sides[e.side].line) fx.rings.push({ id: u.id, c: e.side ? K.violet2 : K.gold2, age: 0 }); }
  }
  function update(dt, f) {
    for (let s = 0; s < 2; s++) f.sides[s].line.forEach((u, i) => {
      const t = slot(s, i), p = pos.get(u.id);
      if (!p) { pos.set(u.id, { x: t.x + (tall ? 0 : s ? 60 : -60), y: t.y + (tall ? (s ? -60 : 60) : 0) }); return; }
      p.x += (t.x - p.x) * Math.min(1, dt * 6); p.y += (t.y - p.y) * Math.min(1, dt * 6);
    });
    for (const k of ['shots', 'nums', 'blasts', 'rings']) { for (const x of fx[k]) x.age += dt; }
    fx.shots = fx.shots.filter(x => x.age < x.life); fx.nums = fx.nums.filter(x => x.age < 0.9); fx.blasts = fx.blasts.filter(x => x.age < x.life); fx.rings = fx.rings.filter(x => x.age < 0.6);
    shake = Math.max(0, shake - dt * 8);
  }
  function text(str, x, y, c, size = 7) {
    g.font = `bold ${size}px ui-monospace, Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = K.ink; g.fillText(str, x + 1, y + 1); g.fillStyle = c; g.fillText(str, x, y);
  }
  function draw(f, wall = 0) {
    if (!bg) resize();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(bg, 0, 0);
    const sx = shake ? ((wall * 97) % 2 - 1) * shake : 0; g.setTransform(1, 0, 0, 1, Math.round(sx), 0);
    // motherships far back, one rule each
    for (let s = 0; s < 2; s++) {
      const m = LMOTHERS[f.fleets[s].mother] || LMOTHERS.prospector, fr = sprite(m.sprite), tf = tall ? turned(fr, s ? 12 : 0) : fr;
      const x = tall ? W / 2 - tf.w / 2 : s ? W - tf.w - 2 : 2, y = tall ? (s ? 2 : H - tf.h - 2) : H / 2 - tf.h / 2;
      g.globalAlpha = 0.55; blit(g, tf, Math.round(x), Math.round(y), !tall && s === 1); g.globalAlpha = 1;
    }
    for (const sh of fx.shots) { g.strokeStyle = sh.c; g.lineWidth = sh.w; g.globalAlpha = 1 - sh.age / sh.life; g.beginPath(); g.moveTo(sh.x1, sh.y1); g.lineTo(sh.x2, sh.y2); g.stroke(); g.globalAlpha = 1; }
    for (let s = 0; s < 2; s++) {
      const side = f.sides[s];
      side.line.forEach((u, i) => {
        const p = pos.get(u.id); if (!p) return;
        const { f: fr, flip } = frameOf(u.k, s), x = Math.round(p.x - fr.w / 2), y = Math.round(p.y - fr.h / 2);
        blit(g, s === 1 ? ghostFrame(fr) : fr, x, y, flip); // ghosts have a violet sheen
        // hull bar under the ship, gold pips for the merge level
        const bw = Math.max(10, fr.w), fy = tall ? (s ? y - 4 : y + fr.h + 2) : y + fr.h + 2;
        g.fillStyle = K.steel1; g.fillRect(Math.round(p.x - bw / 2), fy, bw, 2);
        g.fillStyle = s ? K.violet2 : K.cyan2; g.fillRect(Math.round(p.x - bw / 2), fy, Math.max(0, Math.round(bw * u.hp / u.maxhp)), 2);
        for (let m = 1; m < u.mk; m++) { g.fillStyle = K.gold2; g.fillRect(Math.round(p.x - bw / 2) + (m - 1) * 3, fy + 3, 2, 2); }
        if (i === 0) { g.strokeStyle = K.gold1; g.globalAlpha = 0.5 + 0.3 * Math.sin(wall * 5); g.beginPath(); g.arc(p.x, p.y, Math.max(fr.w, fr.h) / 2 + 3, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
        if (side.od.left > 0) { g.fillStyle = s ? K.violet3 : K.fire3; g.globalAlpha = 0.35 + 0.25 * Math.sin(wall * 18); g.beginPath(); g.arc(p.x, p.y, Math.max(fr.w, fr.h) / 2, 0, 6.283); g.fill(); g.globalAlpha = 1; }
      });
    }
    // Overdrive: brackets on every enemy ship while it is ready (tap one to aim), a reticle on the focused ship while it runs
    const me = f.sides[0].od, ready = me.left <= 0 && f.t >= me.next && f.phase === 'play';
    for (const u of f.sides[1].line) {
      const p = pos.get(u.id); if (!p) continue;
      const focus = me.left > 0 && me.focus === u.id;
      if (!ready && !focus) continue;
      const r = focus ? 9 + Math.sin(wall * 12) : 8, c = focus ? K.alert : K.gold2;
      g.strokeStyle = c; g.globalAlpha = focus ? 1 : 0.45 + 0.35 * Math.sin(wall * 4); g.lineWidth = 1;
      for (const [sx2, sy2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(p.x + sx2 * r, p.y + sy2 * (r - 3)); g.lineTo(p.x + sx2 * r, p.y + sy2 * r); g.lineTo(p.x + sx2 * (r - 3), p.y + sy2 * r); g.stroke(); }
      g.globalAlpha = 1;
    }
    for (const r of fx.rings) { const p = pos.get(r.id); if (!p) continue; g.strokeStyle = r.c; g.globalAlpha = 1 - r.age / 0.6; g.beginPath(); g.arc(p.x, p.y, 6 + r.age * 20, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
    for (const b of fx.blasts) { const fr = blast(b.cls, b.ramp, Math.min(BLAST_FRAMES - 1, Math.floor(b.age / b.life * BLAST_FRAMES))); blit(g, fr, Math.round(b.x - fr.w / 2), Math.round(b.y - fr.h / 2)); }
    for (const n of fx.nums) text(n.text, n.x, n.y - n.age * 14, n.c);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // the enemy ship under a point of the canvas (canvas pixels), generous radius for thumbs
  function pick(x, y, side = 1) {
    let best = 0, bd = 1e9;
    for (const [id, p] of pos) { if (p.dead) continue; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = id; } }
    void side; return bd <= 20 * 20 ? best : 0;
  }
  function reset() { pos.clear(); fx.shots = []; fx.nums = []; fx.blasts = []; fx.rings = []; }
  return { resize, draw, update, onEvent, reset, pick, get tall() { return tall; } };
}
// A small picture of a ship for the dock cards (data URL, cached): facing right for you, mirrored for a ghost.
const cache = new Map();
export function shipPic(k, scale = 2, mirror = false) {
  const key = k + scale + mirror; if (cache.has(key)) return cache.get(key);
  const fr = sprite(SPR(k)), c = frameCanvas(fr, scale);
  let url = c.toDataURL();
  if (mirror) { const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const mg = m.getContext('2d'); mg.translate(c.width, 0); mg.scale(-1, 1); mg.drawImage(c, 0, 0); url = m.toDataURL(); }
  cache.set(key, url); return url;
}
export const motherPic = (key, scale = 2) => { const m = LMOTHERS[key] || LMOTHERS.prospector; const c = frameCanvas(sprite(m.sprite), scale); return c.toDataURL(); };
