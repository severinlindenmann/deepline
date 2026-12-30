// Numbers from many games: groups, win rates with confidence, baseline compare, target bands, unused content (PER-343).
import { CARDS } from '../../src/sim/data.js';

export function wilson(w, n, z = 1.96) {
  if (!n) return [0, 1]; const p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r1 = (x) => (x === null ? null : +x.toFixed(1)), r3 = (x) => (x === null ? null : +x.toFixed(3));

export function aggregate(recs) {
  const groups = {};
  for (const r of recs) (groups[`${r.persona}/${r.scenario}`] ||= []).push(r);
  const agg = {};
  for (const [key, rs] of Object.entries(groups)) {
    const n = rs.length, won = rs.filter(r => r.won), fights = [];
    for (let j = 0; j < 4; j++) {
      const f = rs.map(r => r.fights[j]).filter(Boolean), w = f.filter(x => x.won);
      fights.push({ reached: f.length, won: w.length, rate: f.length ? r3(w.length / f.length) : null, meanT: r1(mean(f.map(x => x.t))), meanTWon: r1(mean(w.map(x => x.t))), lost: r1(mean(f.map(x => x.lost))) });
    }
    const cards = {}; for (const r of rs) for (const c of r.cards || []) cards[c] = (cards[c] || 0) + 1;
    const parts = {}; for (const part of ['laser', 'hull', 'field', 'ai']) parts[part] = r3(mean(rs.map(r => (r.ship || {})[part] || 0)));
    agg[key] = {
      n, wins: won.length, winRate: r3(won.length / n), ci: wilson(won.length, n).map(r3),
      meanWinTime: r1(mean(won.map(r => r.time))), meanRunTime: r1(mean(rs.map(r => r.time))), jump: r1(mean(rs.map(r => r.jump))),
      fights, cards, parts, merged: r1(mean(rs.map(r => r.merged || 0))), elites: r3(mean(rs.map(r => ((r.fleetEnd || {}).elite || 0)))),
      built: r1(mean(rs.flatMap(r => r.fights.map(f => f.built || 0)))), bugs: rs.reduce((a, r) => a + (r.flags || []).length, 0), ms: r1(mean(rs.map(r => r.ms || 0))),
    };
  }
  return agg;
}

// what moved against the saved baseline; `bad` lists what must stop the change
export function compare(base, cur, th = {}) {
  const T = { winRatePP: 8, timePct: 12, fightRatePP: 12, ...th }, moved = [], bad = [];
  const note = (key, what, a, b, over) => { const row = { key, what, was: a, now: b, over }; moved.push(row); if (over) bad.push(row); };
  for (const [key, c] of Object.entries(cur.agg)) {
    const b = base.agg[key]; if (!b) { moved.push({ key, what: 'new in this run (not in baseline)', was: null, now: c.winRate, over: false }); continue; }
    const dw = (c.winRate - b.winRate) * 100;
    // a real move: past the threshold AND the two win-rate intervals do not overlap
    if (Math.abs(dw) >= 0.5) note(key, 'win rate', pct(b.winRate), pct(c.winRate), Math.abs(dw) >= T.winRatePP && (c.ci[0] > b.ci[1] || c.ci[1] < b.ci[0]));
    if (b.meanWinTime && c.meanWinTime && Math.abs(c.meanWinTime / b.meanWinTime - 1) * 100 >= 2) note(key, 'won-run time (s)', b.meanWinTime, c.meanWinTime, Math.abs(c.meanWinTime / b.meanWinTime - 1) * 100 >= T.timePct);
    c.fights.forEach((f, j) => { const g = b.fights[j]; if (g && f.rate !== null && g.rate !== null && Math.abs(f.rate - g.rate) * 100 >= 3 && f.reached >= 20) note(key, `fight ${j + 1} win rate`, pct(g.rate), pct(f.rate), Math.abs(f.rate - g.rate) * 100 >= T.fightRatePP); });
  }
  for (const [code, bug] of Object.entries(indexBugs(cur.bugs))) if (bug.count > ((indexBugs(base.bugs)[code] || {}).count || 0)) { const row = { key: 'bug', what: code, was: (indexBugs(base.bugs)[code] || {}).count || 0, now: bug.count, over: true }; moved.push(row); bad.push(row); }
  return { moved, bad };
}
const indexBugs = (bugs) => Object.fromEntries((bugs || []).map(b => [b.code, b]));
const pct = (x) => `${Math.round(x * 100)} %`;

// target bands from docs/balance/targets.json against this run
export function checkTargets(targets, cur) {
  return (targets.bands || []).map(t => {
    const a = cur.agg[t.key]; if (!a) return { ...t, value: null, status: 'n/a' };
    const v = t.fight === undefined ? a[t.metric] : (a.fights[t.fight] || {})[t.metric];
    const status = v === null || v === undefined ? 'n/a' : v < t.band[0] ? 'low' : v > t.band[1] ? 'high' : 'ok';
    return { ...t, value: v, status };
  });
}

// cards and parts nobody took, ship kinds never made
export function unusedContent(recs, key = 'smart') {
  const used = new Set(), parts = {}; let elite = false, merged = false;
  for (const r of recs) { for (const c of r.cards || []) used.add(c); for (const [p, l] of Object.entries(r.ship || {})) if (l > 0) parts[p] = true; if ((r.fleetEnd || {}).elite > 0) elite = true; if (r.merged > 0) merged = true; }
  const out = CARDS.filter(c => !used.has(c.id)).map(c => `card ${c.id} never held`);
  for (const p of ['laser', 'hull', 'field', 'ai']) if (!parts[p]) out.push(`ship part ${p} never bought`);
  if (!elite) out.push('no elite ship ever survived a duel'); if (!merged) out.push('no merge ever happened');
  return out;
}
