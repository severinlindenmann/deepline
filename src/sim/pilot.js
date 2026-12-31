// Pilot rank across runs (PER-298). Pure: plain data in, plain data out; main.js keeps it in storage ('deepline.pilot').
// Rank unlocks OPTIONS (side-grade cards, motherships with other rules, a harder hive), never raw power: a rank 1 pilot and a rank 4 pilot start a run
// with exactly the same ship.
export const RANKS = [
  { rank: 1, name: 'Cadet',     xp: 0,   unlock: 'Everything you need to win.' },
  { rank: 2, name: 'Wingman',   xp: 40,  unlock: 'Two side-grade cards: Glass cannons and Iron wall. The Foundry mothership.' },
  { rank: 3, name: 'Lancer',    xp: 120, unlock: 'A side-grade card: Quick draw. The Corsair mothership.' },
  { rank: 4, name: 'Commander', xp: 250, unlock: 'Veteran hive: a harder run that gives double pilot xp.' },
  { rank: 5, name: 'Ace',       xp: 400, unlock: 'The Scrapper mothership: wrecks, scrap and crafting.' },
  { rank: 6,  name: 'Captain',   xp: 600, unlock: 'The Guild mothership: credits, a market in every sector, Haulers and hired escorts. All eight motherships are open.' },
];
export const XP = { sector: 15, boss: 40, win: 50, lost: 5, veteran: 2 };

export const newPilot = () => ({ v: 1, xp: 0, runs: 0, wins: 0, heatMax: 0 });
export function rankOf(xp) { let r = RANKS[0]; for (const x of RANKS) if (xp >= x.xp) r = x; return r; }
export const nextRank = (xp) => RANKS.find(r => r.xp > xp) || null;
export function migratePilot(p) { if (!(p && typeof p === 'object' && p.v === 1 && Number.isFinite(p.xp))) return newPilot(); p.heatMax = Math.max(0, p.heatMax | 0); return p; }
// Heat you may pick on the title: 0 and 1 for a Commander (rank 4) as before, then one more after every win at your highest heat.
export const heatAvailable = (p, heats) => Math.min(heats - 1, Math.max(p.heatMax | 0, p.wins > 0 || rankOf(p.xp).rank >= 4 ? 1 : 0));
// A won run at your highest heat opens the next one. Returns true when it did.
export function heatWon(p, run, heats) { if (run.heat >= (p.heatMax | 0) && run.heat < heats - 1) { p.heatMax = run.heat + 1; return true; } return false; }
// The multiplier of pilot xp: +100 % per heat level, +50 % more with a chosen handicap.
export const xpFactor = (run) => (1 + (run.heat || (run.hard ? 1 : 0))) * (run.mutator ? 1.5 : 1);

// xp for a finished sector (call once per won duel); the boss and the run win pay more. Veteran hive doubles it.
export function sectorXp(run, node) {
  // a full run has twice the fights of the old act: a sector pays half (an elite one and a half times that), so a won run pays about the same
  const scale = node.boss ? 1 : run.mode === 'full' ? (node.type === 'elite' ? 0.75 : 0.5) : 1;
  const base = (node.boss ? XP.boss : XP.sector * scale) + (node.boss ? XP.win : 0);
  return Math.round(base * xpFactor(run));
}
export const lostXp = (run) => Math.round(XP.lost * xpFactor(run));
// Add xp; says whether the rank went up and what it unlocked.
export function addXp(p, n) {
  const before = rankOf(p.xp);
  p.xp += n;
  const after = rankOf(p.xp);
  return { gained: n, rankUp: after.rank > before.rank ? after : null };
}
