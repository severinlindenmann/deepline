// The PER-331 look (docs/art.md, "UI look"): pixel planets for the star chart, its route lines, card art and the
// hangar ship picture. Drawing only; reads run data, never changes it. Colours come from the one palette.
import { K } from '../render/palette.js';
import { spriteDataUrl } from '../render/sprites.js';

const RAMPS = {
  rich: [K.ash0, K.ore0, K.ore1, K.ore3], quiet: [K.pl1, K.pl3, K.pl4, K.pl6], nest: [K.hive2, K.hive5, K.hive7, K.hive9],
  boss: [K.hive1, K.hive4, K.hive7, K.hive10], won: [K.rep0, K.rep1, K.cyan1, K.cyan3],
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const cache = new Map();

// a lit, dithered planet; rich ones get a gold ring, nests and the boss a ring of hive spikes
export function planetUrl(kind, r = 9) {
  const key = kind + r;
  if (cache.has(key)) return cache.get(key);
  const ramp = RAMPS[kind] || RAMPS.quiet, ring = kind === 'rich', spike = kind === 'nest' || kind === 'boss';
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
  const url = c.toDataURL(); cache.set(key, url); return url;
}

// dashed routes between the planets of one column and the next; gold from your fleet to the sectors you can choose
export function drawRoutes(mapEl) {
  const old = mapEl.querySelector('#map-lines'); if (old) old.remove();
  const box = mapEl.getBoundingClientRect(); if (!box.width) return;
  const at = (el) => { const b = (el.querySelector('.pl') || el).getBoundingClientRect(); return [b.left + b.width / 2 - box.left, b.top + b.height / 2 - box.top]; };
  const cols = [...mapEl.querySelectorAll('.mcol')].map(c => [...c.querySelectorAll('.node')]);
  const you = mapEl.querySelector('#map-you img'), now = mapEl.querySelector('.mcol.now');
  let lines = '';
  const line = (a, b, hot) => { lines += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${hot ? K.gold2 : K.violet1}" stroke-width="${hot ? 3 : 2}" stroke-dasharray="${hot ? '3 7' : '2 9'}" stroke-linecap="round" opacity="${hot ? 1 : 0.7}"/>`; };
  for (let c = 0; c + 1 < cols.length; c++) for (const a of cols[c]) for (const b of cols[c + 1]) line(at(a), at(b), false);
  if (you && now) { const yb = you.getBoundingClientRect(), p = [yb.right - box.left - 4, yb.top + yb.height / 2 - box.top]; for (const n of now.querySelectorAll('.node:not([disabled])')) line(p, at(n), true); }
  mapEl.insertAdjacentHTML('afterbegin', `<svg id="map-lines" width="${box.width}" height="${box.height}" aria-hidden="true">${lines}</svg>`);
}

// what a sector holds, for the hover card
export function nodeDetail(t, boss, extra) {
  if (boss) return `The hive heart: a core and 4 to 5 spines. It enrages at half health.${extra}`;
  const f = t.field || {}, cards = t.cards || 3;
  return `${t.text}<br><span class="dl">Rocks</span> ${f.rocks ?? '?'} &nbsp; <span class="dl">Crystal</span> ${f.crystals ?? '?'}<br><span class="dl">After a win</span> ${cards} cards to choose and an outpost.${extra}`;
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
