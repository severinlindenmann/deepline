// Pixel sprites. Ships are drawn as text maps (top half + centre row); the bottom half is mirrored and
// shaded one step darker, and a dark outline is added around every sprite. See docs/art.md.

import { K } from './palette.js';
import { canvas, get, frameCanvas } from './sheet.js';

export const PAL = {
  k: K.ink,
  1: K.steel1, 2: K.steel2, 3: K.steel3, 4: K.steel4, 5: K.steel5, 6: K.steel6,
  c: K.cyan1, C: K.cyan2, W: K.cyan3,
  o: K.fire1, y: K.fire3, Y: K.fire4,
  e: K.gold1, E: K.gold2,
  v: K.violet0, V: K.violet1, u: K.violet2, U: K.violet3,
  a: K.hive1, b: K.hive3, r: K.hive5, R: K.hive7, p: K.hive9, P: K.hive10, g: K.acid1,
};
const DARKER = { v: 'a', V: 'v', u: 'V', U: 'u', 6: '5', 5: '4', 4: '3', 3: '2', 2: '1', P: 'p', p: 'R', R: 'r', r: 'b', W: 'C', E: 'e' };
// elite colours: amber is the hive drone in gold and orange (violet has its own bigger map, 'brute')
const AMBER = { b: 'e', r: 'o', R: 'y', p: 'Y', P: 'W', a: '1' };
const GLOW = new Set(['o', 'y', 'Y', 'C', 'W', 'g', 'E']);

// top rows from the top edge to just above the centre, then the centre row.
const MAPS = {
  mother: {
    top: [
      '                     3455',
      '                    345564',
      '                   23444443',
      '                   2cCWWCc3',
      '               22233344443335',
      '           12222333333333333332222',
      '        11123333444444444443333332222',
      '      112234444555555555555444444433332',
      '   oy1223341c1c1c1c1c34455666666555544444432',
      '  oyY12233411c1c1c1c1c344444444444444444455554432',
      ' oyYY122333333333333333333333333333333333333555544322',
      ' oyYW12233322222222222222333333344444444444444444466542',
      'oyYWW1223321111111111111123333334cCCCCCCCCCc33344444466553',
    ],
    mid: 'oyYWW1223321111111111111123333334cWWWWWWWWWc333444444666655C',
    skipMirror: 4, // the bridge (first 4 rows) is not mirrored to the bottom
  },
  fighter: { top: [' 45', '2456', 'oy23455'], mid: 'Yo234cW6' },
  heavy: { top: ['  345', ' 23456', '1223445', 'oy2334455'], mid: 'Yo12334cCW65' },
  elite: { top: ['   eE', '  2eE5', ' 123456', '11223455e', 'oy122334456'], mid: 'YYo1223cCWW665' },
  miner: { top: [' ee', '2345', 'o23Y56'], mid: 'Yo23e5566' },
  drone: { top: ['  b', ' brR', 'abrRp'], mid: 'gbrRPpP' },
  brute: { top: ['    v', '   vVu', '  avVuU', ' avVVuUU', 'avVVuuUUu', 'gavVVuUUUu'], mid: 'ggavVVuUUUuUu' }, // violet elite drone, bigger
  harvester: { top: ['  bbr', ' abrRR', 'abrRRpR', 'abrrgRpp'], mid: 'abrRgRPpb' },
};

function buildRows(m) {
  const top = m.top, skip = m.skipMirror || 0;
  const bottom = top.slice(skip).reverse().map(row => [...row].map(ch => DARKER[ch] || ch).join(''));
  return [...top, m.mid, ...bottom];
}

function rasterRows(rows, { outline = true, tint = null } = {}) {
  const w = Math.max(...rows.map(r => r.length)) + 2, h = rows.length + 2;
  const grid = Array.from({ length: h }, () => Array(w).fill(' '));
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ' ' && ch !== '.') grid[y + 1][x + 1] = ch; }));
  if (outline) {
    const filled = (x, y) => grid[y] && grid[y][x] && grid[y][x] !== ' ' && grid[y][x] !== 'k';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (grid[y][x] === ' ' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) grid[y][x] = 'k';
  }
  const c = canvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = grid[y][x]; if (ch === ' ') continue;
    g.fillStyle = tint && ch !== 'k' ? tint : PAL[ch]; g.fillRect(x, y, 1, 1);
  }
  return c;
}

// glow-only layer of a sprite (engine, windows), used for additive light
function glowRows(rows) {
  return rows.map(r => [...r].map(ch => (GLOW.has(ch) ? ch : ' ')).join(''));
}

export function sprite(kind, variant = 'base') {
  return get('ship:' + kind + ':' + variant, () => {
    if (MAPS[kind]) {
      const rows = buildRows(MAPS[kind]);
      if (variant === 'flash') return rasterRows(rows, { tint: K.white });
      if (variant === 'amber') return rasterRows(rows.map(r => [...r].map(ch => AMBER[ch] || ch).join('')));
      if (variant === 'glow') return rasterRows(glowRows(rows), { outline: false });
      return rasterRows(rows);
    }
    if (kind === 'core') return coreSprite(+variant || 0);
    return spineSprite(variant === 'flash');
  }, MAPS[kind] ? 'ships' : 'hive');
}

// ---------- noise and dithering helpers ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
export function hashNoise(seed) {
  const h = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 982451653) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const smooth = (t) => t * t * (3 - 2 * t);
  const v = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x, y, oct = 4) => { let s = 0, amp = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += v(x * f, y * f) * amp; n += amp; amp *= 0.5; f *= 2; } return s / n; };
}
const ramp = (list, t, x, y) => {
  const i = Math.max(0, Math.min(list.length - 1, t * (list.length - 1) + bayer(x, y) - 0.5));
  return list[Math.round(i)];
};

