// Sky behind the duel: nebula, planet and stars, drawn once per size and cached (reads only rng and palette).
import { K } from './palette.js';
// The space backdrop of a sector, drawn once into a canvas: gradient, dithered nebula, stars, a ringed
// gas giant behind the player and a red moon on the hive side. Moving layers (twinkle, dust) are drawn live.
import { hashNoise, bayer } from './sprites.js';
import { makeRng } from '../sim/rng.js';

const SKY = [K.void, K.sky1, K.sky2, K.sky3];
const NEB_HIVE = [K.sky3, K.neb1, K.neb2, K.neb3, K.neb4, K.neb5];
const NEB_HOME = [K.sky3, K.home1, K.home2, K.home3, K.home4];
const PLANET = [K.pl0, K.pl1, K.pl2, K.pl3, K.pl4, K.pl5, K.pl6];

function pick(list, t, x, y) {
  const i = Math.max(0, Math.min(list.length - 1, t * (list.length - 1) + bayer(x, y) - 0.5));
  return list[Math.round(i)];
}

export function buildBackground(w, h, seed = 7) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), D = img.data;
  const n1 = hashNoise(seed), n2 = hashNoise(seed + 11), n3 = hashNoise(seed + 23);
  const hexC = new Map(), hex = (s) => { let v = hexC.get(s); if (!v) { v = [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]; hexC.set(s, v); } return v; };
  const put = (x, y, col) => { const i = (y * w + x) * 4, [r, gg, b] = hex(col); D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = 255; };

  // planet geometry (bottom left, partly off screen)
  const pcx = 40, pcy = h + 150, pr = 230;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let col = pick(SKY, 0.15 + 0.6 * (y / h) * 0.6 + 0.25 * n3(x / 90, y / 90, 2), x, y);
    // nebula: magenta on the hive side, teal on the home side, a dark lane in between
    const fx = x / w;
    const neb = n1(x / 200 + 3, y / 150 + 1, 4); // big soft clouds, not camo blotches (PER-315)
    const lane = n2(x / 60, y / 40, 3);
    const hiveAmt = Math.max(0, (neb - 0.42) * 2.4) * Math.min(1, Math.max(0, (fx - 0.35) * 2.2)) * (lane > 0.38 ? 1 : 0.4);
    const homeAmt = Math.max(0, (n2(x / 140 + 8, y / 100, 5) - 0.47) * 2.6) * Math.min(1, Math.max(0, (0.62 - fx) * 2.2));
    if (hiveAmt > 0.08) col = pick(NEB_HIVE, Math.min(0.6, hiveAmt), x, y);
    else if (homeAmt > 0.08) col = pick(NEB_HOME, Math.min(0.6, homeAmt), x, y);
    // planet with bands and a lit rim
    const dx = x - pcx, dy = y - pcy, d = Math.hypot(dx, dy);
    if (d < pr) {
      const nx = dx / pr, ny = dy / pr, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const light = Math.max(0, nx * 0.62 - ny * 0.55 + nz * 0.15);
      const band = n3(0, (y + Math.sin(x / 50) * 6) / 9, 3) * 0.35 + Math.sin(y / 7 + n1(x / 30, y / 30) * 4) * 0.08;
      col = pick(PLANET, Math.min(1, light * 0.95 + band * light), x, y);
      if (d > pr - 2.5 && light > 0.15) col = K.pl6;
    } else if (d < pr + 5) {
      const t = (pr + 5 - d) / 5 * Math.max(0, (dx / pr) * 0.6 - (dy / pr) * 0.5);
      if (t > 0.12 + bayer(x, y) * 0.3) col = t > 0.45 ? K.pl4 : K.pl2;
    }
    put(x, y, col);
  }
  // ring of the planet (ellipse in front of the planet's top)
  for (let a = 0; a < Math.PI * 2; a += 0.0009) {
    for (let k = 0; k < 3; k++) {
      const rx = pr * 1.55 + k * 4, ry = pr * 0.32 + k * 1.1;
      const x = Math.round(pcx + Math.cos(a) * rx), y = Math.round(pcy - 120 + Math.sin(a) * ry);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const behind = Math.sin(a) < 0 && Math.hypot(x - pcx, y - pcy) < pr;
      if (behind) continue;
      const lit = Math.cos(a) > -0.2;
      if ((k === 1 && (x + y) % 3 === 0)) continue;
      put(x, y, k === 2 ? (lit ? K.pl5 : K.pl2) : lit ? K.pl6 : K.pl3);
    }
  }
  // red moon on the hive side
  const mx = 604, my = 44, mr = 13;
  for (let y = my - mr; y <= my + mr; y++) for (let x = mx - mr; x <= mx + mr; x++) {
    const dx = x - mx, dy = y - my, d = Math.hypot(dx, dy); if (d > mr) continue;
    const nx = dx / mr, ny = dy / mr, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const l = Math.max(0, -nx * 0.7 - ny * 0.3 + nz * 0.4) + n1(x / 4, y / 4, 2) * 0.25;
    put(x, y, pick([K.hive0, K.hive2, K.hive4, K.hive6, K.hive8], Math.min(1, l), x, y));
  }
  g.putImageData(img, 0, 0);

  // stars (the planet test reads the pixel array we already have: 520 getImageData calls stalled the first frame)
  const r = makeRng(seed * 31);
  for (let i = 0; i < 520; i++) {
    const x = r.int(0, w - 1), y = r.int(0, h - 1);
    const o4 = (y * w + x) * 4, p = [D[o4], D[o4 + 1], D[o4 + 2]];
    if (p[0] + p[1] + p[2] > 190) continue; // not on the planet
    const b = r.next();
    g.fillStyle = b > 0.97 ? K.white : b > 0.85 ? K.star : b > 0.55 ? K.steel4 : K.steel2;
    g.fillRect(x, y, 1, 1);
    if (b > 0.985) { g.fillStyle = K.steel4; g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1); }
  }
  // Dim the static sky once, leaving live stars at full brightness.
  g.globalAlpha = 0.32;
  g.fillStyle = K.void;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  return c;
}

// live layers: twinkling stars and slow dust in front of the backdrop
export function makeLiveSky(w, h, seed = 9) {
  const r = makeRng(seed);
  const twinkle = Array.from({ length: 40 }, () => ({ x: r.int(0, w), y: r.int(0, h - 60), p: r.range(0, 6.28), s: r.range(0.6, 2) }));
  const dust = Array.from({ length: 70 }, () => ({ x: r.range(0, w), y: r.range(0, h), v: r.range(2, 7), c: r.next() > 0.7 ? K.steel3 : K.steel2 }));
  return (g, t) => {
    for (const s of twinkle) {
      const k = Math.sin(t * s.s + s.p);
      if (k > 0.6) { g.fillStyle = k > 0.9 ? K.white : K.steel5; g.fillRect(s.x, s.y, 1, 1); if (k > 0.93) { g.fillStyle = K.steel3; g.fillRect(s.x - 1, s.y, 3, 1); g.fillRect(s.x, s.y - 1, 1, 3); g.fillStyle = K.white; g.fillRect(s.x, s.y, 1, 1); } }
    }
    for (const d of dust) {
      const x = Math.floor(((d.x - t * d.v) % w + w) % w);
      g.fillStyle = d.c; g.fillRect(x, Math.floor(d.y), 1, 1);
    }
  };
}
