// Pixel sprites. Ships are drawn as text maps (top half + centre row); the bottom half is mirrored and
// shaded one step darker, and a dark outline is added around every sprite. See docs/art.md.

import { K } from './palette.js';
import { canvas, get, frameCanvas } from './sheet.js';
import { BRANCH_MAPS } from './branchsprites.js';

export const PAL = {
  k: K.ink,
  1: K.steel1, 2: K.steel2, 3: K.steel3, 4: K.steel4, 5: K.steel5, 6: K.steel6,
  c: K.cyan1, C: K.cyan2, W: K.cyan3,
  o: K.fire1, y: K.fire3, Y: K.fire4,
  e: K.gold1, E: K.gold2, q: K.ore1, Q: K.ore3, d: K.cyan0,
  v: K.violet0, V: K.violet1, u: K.violet2, U: K.violet3,
  a: K.hive1, b: K.hive3, r: K.hive5, R: K.hive7, p: K.hive9, P: K.hive10, g: K.acid1, m: K.acid0, G: K.acid2,
};
const DARKER = { v: 'a', V: 'v', u: 'V', U: 'u', 6: '5', 5: '4', 4: '3', 3: '2', 2: '1', P: 'p', p: 'R', R: 'r', r: 'b', W: 'C', E: 'e' };
// elite colours: amber is the hive drone in gold and orange (violet has its own bigger map, 'brute')
const AMBER = { b: 'e', r: 'o', R: 'y', p: 'Y', P: 'W', a: '1' };
// the outline on the shadow side carries the team: cyan for the fleet, dark pink for the hive (PER-315)
const TEAM = { mother: K.cyan0, mother_bulwark: K.cyan0, mother_carrier: K.cyan0, mother_mind: K.cyan0, mother_corsair: K.cyan0, mother_foundry: K.cyan0, mother_scrapper: K.cyan0, mother_guild: K.cyan0, hauler: K.cyan0, merc: K.cyan0, crate: K.steel1, salvager: K.cyan0, minelayer: K.cyan0, flare: K.cyan0, wreck: K.steel1, raider: K.cyan0, hook: K.cyan0, swarmling: K.cyan0, dart: K.cyan0, anvil: K.cyan0, longbow: K.cyan0, mender: K.cyan0, fighter: K.cyan0, heavy: K.cyan0, elite: K.cyan0, miner: K.cyan0, drone: K.hive2, brute: K.hive2, harvester: K.hive2, aegis: K.hive2, splitter: K.hive2, hraider: K.hive2, convoy: K.hive2, mite: K.hive2, mortar: K.hive2 };
for (const k of Object.keys(BRANCH_MAPS)) TEAM[k] = K.cyan0; // PER-322: the fleet's cyan outline
// PER-325: the pilot's ship paint swaps the cyan team outline of the fleet; the cache key carries it
let PAINT = '';
export const setPaint = (color) => { PAINT = color || ''; };
const teamOf = (kind) => (TEAM[kind] === K.cyan0 && PAINT ? PAINT : TEAM[kind]);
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
      '   dC1223341c1c1c1c1c34455666666555544444432',
      '  dCW12233411c1c1c1c1c344444444444444444455554432',
      ' dCWW122333333333333333333333333333333333333555544322',
      ' dCWW12233322222222222222333333344444444444444444466542',
      'dCWWW1223321111111111111123333334cCCCCCCCCCc33344444466553',
    ],
    mid: 'dCWWW1223321111111111111123333334cWWWWWWWWWc333444444666655C',
    skipMirror: 4, // the bridge (first 4 rows) is not mirrored to the bottom
  },
  // The other motherships (PER-339): Bulwark thick plates and two gun turrets (gold), Carrier a long flat flight deck, Mind a round hull with a violet core.
  mother_bulwark: {
    top: [
      '          eE            eE',
      '         4554          4554',
      '       23444444444444444444443',
      '     1223333444455554444333332',
      '   112233444455555555554444433332',
      '  dC12233441c1c1c1c34455666655544443',
      ' dCW1223344555555555555555555555544432',
      ' dCW1223334444444444444444444444444443322',
      'dCWW12233322222222222233333344444444466542',
      'dCWW1223321111111111112333334cCCCCCCCc344665',
    ],
    mid: 'dCWW1223321111111111112333334cWWWWWWWc3446655C',
    skipMirror: 2,
  },
  mother_carrier: {
    top: [
      '                              2345',
      '                             234554',
      '   11122222222333333333333334455555443',
      '  dC1223333333333333333333333333333344443',
      ' dCW122c1c1c1c1c1c1c1c1c1c1c1c13333444445',
      'dCWW1222222222222222222222222222223344444665',
    ],
    mid: 'dCWW12111111111111111111111111111123344446666C',
    skipMirror: 2,
  },
  mother_mind: {
    top: [
      '              3455543',
      '          2234455555544322',
      '       1223344455555554443322',
      '     1122334VVuuuuuuVV5554443322',
      '   dC12233VuUUUUUUUUuV55554444332',
      '  dCW1223VuUUUUUUUUUUuV5555544443',
      ' dCWW122VuUUUUUUUUUUUUuV55554444665',
      'dCWWW122VuUUUUUUUUUUUUuV5555444466553',
    ],
    mid: 'dCWWW122VuUUUUUUUUUUUUuV55554444666655C',
  },
  // Faction roster (PER-339): Swarmling a tiny arrow, Dart a thin needle, Anvil a heavy armoured box, Longbow a long barrel, Mender a gold cross.
  swarmling: { top: [' C', 'W123'], mid: 'WW12cC' },
  dart: { top: ['   C', 'WW1234', 'W1223455'], mid: 'WWW12234cW5' },
  anvil: { top: [' 3444443', '345555554', 'W2344444443', 'WW123333334455', 'WW1223c3c3c34556'], mid: 'WWW12233333334cC566' },
  longbow: { top: ['   2344', 'W1233455', 'WW12234455666666'], mid: 'WWW1223cCW55666666W' },
  mender: { top: ['    E', '  12E4', ' 123E45', 'W1EEEEE5'], mid: 'WW12EEEEE45' },
  // Part 2 (PER-340): Corsair a low dark-red hull with a gold boarding hook at the bow, Foundry a broad steel hull with two smokestacks and an ore tank.
  mother_corsair: {
    top: [
      '                                    eE',
      '                                    eEe',
      '                         23          Ee',
      '                        2345           EE',
      '                  1223344555   eEe      eE',
      '            112233344455555566 eEeE     eE',
      '   dC11222333444rrrRRRRRR55556666  eE   eE',
      ' dCW12233344rrrRRRRRRRRRRRRR5555566  EEEeE',
      ' dCWW122334rrbbbbbbbbbbbbrRRRRR555566666',
      'dCWWW1223rrbbaaaaaaaaaaabbrRRRRRR55566666',
    ],
    mid: 'dCWWW1223rbaaaaaaaaaaaaaabbrRRRRRRR555666666',
    skipMirror: 7,
  },
  mother_foundry: {
    top: [
      '            oy       oy',
      '           2332     2332',
      '           3443     3443',
      '           3443     3443',
      '       qQQq  22333344443335',
      '    qQQQQQq 112222333333333333332222',
      '  dC12qQQQQq3123333444444444443333332222',
      ' dCW1223qQQQq4455555555555444444433332',
      ' dCWW1223322ooyy1c1c1c1c34455666666555544432',
      'dCWWW12233322222222222222333333344444444444466542',
    ],
    mid: 'dCWWW1223321111111111111123333334cWWWWWWWc33344444466553',
    skipMirror: 4,
  },
  // Corsair ships: Raider a thin dart with a gold prow, Hook a stubby boarder with a claw. Hive supply ship: a fat hull with an ore hump.
  raider: { top: ['    E', '   1CE', ' 1223E5', 'W123345e56', 'WW12234455e66'], mid: 'WWW1223cCW55e666' },
  hook: { top: ['    eE', '  12eE4', ' 123 E45', 'W12334eE5', 'WW1223344E66'], mid: 'WWW122334cWeE56' },
  convoy: { top: ['     qQQq', '   bqQQQQq', '  abrqQQQQQp', ' abrRRqQQQRRp', 'abrRRRRRRRRRRpp', 'abrrRRRRRRRRRRRpp'], mid: 'abrRgRRRRRRRRRRRRpPP' },
  // Part 3 (PER-341): Scrapper a patchwork hull (plates of every steel tone, rust-orange patches) with a gold crane arm over the bow.
  mother_scrapper: {
    top: [
      '                              eE',
      '                             eEEe',
      '                     2      eE  E',
      '                    234    eE   E',
      '                   23445  eE    q',
      '             1223344o555eE     qQ',
      '        112223355443334444455',
      '   dC1122334o3c1c1c1c3445566o6655',
      ' dCW12234455oo333444555666665544432',
      ' dCWW1223344555yo44333444455544444432',
      'dCWWW122332111111223344o4555666666554',
    ],
    mid: 'dCWWW122332111111223344o45556666666655C',
    skipMirror: 6,
  },
  // Part 4 (PER-342): the Guild mothership is a long merchant hull with gold cargo pods stacked on the back and a teal bridge. Hauler a fat boxy tug with a gold crate,
  // a hired Mercenary a dart with a gold stripe, a crate of the outpost cache a small gold box.
  mother_guild: {
    top: [
      '              eEEe  eEEe',
      '             eEqQe eEqQe',
      '             eEqQe eEqQe',
      '        22   eEEEe eEEEe',
      '       2332  2233333444443335',
      '    12 2233 112222333333333333332222',
      '  dC122233c3123333444444444443333332222',
      ' dCW1223ccC4455555555555444444433332',
      ' dCWW1223322cCcc1c1c1c1c34455666666555544432',
      'dCWWW12233322222222222222333333344444444444466542',
    ],
    mid: 'dCWWW1223321111111111111123333334cWWWWWWWc33344444466553',
    skipMirror: 4,
  },
  hauler: { top: [' eEEe', ' eqQe', '12eEEe5', 'W1233445', 'WW122334456'], mid: 'WWW12233cC4456' },
  merc: { top: ['  eW', ' eW345', 'W1234556', 'WW12eE45566'], mid: 'WWW12eEcCW56' },
  crate: { top: [' eEEe', 'eEqQEe', 'e2332e'], mid: 'e2332e', skipMirror: 1 },
  // Salvager a boxy tug with a gold claw, Minelayer a slim hull with a glowing mine pod, Flare a tiny burning spark.
  salvager: { top: ['    eE', '   e  E', ' 1233E4', 'W1234455', 'WW12233445'], mid: 'WWW1223cC45' },
  minelayer: { top: ['  2344', ' 12oyy4', 'W123oy45', 'WW1223344'], mid: 'WWW12233cC5' },
  flare: { top: ['  y', 'WoyY'], mid: 'WoyYYy' },
  // a wreck: broken dark steel plates with a dull ember; drawn flat, never turned
  wreck: { top: ['    4  5', '   345 45', '  2345 y54', ' 234 o3445', '2344oy 3454'], mid: '23455o4 34554', skipMirror: 1 },
  // Friend ships: a cyan stripe and cyan engines; one shape per level (PER-315). Facing right, rear on the left.
  fighter: { top: ['  CW', ' CW345', 'W1234556', 'WW122345566'], mid: 'WWW1223cCW56' },   // Mk I: a small dart
  heavy: { top: ['dWW5', 'WWC345', 'WWc2345', ' 122344556', ' 11223344cC566', ' W11223344cCW5666'], mid: 'WW1122334cCWW56' }, // Mk II: twin engines
  elite: { top: ['eE', ' eEe', '  eE33', '   Ee345', '    EE34556', ' W  1e2345566', 'WW11223e3445666', 'WW1122334e45cCW666'], mid: 'WWW1122334e45cCWW56' }, // Mk III: swept wings
  miner: { top: ['   qQQq', '  1qQQQq2', ' 12333332  Ee', 'W134455553  E', 'WW2344c555'], mid: 'WWW234455c5', skipMirror: 2 }, // squat box, ore pod, two claws
  drone: { top: ['  r   R', ' brR RpR', 'abrRRRRRRp', 'arRRRRRbggp'], mid: 'rRRrRRRRbggPP' },   // beetle: horns, acid eyes, mandibles
  brute: { top: ['   v     U', '  vVu   UuU', ' avVuU UUUUu', 'avVVuuUUUUUuU', 'gavVVuUUUUUuUU', 'ggavVVuuUUUUUuUu'], mid: 'gggavVVuuUUUUUuUUUu' }, // violet elite beetle: bigger, horned
  // PER-319 hive variants: armoured grey plates (aegis), a green bloated sac (splitter), a slim orange dart (raider), a tiny green mite, a dome with a long barrel (mortar)
  aegis: { top: ['  4   5', ' 4556 6554', '34555666655p', '3455666rbggp'], mid: '34555666rRRbggPP' },
  splitter: { top: ['    mGGm', '   mgGGgm', '  mggGGggmp', ' mgggbggbgmp', 'mgggggggggggmbp', 'bmgggbgggbggggmpp'], mid: 'bmgggbgggbggggbgmppP' },
  hraider: { top: ['       y', ' o  RRRyY', 'ooRRRRRYYY'], mid: 'oRRRRRRRRyYYY' },
  mite: { top: ['  g', ' mgG'], mid: 'mgggG' },
  mortar: { top: ['  bbrr', ' abrRRp', 'abrRRRRp', 'abrRRRRRp'], mid: 'abrRRRRRpRRRppPPPP' },
  harvester: { top: ['  bbr', ' abrRR', 'abrRRpR', 'abrrgRpp'], mid: 'abrRgRPpb' },
  ...BRANCH_MAPS, // merge branches and evolutions (PER-322)
};

