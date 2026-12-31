// Merge branches and evolutions (PER-322): which merge a merge order does, recipes, and the branch traits in a duel (split, arc, ward, aura, spawn).
// Pure like duel.js. The duel hands in its own helpers (api = { add, ev, hurt, dist }) so this file needs no import of duel.js.
import { UNITS, BRANCHES, BRANCH_KEYS, EVOLUTIONS, ARC } from './data.js';
import { sin, cos } from './dmath.js';

export const branchOf = (s) => (BRANCHES[s.player.branch] ? s.player.branch : 'swarmer');
// A fighter merge counts only for the chosen branch; every other merge is as before.
export const branchFits = (m, branch) => !m.branch || m.branch === branch;

// What a Mk III becomes in this run: { lancer3: 'arclancer', ... } from the run's cards and mothership parts. The first recipe that fits wins.
export function evoMap(cards = [], ship = {}) {
  const out = {};
  for (const E of EVOLUTIONS) {
    if (out[E.from]) continue;
    if (E.needs.some(n => (n.card && cards.includes(n.card)) || (n.part && (ship[n.part] || 0) >= n.level))) out[E.from] = E.id;
  }
  return out;
}
export const evoOf = (id) => EVOLUTIONS.find(E => E.id === id) || null;
// The Mk level of a kind: 1, 2, 3 (an evolution is a Mk III), 0 for the rest.
export function mkOf(kind) {
  if (!kind) return 0;
  if (kind === 'fighter') return 1;
  if (kind === 'heavy' || BRANCH_KEYS.includes(kind)) return 2;
  if (kind === 'elite' || kind.endsWith('3') || evoOf(kind)) return 3;
  return 0;
}
// The branch of a ship kind ('' for none).
export function branchOfKind(kind) {
  for (const k of BRANCH_KEYS) if (kind === k || kind === BRANCHES[k].mk3 || EVOLUTIONS.some(E => E.id === kind && E.from === BRANCHES[k].mk3)) return k;
  return '';
}

// The run's fleet after its Mk III evolved (call in the hangar after a card, a part or a merge). Returns the ids that evolved now.
export function evolveFleet(run) {
  if (run.noEvo) return []; // balance controls only (personas.js)
  const map = evoMap(run.cards, run.ship), now = [];
  for (const [from, to] of Object.entries(map)) {
    const n = run.fleet[from] || 0;
    if (!n) continue;
    run.fleet[to] = (run.fleet[to] || 0) + n; run.fleet[from] = 0; now.push(to);
  }
  found(run, now);
  return now;
}
// Evolutions this run has seen go into run.found; the shell copies them into the pilot's codex.
export function found(run, ids) { run.found = run.found || []; for (const id of ids) if (evoOf(id) && !run.found.includes(id)) run.found.push(id); }
// Codex across runs (kept with the pilot): adds the run's finds, returns the new ones.
// The pilot's codex is PER-325's object of seen ids ('ship:raillancer'); an evolution made in the hangar is marked here (one seen in a duel is marked by the duel).
export function addCodex(pilot, ids = []) {
  if (!pilot.codex || typeof pilot.codex !== 'object' || Array.isArray(pilot.codex)) pilot.codex = {};
  const fresh = ids.filter(id => evoOf(id) && !pilot.codex['ship:' + id]);
  for (const id of fresh) pilot.codex['ship:' + id] = 1;
  return fresh;
}
// The evolutions a codex has seen, as ids.
export const foundIn = (codex) => EVOLUTIONS.filter(E => codex && codex['ship:' + E.id]).map(E => E.id);
// The codex as rows for the hangar: found ones with name and recipe, missing ones only with a hint.
export function codexRows(codex = []) {
  return EVOLUTIONS.map(E => {
    const got = codex.includes(E.id), from = BRANCHES[branchOfKind(E.from)].name + ' III';
    const need = E.needs.map(n => n.card ? 'card' : 'part').filter((v, i, a) => a.indexOf(v) === i).join(' or ');
    return { id: E.id, got, name: got ? E.name : '?', from, recipe: got ? recipeText(E) : `${from} + a ${need}` , text: got ? E.text : '' };
  });
}
export function recipeText(E, names = {}) {
  const from = BRANCHES[branchOfKind(E.from)].name + ' III';
  return from + ' + ' + E.needs.map(n => n.card ? (names[n.card] || CARD_NAMES[n.card] || n.card) : `${PART_NAMES[n.part] || n.part} level ${n.level + 1}`).join(' or ');
}
const CARD_NAMES = { chain: 'Chain lasers', hull: 'Reinforced hull', twin: 'Twin hangar', plate: 'Heavy plating' };
const PART_NAMES = { laser: 'Mining laser turret', hull: 'Hull plating', field: 'Repair field' };

