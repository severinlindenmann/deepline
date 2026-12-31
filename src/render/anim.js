// Animation frames for the sprite sheet: thruster flames, explosions, merge flashes, mining beams, repair drone.
// Every frame is drawn once in code from the palette and packed into the sheet (see sheet.js). Pure pixel art:
// 4x4 Bayer dithering between ramp steps, no smooth gradients.
import { mkOf } from '../sim/branch.js';
import { K } from './palette.js';
import { canvas, get } from './sheet.js';
import { bayer, hashNoise } from './sprites.js';

const RAMPS = {
  fire: [K.white, K.fire4, K.fire3, K.fire1, K.fire0, K.ash1, K.ash0],
  hive: [K.white, K.hive10, K.hive9, K.hive7, K.hive5, K.hive3, K.hive1],
  cyan: [K.white, K.cyan3, K.cyan2, K.cyan1, K.cyan0, K.steel2, K.steel1],
  gold: [K.white, K.gold3, K.gold2, K.gold1, K.gold0, K.steel2, K.steel1],
  violet: [K.white, K.violet3, K.violet2, K.violet1, K.violet0, K.steel2, K.steel1],
};
const pick = (ramp, t, x, y) => ramp[Math.round(Math.max(0, Math.min(ramp.length - 1, t * (ramp.length - 1) + bayer(x, y) - 0.5)))];
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };

// ---------- thruster: a flame pointing left from the ship's rear edge (flip it for ships facing left) ----------
export const THRUST_FRAMES = 4;
const THRUST = { s: [3, 3], m: [5, 3], l: [7, 5], xl: [11, 9] }; // [length, height]
export const thrustClass = (kind) => ({ mother: 'xl', elite: 'l', heavy: 'm', harvester: 'm', anvil: 'm', convoy: 'm' }[kind] || (mkOf(kind) === 3 ? 'l' : mkOf(kind) === 2 ? 'm' : 's'));
export function thruster(cls, ramp, i, power = 1) {
  return get(`thrust:${cls}:${ramp}:${power}:${i}`, () => {
    const [L0, H0] = THRUST[cls], flick = [1, 0.78, 1.15, 0.9][i % 4];
    const L = Math.max(2, Math.round(L0 * flick * (power ? 1 : 0.45))), Hh = Math.max(1, Math.round(H0 * (power ? 1 : 0.6)) | 1);
    const c = canvas(L, Hh), g = c.getContext('2d'), mid = (Hh - 1) / 2, rp = RAMPS[ramp];
    for (let col = 0; col < L; col++) {
      const t = col / L, hh = (Hh / 2) * Math.pow(1 - t, 0.7) + (col === 0 ? 0.2 : 0);
      for (let r = 0; r < Hh; r++) {
        const d = Math.abs(r - mid); if (d > hh) continue;
        const heat = t * 0.85 + (d / Math.max(1, Hh / 2)) * 0.35; // hot in the middle near the ship
        px(g, L - 1 - col, r, pick(rp, Math.min(1, heat), col + i, r));
      }
    }
    return c;
  }, 'thrusters');
}

// ---------- explosion: a fireball that swells, burns out into a ring and fades to ash ----------
export const BLAST_FRAMES = 8;
export const BLAST = { s: { r: 5, life: 0.35 }, m: { r: 10, life: 0.5 }, l: { r: 24, life: 0.9 } };
export const blastClass = (size) => (size >= 18 ? 'l' : size >= 6 ? 'm' : 's');
export function blast(cls, ramp, i) {
  return get(`blast:${cls}:${ramp}:${i}`, () => {
    const R = BLAST[cls].r, size = R * 2 + 3, c = canvas(size, size), g = c.getContext('2d'), rp = RAMPS[ramp], n = hashNoise(31 + R);
    const p = i / (BLAST_FRAMES - 1), outer = R * (0.4 + 0.6 * Math.sqrt(p)), hole = Math.max(0, (p - 0.3) * 1.3) * outer;
    const cx = R + 1, cy = R + 1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy, ang = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
      const lump = 0.82 + 0.3 * n(Math.cos(ang) * 1.7 + 4 + i * 0.15, Math.sin(ang) * 1.7 + 4, 3);
      const e = outer * lump; if (d > e || d < hole) continue;
      const age = p * 0.75 + (d / e) * 0.35 + (hole ? (hole / e) * 0.1 : 0); // hotter in the middle and when young
      px(g, x, y, pick(rp, Math.min(1, age), x, y));
    }
    return c;
  }, 'blasts');
}