function buildRows(m) {
  const top = m.top, skip = m.skipMirror || 0;
  const bottom = top.slice(skip).reverse().map(row => [...row].map(ch => DARKER[ch] || ch).join(''));
  return [...top, m.mid, ...bottom];
}

function rasterRows(rows, { outline = true, tint = null, team = null } = {}) {
  const w = Math.max(...rows.map(r => r.length)) + 2, h = rows.length + 2;
  const grid = Array.from({ length: h }, () => Array(w).fill(' '));
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ' ' && ch !== '.') grid[y + 1][x + 1] = ch; }));
  if (outline) {
    const filled = (x, y) => grid[y] && grid[y][x] && grid[y][x] !== ' ' && grid[y][x] !== 'k' && grid[y][x] !== 't';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (grid[y][x] === ' ' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) grid[y][x] = (team && (filled(x - 1, y) || filled(x, y - 1))) ? 't' : 'k';
  }
  const c = canvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = grid[y][x]; if (ch === ' ') continue;
    g.fillStyle = ch === 't' ? team : tint && ch !== 'k' ? tint : PAL[ch]; g.fillRect(x, y, 1, 1);
  }
  return c;
}

// glow-only layer of a sprite (engine, windows), used for additive light
function glowRows(rows) {
  return rows.map(r => [...r].map(ch => (GLOW.has(ch) ? ch : ' ')).join(''));
}