// ---------- in a duel ----------
// Merge order: with `branch` the player picked that Mk II now (it also becomes the chosen branch); without it the highest possible merge.
export function pickMerge(opts, branch) {
  if (branch) return opts.find(m => m.branch === branch) || null;
  return opts[opts.length - 1] || null;
}

// Per step: aura ships mend, spawn ships build. Called by duel.js step().
export function branchStep(s, DT, api) {
  const auras = s.units.filter(u => u.side === 0 && UNITS[u.kind].aura);
  // aura (Citadel): a hurt ship close to one is mended by the strongest one only (several Citadels do not stack)
  if (auras.length) for (const o of s.units) {
    if (o.side !== 0 || o.kind === 'mother' || o.hp >= o.maxhp) continue;
    let h = 0; for (const a of auras) { const A = UNITS[a.kind].aura; if (a !== o && A.heal > h && api.dist(o, a) < A.range) h = A.heal; }
    if (h) o.hp = Math.min(o.maxhp, o.hp + h * DT);
  }
  for (const u of s.units) {
    if (u.side !== 0) continue;
    const d = UNITS[u.kind];
    if (d.spawn) {
      u.spawnT = (u.spawnT ?? d.spawn.every) - DT;
      if (u.spawnT <= 0) {
        u.spawnT = d.spawn.every;
        if (s.units.filter(o => o.from === u.id).length < d.spawn.cap) {
          const n = api.add(s, d.spawn.kind, 0, u.x - 6, u.y + 4); n.from = u.id; n.temp = true; n.flash = 0.4; // temp: not kept in the run's fleet
          api.ev(s, { type: 'merge', x: n.x, y: n.y, kind: n.kind, ax: u.x, ay: u.y, bx: u.x, by: u.y, spawn: true });
        }
      }
    }
  }
}
// Ward: x on the damage an own ship takes when a ward ship (Warden) is close.
export function wardTaken(s, u, dist) {
  for (const o of s.units) { const w = o.side === 0 && UNITS[o.kind].ward; if (w && dist(o, u) < w.range) return w.taken; }
  return 1;
}
// Split: a dead own ship with `split` bursts into small ships. Called by duel.js cleanup() for every dead unit.
export function branchSplit(s, u, api) {
  const sp = u.side === 0 && UNITS[u.kind].split;
  if (!sp) return;
  for (let i = 0; i < sp.n; i++) {
    const a = u.slot + i * (6.2832 / sp.n), n = api.add(s, sp.kind, 0, u.x + cos(a) * 6, u.y + sin(a) * 6);
    n.vx = cos(a) * 40; n.vy = sin(a) * 40; n.flash = 0.3; n.temp = true; // fights for the rest of this duel only: never merged, not kept in the run
  }
  s.player.stats.splits = (s.player.stats.splits || 0) + sp.n;
  api.ev(s, { type: 'split', x: u.x, y: u.y, side: 0, n: sp.n });
}
// Arc: the shot of an `arc` ship (Arc Lancer) jumps on from the first hit, each jump weaker, never to the same enemy twice.
export function arcJumps(s, first, sh, api) {
  const hit = [first]; let from = first, dmg = sh.dmg;
  for (let i = 0; i < sh.arc; i++) {
    dmg *= ARC.fall;
    let n = null, bd = ARC.reach; // the nearest enemy of the shooter close to the last hit (not nearestEnemy: that looks for the hit one's enemies)
    for (const o of s.units) { if (o.side === sh.side || o.dead || hit.includes(o)) continue; const d = api.dist(from, o); if (d < bd) { bd = d; n = o; } }
    if (!n) break;
    api.hurt(s, n, Math.round(dmg), sh.side, sh.kind); api.ev(s, { type: 'chain', x: from.x, y: from.y, tx: n.x, ty: n.y, arc: true });
    hit.push(n); from = n;
  }
}
