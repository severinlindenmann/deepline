// Event pictures (PER-321): one small pixel scene per event (sky, a planet or glow, ships from the sprite sheet, one effect), drawn once
// on a 160x72 canvas and shown pixelated. Drawing only, colours from the one palette, no emoji. Unknown ids get a plain starfield.
import { K } from '../render/palette.js';
import { sprite } from '../render/sprites.js';
import { frameCanvas } from '../render/sheet.js';

const W = 160, H = 72;
// sky: [top, bottom] colours; glow: [x, y, r, colour] soft dithered disc; ships: [kind, x, y, scale, variant, flip]; fx: extra drawing
const SCENES = {
  distress: { sky: [K.void, K.steel1], glow: [118, 30, 16, K.alert], ships: [['miner', 104, 26, 2, 'base', 1], ['fighter', 30, 40, 1], ['fighter', 22, 30, 1]], fx: 'beacon' },
  derelict: { sky: [K.void, K.steel1], ships: [['mother', 70, 18, 2, 'base', 0, 0.55]], fx: 'debris' },
  defector: { sky: [K.hive0, K.void], glow: [128, 36, 22, K.hive3], ships: [['drone', 120, 30, 1], ['drone', 136, 44, 1], ['drone', 128, 18, 1], ['drone', 70, 32, 2, 'amber', 1]] },
  toll: { sky: [K.void, K.ash0], ships: [['raider', 98, 18, 2, 'base', 1], ['raider', 116, 40, 2, 'base', 1], ['hook', 132, 26, 1, 'base', 1], ['fighter', 30, 32, 2]], fx: 'lane' },
  storm: { sky: [K.violet0, K.void], fx: 'crystals', ships: [['fighter', 24, 36, 2]] },
  forge: { sky: [K.void, K.ember], glow: [80, 40, 18, K.fire1], ships: [['fighter', 40, 30, 1], ['fighter', 40, 44, 1], ['heavy', 108, 34, 2]], fx: 'sparks' },
  smuggler: { sky: [K.void, K.steel1], ships: [['convoy', 96, 22, 2, 'base', 1], ['fighter', 30, 34, 2]], fx: 'crate' },
  colony: { sky: [K.void, K.steel1], planet: [124, 58, 30, K.ore1, K.ore0], ships: [['miner', 98, 28, 1], ['miner', 112, 20, 1], ['drone', 60, 18, 1], ['drone', 50, 30, 1], ['drone', 62, 38, 1]] },
  beacon: { sky: [K.hive0, K.void], glow: [80, 36, 20, K.hive5], fx: 'pulse', ships: [['spine', 74, 26, 2]] },
  graveyard: { sky: [K.void, K.rock1], fx: 'hulls', ships: [['heavy', 84, 30, 2, 'base', 0, 0.5], ['elite', 40, 20, 1, 'base', 1, 0.5], ['fighter', 120, 46, 1, 'base', 0, 0.5]] },
  oracle: { sky: [K.void, K.rep0], glow: [80, 36, 14, K.cyan1], fx: 'core' },
  vault: { sky: [K.void, K.rep0], glow: [80, 36, 12, K.violet3], fx: 'core' },
  rift: { sky: [K.void, K.violet0], fx: 'rift', ships: [['fighter', 30, 32, 2]] },
  refugees: { sky: [K.void, K.steel1], ships: [['convoy', 60, 16, 1, 'base', 0], ['miner', 92, 34, 1], ['miner', 110, 28, 1], ['convoy', 126, 42, 1], ['fighter', 30, 48, 1]] },
  veteran: { sky: [K.void, K.steel1], glow: [100, 30, 18, K.cyan2], ships: [['miner', 98, 30, 2, 'base', 0], ['heavy', 40, 36, 2], ['fighter', 24, 26, 1]] },
  nursery: { sky: [K.hive0, K.hive1], glow: [96, 40, 22, K.hive4], fx: 'eggs', ships: [['heavy', 26, 30, 2]] },
};