export function sprite(kind, variant = 'base') {
  return get('ship:' + kind + ':' + variant + ':' + PAINT, () => {
    if (MAPS[kind]) {
      const rows = buildRows(MAPS[kind]);
      if (variant === 'flash') return rasterRows(rows, { tint: K.white });
      if (variant === 'amber') return rasterRows(rows.map(r => [...r].map(ch => AMBER[ch] || ch).join('')), { team: teamOf(kind) });
      if (variant === 'glow') return rasterRows(glowRows(rows), { outline: false });
      return rasterRows(rows, { team: teamOf(kind) });
    }
    if (kind === 'core') return coreSprite(+variant || 0);
    if (kind === 'boss') return buildBoss(+variant || 0, false);
    if (kind === 'boss2') return buildBoss(+variant || 0, true);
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
const ROCK = [K.rock0, K.rock1, K.rock2, K.rock3, K.rock4];
const ORE = [K.ore0, K.ore1, K.ore1, K.fire2];
export function rockSprite(rock, fill) {
  const bucket = Math.ceil(fill * 4);
  return get('rock:' + rock.id + ':' + bucket, () => rockCanvas(rock, fill), 'rocks');
}
function rockCanvas(rock, fill) {
  const R = Math.ceil(rock.r * 1.08) + 2, size = R * 2 + 1, c = canvas(size, size), g = c.getContext('2d');
  const n = hashNoise(rock.look), crystal = rock.kind === 'crystal';
  const lx = -0.6, ly = -0.65, lz = 0.45;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const edge = rock.r * (0.88 + 0.28 * n(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 3));
    if (d > edge) continue;
    const nx = dx / edge, ny = dy / edge, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    let light = Math.max(0, nx * lx + ny * ly + nz * lz) * 0.9 + 0.08;
    const crater = n(x * 0.19 + 9, y * 0.19 + 3, 2);
    if (crater > 0.68) light *= 0.55; else if (crater > 0.62) light *= 1.25;
    if (d > edge - 1.2) light *= 0.7;
    let col = ramp(ROCK, Math.min(1, light), x, y);
    const vein = n(x * 0.25 + 40, y * 0.25 + 40, 3);
    if (!crystal && fill > 0 && vein > 0.73 - fill * 0.055 && d < edge - 1) col = ramp(ORE, Math.min(1, (vein - 0.6) * 3 + light * 0.4) * Math.max(0.35, fill), x, y);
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
// A curved horn or tendril, drawn pixel by pixel from (x0, y0) along heading a0 that turns by `curl` radians over `len`.
// It tapers to a point; the side facing the top left is lighter. Colours: [shadow, body, light, tip].
function horn(g, x0, y0, a0, len, w0, curl, col) {
  let x = x0, y = y0;
  for (let s = 0; s < len; s += 0.5) {
    const t = s / len, a = a0 + curl * t, w = Math.max(0.5, w0 * (1 - t) * (1 - t * 0.25));
    const nx = -Math.sin(a), ny = Math.cos(a), lit = (-nx * 0.7 - ny * 0.7); // lit side normal points to the top left
    for (let o = -w; o <= w + 0.01; o += 0.5) {
      const edge = Math.abs(o) / w, side = o * lit > 0 ? 1 : -1; // +1 = the lit edge
      let c = t > 0.85 ? col[3] : edge > 0.72 ? (side > 0 ? col[2] : col[0]) : edge < 0.15 && t > 0.1 ? col[2] : col[1];
      g.fillStyle = c; g.fillRect(Math.round(x + nx * o), Math.round(y + ny * o), 1, 1);
    }
    x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5;
  }
}
const FLESH = [K.hive3, K.hive5, K.hive9, K.hive10];
function coreSprite(frame) {
  const R = 33, size = R * 2 + 1, c = canvas(size, size), g = c.getContext('2d'), n = hashNoise(77);
  const phase = frame / 8 * Math.PI * 2, pulse = 0.5 + 0.5 * Math.sin(phase);
  // eight tendrils that sway, drawn first so the body covers their roots
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2 + 0.2, sway = Math.sin(phase + k * 1.3) * 0.12, dir = k % 2 ? 1 : -1;
    horn(g, R + Math.cos(a) * 15, R + Math.sin(a) * 15, a + sway, 15, 1.5, dir * 0.9, FLESH);
  }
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
    // hooked carapace plates around a contracting slit pupil
    const rib = Math.cos(ang * 7 + 0.4 + (20 - d) * 0.19);
    if (d > 10 && rib < -0.72) col = K.hive1;
    if (d > edge - 1.2 || (d > 11 && rib > 0.95)) col = dy < 0 ? K.hive9 : K.hive7;
    const lid = Math.abs(dy) + dx * dx / 14;
    if (lid < 10) col = K.hive7;
    if (lid < 8) col = K.hive0;
    if (lid < 6 + pulse) {
      col = d < 4 ? K.acid2 : d < 6 ? K.acid1 : K.acid0;
      if (Math.abs(dx) + Math.abs(dy) * 0.28 < 1.3 + pulse) col = K.ink;
      if (dx === -2 && dy === -2) col = K.white;
    }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return c;
}
// The Brood Heart (act boss): a bigger core in armour. Two pairs of scythe plates, a crest and a tail spike, and an eye in a
// plated socket. Enraged: veins and plate edges turn alert red and the eye burns white (PER-315).
function buildBoss(frame, enraged) {
  const R = 41, size = R * 2 + 1, c = canvas(size, size), g = c.getContext('2d'), n = hashNoise(91);
  const phase = frame / 8 * Math.PI * 2, pulse = 0.5 + 0.5 * Math.sin(phase * (enraged ? 2 : 1));
  const PLATE = enraged ? [K.hive3, K.hive6, K.alert, K.hive10] : [K.hive3, K.hive5, K.hive9, K.hive10];
  const deg = (d) => d * Math.PI / 180;
  // armour plates: [angle, start radius, length, width, curl]; every plate has a mirror on the other side
  for (const [d, r0, len, w, curl] of [[-55, 12, 32, 8, 1.3], [-18, 15, 30, 7, 1.1], [22, 15, 26, 6, 0.9], [-90, 14, 24, 5, 0]]) {
    for (const m of d === -90 ? [1] : [1, -1]) {
      const a = m === 1 ? deg(d) : Math.PI - deg(d); // right-hand plate, then its mirror on the left
      horn(g, R + Math.cos(a) * r0, R + Math.sin(a) * r0, a, len, w, -curl * m, PLATE);
    }
  }
  horn(g, R, R + 15, Math.PI / 2, 21, 4, 0, PLATE); // tail spike
  // the body: a plated disc with an eye
  const BR = 21;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const edge = BR + 1.8 * n(Math.cos(ang) * 2 + 3, Math.sin(ang) * 2 + 3, 3);
    if (d > edge) continue;
    const nx = dx / 24, ny = dy / 24, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const light = Math.max(0, -0.55 * nx - 0.6 * ny + 0.5 * nz) + 0.1;
    let col = ramp(HIVE, Math.min(1, light * 0.9), x, y);
    // plate seams: concentric rings and radial cuts
    const seam = (Math.abs(((d + 3) % 7) - 3.5) < 0.5 && d > 9) || Math.abs(Math.sin(ang * 5)) < 0.05 && d > 10;
    if (seam) col = K.hive1;
    const vein = Math.abs(n(x * 0.2, y * 0.2, 3) - 0.5);
    if (vein < 0.03 + pulse * 0.02 && d < 19) col = enraged ? K.alert : (pulse > 0.5 ? K.hive9 : K.hive7);
    if (d > edge - 1.3) col = dy < 0 ? (enraged ? K.alert : K.hive9) : K.hive7;
    const lid = Math.abs(dy) * 1.2 + dx * dx / 16;
    if (lid < 12) col = K.hive7;
    if (lid < 9.5) col = K.hive0;
    if (lid < 7 + pulse) {
      col = enraged ? (d < 5 ? K.white : d < 7 ? K.acid2 : K.acid1) : (d < 4 ? K.acid2 : d < 6.5 ? K.acid1 : K.acid0);
      if (Math.abs(dx) + Math.abs(dy) * 0.25 < 1.3 + pulse) col = K.ink;
      if (dx === -2 && dy === -2) col = K.white;
    }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return c;
}
function spineSprite(flash) {
  const rows = [
    '      P', '      p', '     Rp', '     Rpr', ' p  brPRb  p',
    ' R  rRPpr  R', '  bpRbbbRpb', '  RpbgggbpR',
    '  brbgPgbRb', '   RrbgbrR', '  pbRrrrRbp', ' R  abRba  R',
    '     brb', '    r   r',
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
