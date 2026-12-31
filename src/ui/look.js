// The PER-331 look (docs/art.md, "UI look"): pixel planets for the star chart, its route lines, card art and the
// hangar ship picture. Drawing only; reads run data, never changes it. Colours come from the one palette.
import { K } from '../render/palette.js';
import { spriteDataUrl } from '../render/sprites.js';
import { NODE_TYPES } from '../sim/data.js';

const RAMPS = {
  rich: [K.ash0, K.ore0, K.ore1, K.ore3], quiet: [K.pl1, K.pl3, K.pl4, K.pl6], nest: [K.hive2, K.hive5, K.hive7, K.hive9],
  elite: [K.hive1, K.hive4, K.hive7, K.hive9], shop: [K.ash0, K.ore1, K.ore3, K.gold2], dock: [K.pl1, K.cyan1, K.cyan2, K.cyan3], event: [K.pl1, K.violet1, K.violet2, K.pl6], unknown: [K.pl0 || K.pl1, K.pl1, K.pl3, K.pl4],
  boss: [K.hive1, K.hive4, K.hive7, K.hive10], won: [K.rep0, K.rep1, K.cyan1, K.cyan3],
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const cache = new Map();

// a lit, dithered planet; rich ones get a gold ring, nests and the boss a ring of hive spikes
export function planetUrl(kind, r = 9) {
  const key = kind + r;
  if (cache.has(key)) return cache.get(key);
  const ramp = RAMPS[kind] || RAMPS.quiet, ring = kind === 'rich', spike = kind === 'nest' || kind === 'boss' || kind === 'elite';
  const pad = 6, d = r * 2 + 1, c = document.createElement('canvas'); c.width = c.height = d + pad * 2;
  const g = c.getContext('2d'), cx = r + pad, cy = r + pad;
  for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) {
    const dx = i - r, dy = j - r;
    if (dx * dx + dy * dy > r * r + r * 0.6) continue;
    const t = (-dx * 0.7 - dy * 0.7) / r + (BAYER[j % 4][i % 4] - 7) / 36;
    g.fillStyle = ramp[t > 0.5 ? 3 : t > 0.1 ? 2 : t > -0.4 ? 1 : 0]; g.fillRect(i + pad, j + pad, 1, 1);
  }
  if (ring) {
    g.fillStyle = K.gold2; const a = r + 5, b = (r + 5) * 0.32, rot = -0.3;
    for (let t = 0; t < 6.283; t += 0.02) {
      const ex = a * Math.cos(t), ey = b * Math.sin(t);
      const px = Math.round(cx + ex * Math.cos(rot) - ey * Math.sin(rot)), py = Math.round(cy + ex * Math.sin(rot) + ey * Math.cos(rot));
      const qx = px - cx, qy = py - cy;
      if (Math.sin(t) > 0 || qx * qx + qy * qy > r * r + 1) g.fillRect(px, py, 1, 1);
    }
  }
  if (spike) {
    g.fillStyle = kind === 'boss' ? K.hive9 : K.hive7;
    for (let a = 0; a < 14; a++) { const an = a * Math.PI / 7; g.fillRect(Math.round(cx + Math.cos(an) * (r + 2)), Math.round(cy + Math.sin(an) * (r + 2)), 1, 1); }
  }
  const glyph = GLYPHS[kind];
  if (glyph) { // a small pixel sign in the middle tells the node type apart
    const gw = glyph[0].length, ox = cx - (gw >> 1), oy = cy - (glyph.length >> 1);
    glyph.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { g.fillStyle = K.ink; g.fillRect(ox + x + 1, oy + y + 1, 1, 1); } }));
    glyph.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') { g.fillStyle = K.white; g.fillRect(ox + x, oy + y, 1, 1); } }));
  }
  const url = c.toDataURL(); cache.set(key, url); return url;
}
// signs for the node types (a drawn mark, never an emoji)
const GLYPHS = {
  unknown: ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  event:   ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  shop:    ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  dock:    ['..#..', '..#..', '..#..', '#####', '..#..', '..#..', '..#..'],
  elite:   ['#...#', '.#.#.', '..#..', '.###.', '..#..', '.#.#.', '#...#'],
};