// ---------- merge flash: bright cross, a shrinking core and a ring that spreads ----------
export const MERGE_FRAMES = 6;
export const MERGE_SIZE = 33;
export function mergeFlash(ramp, i) {
  return get(`merge:${ramp}:${i}`, () => {
    const S = MERGE_SIZE, m = (S - 1) / 2, c = canvas(S, S), g = c.getContext('2d'), rp = RAMPS[ramp], p = i / (MERGE_FRAMES - 1);
    const arm = Math.round(3 + (1 - Math.abs(p - 0.25) * 1.3) * 12), core = Math.round((1 - p) * 5), ring = 3 + p * 12;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - m, dy = y - m, d = Math.hypot(dx, dy), t = Math.min(1, p * 0.8 + d / 20);
      let on = false;
      if (d <= core) on = true;
      else if ((Math.abs(dx) <= (p < 0.5 ? 1 : 0) && Math.abs(dy) <= arm) || (Math.abs(dy) <= (p < 0.5 ? 1 : 0) && Math.abs(dx) <= arm)) on = true; // the cross
      else if (Math.abs(Math.abs(dx) - Math.abs(dy)) <= 0 && Math.abs(dx) <= arm * 0.5 && p < 0.6) on = true; // short diagonals
      else if (Math.abs(d - ring) < 0.7 && bayer(x, y) < 1 - p * 0.8) on = true; // dithered ring
      if (on) px(g, x, y, pick(rp, t, x, y));
    }
    return c;
  }, 'flashes');
}

// ---------- mining beam: a strip of 8 pixels that scrolls along the beam, and a spark where it bites ----------
export const BEAM_FRAMES = 4;
export function beamStrip(ramp, i) {
  return get(`beam:${ramp}:${i}`, () => {
    const c = canvas(8, 1), g = c.getContext('2d'), rp = RAMPS[ramp];
    const shade = [0.05, 0.25, 0.55, 0.9, 0.55, 0.25, 0.05, 0.35]; // a bright pulse and a dim one
    for (let k = 0; k < 8; k++) px(g, k, 0, rp[Math.min(rp.length - 1, Math.round((1 - shade[(k + i * 2) % 8]) * 3))]);
    return c;
  }, 'beams');
}
export function beamSpark(ramp, i) {
  return get(`spark:${ramp}:${i}`, () => {
    const c = canvas(7, 7), g = c.getContext('2d'), rp = RAMPS[ramp];
    px(g, 3, 3, rp[0]);
    const arms = [[[3, 1], [1, 3], [5, 3], [3, 5]], [[2, 2], [4, 2], [2, 4], [4, 4], [3, 0]], [[3, 2], [4, 3], [2, 3], [3, 4], [0, 3], [6, 3]], [[1, 1], [5, 1], [1, 5], [5, 5], [3, 6]]][i % 4];
    arms.forEach(([x, y], k) => px(g, x, y, rp[1 + (k % 3)]));
    return c;
  }, 'beams');
}

// ---------- repair drone (field level 3): a small green cross that blinks ----------
export function repairDrone(i) {
  return get('rdrone:' + i, () => {
    const c = canvas(5, 5), g = c.getContext('2d');
    g.fillStyle = K.ink; g.fillRect(0, 0, 5, 5);
    g.fillStyle = K.rep2; g.fillRect(1, 2, 3, 1); g.fillRect(2, 1, 1, 3);
    px(g, 2, 2, i % 2 ? K.rep3 : K.white);
    return c;
  }, 'drones');
}
