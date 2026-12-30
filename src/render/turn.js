// Turning ships (PER-316): prebaked rotation frames. A ship sprite faces right; for a heading in the left half it is
// mirrored first, so the light always stays on top and the tilt never goes past 90 degrees. Steps of 15 degrees, so 13
// frames per sprite. Nearest-neighbour rotation of the finished pixels (outline included): no blur, no new colours.
import { canvas, get, pixels } from './sheet.js';

export const TURN_STEP = Math.PI / 12;      // 15 degrees
export const TURN_MID = 6;                  // index of "straight ahead"
export const TURN_FRAMES = 13;              // -90 .. +90 degrees

// heading (dx, dy) of any length -> { idx, flip } (idx 6 = no tilt)
export function turnOf(dx, dy) {
  const flip = dx < 0, a = Math.atan2(dy, Math.abs(dx));
  return { idx: Math.max(0, Math.min(TURN_FRAMES - 1, Math.round(a / TURN_STEP) + TURN_MID)), flip };
}

// the frame turned by (idx - 6) * 15 degrees around its centre; idx 6 returns the frame itself
export function turned(f, idx) {
  if (idx === TURN_MID) return f;
  return get(`turn:${f.key}:${idx}`, () => {
    const a = (idx - TURN_MID) * TURN_STEP, cs = Math.cos(a), sn = Math.sin(a);
    let D = Math.ceil(Math.hypot(f.w, f.h)) + 1; if (D % 2 === 0) D++;
    const src = pixels(f), c = canvas(D, D), g = c.getContext('2d'), out = g.createImageData(D, D);
    const sx0 = (f.w - 1) / 2, sy0 = (f.h - 1) / 2, d0 = (D - 1) / 2;
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
      const dx = x - d0, dy = y - d0;
      const sx = Math.round(sx0 + dx * cs + dy * sn), sy = Math.round(sy0 - dx * sn + dy * cs);
      if (sx < 0 || sy < 0 || sx >= f.w || sy >= f.h) continue;
      const si = (sy * f.w + sx) * 4, di = (y * D + x) * 4;
      if (src[si + 3] < 128) continue;
      out.data[di] = src[si]; out.data[di + 1] = src[si + 1]; out.data[di + 2] = src[si + 2]; out.data[di + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    return c;
  }, 'turned');
}