// dashed routes along the links of the map (PER-320): gold from your fleet to the sectors you can choose, bright cyan along the route you flew
export function drawRoutes(mapEl) {
  const old = mapEl.querySelector('#map-lines'); if (old) old.remove();
  const box = mapEl.getBoundingClientRect(); if (!box.width) return;
  const sw = mapEl.scrollWidth || box.width, sh = mapEl.scrollHeight || box.height;
  const at = (el) => { const b = (el.querySelector('.pl') || el).getBoundingClientRect(); return [b.left + b.width / 2 - box.left + mapEl.scrollLeft, b.top + b.height / 2 - box.top + mapEl.scrollTop]; };
  const nodes = {}; for (const n of mapEl.querySelectorAll('.node[data-node]')) nodes[n.dataset.node] = n;
  const you = mapEl.querySelector('#map-you img'), now = mapEl.querySelector('.mcol.now');
  let lines = '';
  const line = (a, b, cls, hot) => { lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${cls}" stroke="${hot ? K.gold2 : cls === 'flown' ? K.cyan2 : K.violet1}" stroke-width="${hot || cls === 'flown' ? 3 : 2}" stroke-dasharray="${hot ? '3 7' : cls === 'flown' ? '2 5' : '2 9'}" stroke-linecap="round" opacity="${hot ? 1 : cls === 'flown' ? 1 : 0.6}"/>`; };
  for (const [id, a] of Object.entries(nodes)) for (const to of (a.dataset.to || '').split(' ').filter(Boolean)) if (nodes[to]) line(at(a), at(nodes[to]), a.classList.contains('visited') && nodes[to].classList.contains('visited') ? 'flown' : 'idle', false);
  if (you && now) { const yb = you.getBoundingClientRect(), p = [yb.right - box.left + mapEl.scrollLeft - 4, yb.top + yb.height / 2 - box.top + mapEl.scrollTop]; for (const n of now.querySelectorAll('.node:not([disabled])')) line(p, at(n), 'hot', true); }
  mapEl.insertAdjacentHTML('afterbegin', `<svg id="map-lines" width="${sw}" height="${sh}" aria-hidden="true">${lines}</svg>`);
}

// what a sector holds, for the hover card
export function nodeDetail(t, boss, extra, type = 'fight') {
  if (type === 'unknown') return `Unknown signal. It could be a fight, an event, a trade post, a repair dock or an elite guard.${extra}`;
  if (type === 'shop' || type === 'dock' || type === 'event') return `${NODE_TYPES[type].text}${extra}`;
  if (boss) return `The hive heart: a core, spines that grow back and mortars. Three phases: shield and guards below two thirds, last stand at a quarter.${extra}`;
  const f = t.field || {}, cards = t.cards || 3;
  const eliteNote = type === 'elite' ? `<b>Elite guard:</b> harder, bigger salvage. After a win: a rare card.<br>` : '';
  return `${eliteNote}${t.text}<br><span class="dl">Rocks</span> ${f.rocks ?? '?'} &nbsp; <span class="dl">Crystal</span> ${f.crystals ?? '?'}<br><span class="dl">After a win</span> ${cards} cards to choose and an outpost.${extra}`;
}

// card art: the game's own ships on a slice of sky
const ART = { fighter: ['fighter', 'fighter'], heavy: ['heavy'], elite: ['elite'], miner: ['miner', 'miner'], drone: ['drone', 'fighter'] };
const CARD_ART = { twin: 'fighter', hull: 'heavy', miner: 'miner', cache: 'miner', chain: 'heavy', charge: 'elite', plate: 'heavy', salvage: 'drone', glass: 'fighter', iron: 'heavy', quick: 'elite', vein: 'miner' };
export function cardArt(id) {
  const ships = ART[CARD_ART[id] || 'fighter'];
  return `<span class="art">${ships.map(k => `<img src="${spriteDataUrl(k, 4)}" alt="">`).join('')}</span>`;
}

// the mothership with its four parts drawn on it (colour squares match the part cards)
export function hangarShip() {
  return `<div class="hg-ship" aria-hidden="true"><i class="field"></i><i class="hullb"></i><i class="beam"></i><img src="${spriteDataUrl('mother', 6)}" alt=""><i class="chip"></i></div>`;
}

// the fleet you finish with, flying in formation beside the mothership
export function fleetPicture(f) {
  const ships = [...Array(Math.min(f.elite, 3)).fill('elite'), ...Array(Math.min(f.heavy, 4)).fill('heavy'), ...Array(Math.min(f.fighter, 6)).fill('fighter')];
  const sc = ships.length > 7 ? 2 : 3;
  const cap = [['elite', 'Mk III'], ['heavy', 'Mk II'], ['fighter', 'Mk I']].filter(([k]) => f[k] > 0).map(([k, n]) => `${f[k]} ${n}`).join(' · ');
  return `<div class="ef-row"><img src="${spriteDataUrl('mother', sc)}" alt="">` + ships.map((k, i) => `<img src="${spriteDataUrl(k, sc)}" alt="" style="transform: translateY(${(i % 2 ? 1 : -1) * (6 + (i % 3) * 5)}px)">`).join('') + `</div><div class="fleet-cap">${cap ? 'Your fleet: ' + cap : 'Only the mothership is left'}</div>`;
}