const hash = (x, y, s) => { let n = (x * 374761393 + y * 668265263 + s * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, 1, 1); };
// a disc that fades out with Bayer dither (glows, planets)
function disc(g, cx, cy, r, c, solid = false, dark = '') {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.sqrt(x * x + y * y) / r; if (d > 1) continue;
    if (solid) px(g, cx + x, cy + y, dark && (x + y) / r + (dith(x, y) - 0.5) * 0.5 > 0.25 ? dark : c);
    else if (dith(cx + x, cy + y) < (1 - d) * 0.55) px(g, cx + x, cy + y, c);
  }
}
const FX = {
  beacon: (g) => { for (let i = 0; i < 3; i++) for (let a = 0; a < 40; a++) { const t = a / 40 * 6.283; if (a % 2) px(g, 108 + Math.cos(t) * (6 + i * 6), 30 + Math.sin(t) * (6 + i * 6), i ? K.hive7 : K.alert); } },
  debris: (g) => { for (let i = 0; i < 30; i++) px(g, 40 + hash(i, 1, 3) * 90, 10 + hash(i, 2, 3) * 52, hash(i, 3, 3) < 0.5 ? K.steel3 : K.rock4); },
  lane: (g) => { for (let x = 6; x < W - 6; x += 4) { px(g, x, 12, K.gold1); px(g, x, 60, K.gold1); } },
  crystals: (g) => { for (let i = 0; i < 46; i++) { const x = 50 + hash(i, 1, 9) * 108, y = 4 + hash(i, 2, 9) * 64, c = hash(i, 3, 9) < 0.4 ? K.violet3 : K.violet2; px(g, x, y, c); if (hash(i, 4, 9) < 0.5) { px(g, x + 1, y, c); px(g, x, y + 1, K.violet1); } } },
  sparks: (g) => { for (let i = 0; i < 24; i++) px(g, 70 + hash(i, 1, 4) * 22, 30 + hash(i, 2, 4) * 20, hash(i, 3, 4) < 0.5 ? K.fire4 : K.fire2); for (let x = 60; x < 100; x++) px(g, x, 52, K.steel3); },
  crate: (g) => { g.fillStyle = K.gold0; g.fillRect(70, 32, 10, 8); g.fillStyle = K.gold1; g.fillRect(71, 33, 8, 1); g.fillRect(71, 36, 8, 1); g.fillStyle = K.gold2; g.fillRect(74, 32, 2, 8); },
  pulse: (g) => { for (let i = 0; i < 4; i++) for (let a = 0; a < 64; a++) { const t = a / 64 * 6.283; if ((a + i) % 3 === 0) px(g, 80 + Math.cos(t) * (14 + i * 8), 36 + Math.sin(t) * (10 + i * 6), i < 2 ? K.hive7 : K.hive5); } },
  hulls: (g) => { for (let i = 0; i < 9; i++) { const x = 8 + hash(i, 1, 7) * 140, y = 6 + hash(i, 2, 7) * 58, w = 4 + (hash(i, 3, 7) * 8 | 0); g.fillStyle = K.rock2; g.fillRect(x, y, w, 2); g.fillStyle = K.rock3; g.fillRect(x, y, w, 1); } },
  core: (g) => { disc(g, 80, 36, 7, K.cyan2, true, K.cyan0); px(g, 78, 34, K.cyan3); px(g, 79, 34, K.white); for (let a = 0; a < 48; a++) { const t = a / 48 * 6.283; if (a % 4 === 0) px(g, 80 + Math.cos(t) * 13, 36 + Math.sin(t) * 13, K.cyan1); } },
  rift: (g) => { let x = 70; for (let y = 2; y < H - 2; y++) { x += (hash(y, 1, 11) - 0.5) * 6; px(g, x, y, K.white); px(g, x + 1, y, K.violet3); px(g, x - 1, y, K.violet2); if (hash(y, 2, 11) < 0.2) px(g, x + 3, y, K.cyan2); } },
  eggs: (g) => { for (let i = 0; i < 9; i++) { const x = 76 + hash(i, 1, 5) * 44, y = 26 + hash(i, 2, 5) * 30; disc(g, x | 0, y | 0, 3, K.hive7, true, K.hive5); px(g, (x | 0) - 1, (y | 0) - 1, K.hive10); } },
};
const cache = new Map();
// The picture of event `id` as a data URL (cached). The event screen shows it scaled up with image-rendering: pixelated.
export function eventArt(id) {
  if (cache.has(id)) return cache.get(id);
  const S = SCENES[id] || { sky: [K.void, K.steel1] }, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px(g, x, y, dith(x, y) < y / H ? S.sky[1] : S.sky[0]);
  let seed = 0; for (const ch of id) seed = seed * 31 + ch.charCodeAt(0);
  for (let i = 0; i < 70; i++) { const h = hash(i, 7, seed); px(g, hash(i, 1, seed) * W, hash(i, 2, seed) * H, h < 0.15 ? K.white : h < 0.5 ? K.star : K.steel3); }
  if (S.planet) { const [x, y, r, c1, c2] = S.planet; disc(g, x, y, r, c1, true, c2); }
  if (S.glow) { const [x, y, r, col] = S.glow; disc(g, x, y, r, col); }
  if (S.fx && FX[S.fx]) FX[S.fx](g);
  for (const [kind, x, y, sc = 1, variant = 'base', flip = 0, alpha = 1] of S.ships || []) {
    const f = frameCanvas(sprite(kind, variant), sc);
    g.save(); g.globalAlpha = alpha;
    if (flip) { g.translate(x + f.width, y); g.scale(-1, 1); g.drawImage(f, 0, 0); } else g.drawImage(f, x, y);
    g.restore();
  }
  g.fillStyle = K.steel2; g.fillRect(0, 0, W, 1); g.fillRect(0, H - 1, W, 1); g.fillRect(0, 0, 1, H); g.fillRect(W - 1, 0, 1, H);
  const url = c.toDataURL(); cache.set(id, url); return url;
}
export const EVENT_ART_IDS = Object.keys(SCENES);
