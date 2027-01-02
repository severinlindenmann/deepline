// Lean rule inside a duel (PER-418): the game keeps the miners at work and builds a lost one again; the player has no miner button.
// Pure like auto.js: it acts only through the build command the player has too. Off unless the duel has mods.lean.
import { LEAN } from './data.js';

export function minerThink(s, api) {
  if (!s.mods.lean) return;
  const P = s.player;
  if (s.t < (P.minerNext || 0)) return;
  P.minerNext = s.t + 1;
  const have = s.units.filter(u => u.side === 0 && u.kind === 'miner').length + P.queue.filter(q => q.kind === 'miner').length;
  if (have < LEAN.miners + (s.mods.miners || 0)) api.apply(s, { type: 'build', kind: 'miner' });
}