// ---------- asteroids ----------
const ROCK = [K.rock0, K.rock1, K.rock2, K.rock3, K.rock4, K.rock5];
const ORE = [K.ore0, K.ore1, K.fire2, K.ore3];
export function rockSprite(rock, fill) {
  const bucket = Math.ceil(fill * 4);
  return get('rock:' + rock.id + ':' + bucket, () => rockCanvas(rock, fill), 'rocks');
}
function rockCanvas(rock, fill) {
  const R = Math.ceil(rock.r * 1.25) + 2, size = R * 2 + 1, c = canvas(size, size), g = c.getContext('2d');
  const n = hashNoise(rock.look), crystal = rock.kind === 'crystal';
  const lx = -0.6, ly = -0.65, lz = 0.45;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const edge = rock.r * (0.88 + 0.28 * n(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 3));
    if (d > edge) continue;
    const nx = dx / edge, ny = dy / edge, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    let light = Math.max(0, nx * lx + ny * ly + nz * lz) * 0.9 + 0.08;
    const crater = n(x * 0.35 + 9, y * 0.35 + 3, 2);
    if (crater > 0.68) light *= 0.55; else if (crater > 0.62) light *= 1.25;
    if (d > edge - 1.2) light *= 0.7;
    let col = ramp(ROCK, Math.min(1, light), x, y);
    const vein = n(x * 0.5 + 40, y * 0.5 + 40, 3);
    if (!crystal && fill > 0 && vein > 0.66 - fill * 0.06 && d < edge - 1) col = ramp(ORE, Math.min(1, (vein - 0.6) * 3 + light * 0.4) * Math.max(0.35, fill), x, y);
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  if (crystal && fill > 0) { // crystal shards poking out
    const shards = [[-0.3, -0.5, 5], [0.35, -0.2, 4], [0, 0.35, 4], [-0.5, 0.2, 3]];
    for (const [sx, sy, h] of shards) {
      const bx = Math.round(R + sx * rock.r), by = Math.round(R + sy * rock.r);
      for (let i = 0; i < h; i++) for (let j = -Math.floor((h - i) / 2); j <= Math.floor((h - i) / 2); j++) {
        g.fillStyle = j < 0 ? K.gold2 : i === h - 1 ? K.white : j === 0 ? K.gold3 : K.gold1;
        g.fillRect(bx + j, by - i, 1, 1);
      }
    }
  }
  return c;
}

// ---------- hive core and spine (organic) ----------
const HIVE = [K.hive0, K.hive1, K.hive3, K.hive5, K.hive7, K.hive9];
function coreSprite(frame) {
  const R = 26, size = R * 2 + 1, c = canvas(size, size), g = c.getContext('2d'), n = hashNoise(77);
  const pulse = 0.5 + 0.5 * Math.sin(frame / 8 * Math.PI * 2);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const spikes = Math.pow(Math.max(0, Math.cos(ang * 7 + 0.4)), 18) * 6;
    const edge = 19 + 2.5 * n(Math.cos(ang) * 2 + 3, Math.sin(ang) * 2 + 3, 3) + spikes;
    if (d > edge) continue;
    const nx = dx / 22, ny = dy / 22, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    let light = Math.max(0, -0.55 * nx - 0.6 * ny + 0.5 * nz) + 0.1;
    const vein = Math.abs(n(x * 0.22, y * 0.22, 3) - 0.5);
    let col = ramp(HIVE, Math.min(1, light * 0.85), x, y);
    if (vein < 0.035 + pulse * 0.02 && d < 18) col = pulse > 0.5 ? K.hive9 : K.hive7;
    if (d < 6.5) col = d < 2.5 ? K.acid2 : d < 4.5 ? K.acid1 : K.acid0;
    else if (d < 8) col = K.hive0;
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return c;
}
function spineSprite(flash) {
  const rows = [
    '     P     ',
    '     p     ',
    '    rRr    ',
    '    rRr    ',
    '   brRpb   ',
    '  abrRpRb  ',
    ' abrrgRRrb ',
    'abrrgggRrba',
    ' abrrgRrrb ',
    '  abbrrba  ',
    '   aabaa   ',
  ];
  return rasterRows(rows, { tint: flash ? K.white : null });
}

// glow sprite: soft round light in one colour, for additive drawing
export function glowDot(color, r) { return get('glow:' + color + ':' + r, () => glowCanvas(color, r), 'light'); }
function glowCanvas(color, r) {
  const size = r * 2 + 1, c = canvas(size, size), g = c.getContext('2d');
  const grd = g.createRadialGradient(r + 0.5, r + 0.5, 0, r + 0.5, r + 0.5, r);
  grd.addColorStop(0, color); grd.addColorStop(0.35, color + '88'); grd.addColorStop(1, color + '00');
  g.fillStyle = grd; g.fillRect(0, 0, size, size);
  return c;
}

// tiny 3x5 pixel font for numbers and short words in the world
const FONT = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  '+': '000010111010000', '-': '000000111000000', 'x': '000101010101000',
};
export function pixelText(g, text, x, y, color) {
  g.fillStyle = color;
  let cx = Math.round(x - text.length * 2), cy = Math.round(y);
  for (const ch of text) {
    const f = FONT[ch];
    if (f) for (let i = 0; i < 15; i++) if (f[i] === '1') g.fillRect(cx + (i % 3), cy + Math.floor(i / 3), 1, 1);
    cx += 4;
  }
}

export function spriteDataUrl(kind, scale = 3) {
  return frameCanvas(sprite(kind), scale).toDataURL();
}
