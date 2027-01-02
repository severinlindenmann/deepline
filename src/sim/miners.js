// Lean rule inside a duel (PER-418): the game keeps the miners at work and builds a lost one again; the player has no miner button.
// Pure like auto.js. Off unless the duel has mods.lean. A lost miner comes back free (round 2 of the playtests: paying for it soft-locked a dive
// whose miners a swarm had killed, with no ore left to rebuild anything).
import { LEAN, UNITS } from './data.js';

export function minerThink(s) {
  if (!s.mods.lean) return;
  const P = s.player;
  if (s.t < (P.minerNext || 0)) return;
  P.minerNext = s.t + 1;
  const have = s.units.filter(u => u.side === 0 && u.kind === 'miner').length + P.queue.filter(q => q.kind === 'miner').length;
  if (have < LEAN.miners + (s.mods.miners || 0)) { const bt = UNITS.miner.build * LEAN.minerBack; P.queue.push({ kind: 'miner', left: bt, total: bt, free: true }); }
}
