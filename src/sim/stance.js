// Fleet stances (PER-346): Aggressive, Protective, Defensive. One rule set for the hive duel (duel.js) and the live 1v1 (versus.js).
// Defensive IS the Ring formation (the fleet hovers at the mothership); Aggressive and Protective use Wall or Spear.
// A move click starts a short "break off": for S.disengage seconds the ships pick no fight and fly where the stance says.
import { STANCES, FORMATIONS } from './data.js';

import { hypot } from './dmath.js';
const dist = (a, b) => hypot(a.x - b.x, a.y - b.y);

export const stanceOf = (P) => P.formation === 'ring' ? 'defensive' : P.stance === 'protective' ? 'protective' : 'aggressive';

// The formation key command: Ring means Defensive, Wall or Spear mean the stance you had before (Aggressive or Protective).
export function setFormation(P, key) {
  if (!FORMATIONS[key] || P.formation === key) return false;
  if (key !== 'ring') P.openForm = key;
  P.formation = key;
  return true;
}
// The stance command. Defensive switches to Ring; the others bring back the last open formation (Wall at the start).
export function setStance(P, key) {
  if (!STANCES[key] || stanceOf(P) === key) return false;
  if (key === 'defensive') { if (P.formation !== 'ring') P.openForm = P.formation; P.formation = 'ring'; }
  else { P.stance = key; if (P.formation === 'ring') P.formation = P.openForm || 'wall'; }
  return true;
}

// A move click: every fighter of that side that is in a fight lets go of it and picks no new one for S.disengage seconds.
export function breakOff(s, P, side) {
  const S = STANCES[stanceOf(P)];
  for (const u of s.units) if (u.side === side && u.target && u.kind !== 'miner' && u.kind !== 'mother') u.brk = s.t + S.disengage;
}

// Which enemy a fighter goes for. `pick(maxd, from)` is the game's own target search; `tgt` the clicked enemy, o the order.
// Returns { t, breaking, anchor }: t is null while breaking off (or when nothing is in the stance's reach).
export function stanceTarget(s, P, o, tgt, mother, u, d, pick, engage) {
  const key = stanceOf(P), S = STANCES[key];
  const breaking = (u.brk || 0) > s.t;
  if (breaking) return { t: null, breaking, key };
  if (key === 'defensive') return { t: mother ? pick(S.leash, mother) : null, breaking, key };
  if (key === 'protective') { // only what is near the click (or the clicked enemy) or the flagship
    const a = tgt || o;
    return { t: pick(S.leash, a) || (mother ? pick(S.guard, mother) : null), breaking, key };
  }
  const focus = tgt && dist(u, tgt) < 200 ? tgt : null;
  return { t: focus || pick(d.range + engage, u), breaking, key };
}
