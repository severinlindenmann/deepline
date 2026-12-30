// The one Deepline sprite sheet. Every sprite (ships, drones, rocks, hive, light dots, effect frames) is drawn once in
// code into a small canvas, then packed into this single atlas. The game only ever draws from the atlas (blit), so the
// whole look is one picture: `tools/dl.py sheet out.png` writes it out. Frames are cached by key.
let W = 1024, H = 512;
const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
export const sheet = { canvas: cv, g: cv.getContext('2d', { willReadFrequently: true }), frames: new Map(), x: 1, y: 1, rowH: 0, groups: new Map() };

function grow() {
  const nh = H * 2, c = document.createElement('canvas'); c.width = W; c.height = nh;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(sheet.canvas, 0, 0);
  sheet.canvas = c; sheet.g = g; H = nh;
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// a frame is a rectangle of the sheet; width/height let it stand in for an image when sizing things
export function put(key, c, group = 'misc') {
  const w = c.width, h = c.height;
  if (sheet.x + w + 1 > W) { sheet.x = 1; sheet.y += sheet.rowH + 1; sheet.rowH = 0; }
  while (sheet.y + h + 1 > H) grow();
  sheet.g.drawImage(c, sheet.x, sheet.y);
  const f = { key, x: sheet.x, y: sheet.y, w, h, width: w, height: h, group };
  sheet.x += w + 1; sheet.rowH = Math.max(sheet.rowH, h);
  sheet.frames.set(key, f);
  sheet.groups.set(group, (sheet.groups.get(group) || 0) + 1);
  return f;
}

export function get(key, build, group) {
  return sheet.frames.get(key) || put(key, build(), group);
}

// draw a frame with its top-left at (x, y); flip mirrors it left to right inside the same box
export function blit(g, f, x, y, flip = false) {
  if (flip) { g.save(); g.translate(x + f.w, y); g.scale(-1, 1); g.drawImage(sheet.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.restore(); }
  else g.drawImage(sheet.canvas, f.x, f.y, f.w, f.h, x, y, f.w, f.h);
}
// one pixel column of a frame (used for beams)
export function blitPixel(g, f, sx, x, y) { g.drawImage(sheet.canvas, f.x + sx, f.y, 1, 1, x, y, 1, 1); }

export function pixels(f) { return sheet.g.getImageData(f.x, f.y, f.w, f.h).data; }
export function frameCanvas(f, scale = 1) {
  const c = canvas(f.w * scale, f.h * scale), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(sheet.canvas, f.x, f.y, f.w, f.h, 0, 0, c.width, c.height); return c;
}
export function sheetStats() { return { w: W, h: H, used: sheet.y + sheet.rowH, frames: sheet.frames.size, groups: Object.fromEntries(sheet.groups) }; }
