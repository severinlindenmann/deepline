// Pilot rank across runs (PER-298). Pure: plain data in, plain data out; main.js keeps it in storage ('deepline.pilot').
// Rank unlocks OPTIONS (side-grade cards, a harder hive), never raw power: a rank 1 pilot and a rank 4 pilot start a run
// with exactly the same ship.
export const RANKS = [
  { rank: 1, name: 'Cadet',     xp: 0,   unlock: 'Everything you need to win.' },
  { rank: 2, name: 'Wingman',   xp: 40,  unlock: 'Two side-grade cards: Glass cannons and Iron wall.' },
  { rank: 3, name: 'Lancer',    xp: 120, unlock: 'A side-grade card: Quick draw.' },
  { rank: 4, name: 'Commander', xp: 250, unlock: 'Veteran hive: a harder run that gives double pilot xp.' },
];
export const XP = { sector: 15, boss: 40, win: 50, lost: 5, veteran: 2 };

export const newPilot = () => ({ v: 1, xp: 0, runs: 0, wins: 0 });
export function rankOf(xp) { let r = RANKS[0]; for (const x of RANKS) if (xp >= x.xp) r = x; return r; }
export const nextRank = (xp) => RANKS.find(r => r.xp > xp) || null;
export function migratePilot(p) { return p && typeof p === 'object' && p.v === 1 && Number.isFinite(p.xp) ? p : newPilot(); }

// xp for a finished sector (call once per won duel); the boss and the run win pay more. Veteran hive doubles it.
export function sectorXp(run, node) {
  const base = (node.boss ? XP.boss : XP.sector) + (node.boss ? XP.win : 0);
  return base * (run.hard ? XP.veteran : 1);
}
export const lostXp = (run) => XP.lost * (run.hard ? XP.veteran : 1);
// Add xp; says whether the rank went up and what it unlocked.
export function addXp(p, n) {
  const before = rankOf(p.xp);
  p.xp += n;
  const after = rankOf(p.xp);
  return { gained: n, rankUp: after.rank > before.rank ? after : null };
}
