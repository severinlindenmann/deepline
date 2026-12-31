// Daily run, run history and Hall of fleets (PER-326). Pure: the shell passes the date as text ('2026-12-31'), no clock here.
import { MOTHERSHIP_KEYS, MOTHERSHIPS, COMBAT_KINDS, HALL } from './data.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (d) => typeof d === 'string' && DAY.test(d);
// One seed per day, the same in every browser: a string hash of the date (FNV-1a), kept below 1e6 like normal seeds.
export function dailySeed(day) {
  let h = 2166136261;
  for (const c of 'deepline-daily-' + day) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h % HALL.seedMod;
}
// The day's mothership: one of the ships open from the start (no rank lock), so every pilot flies the same one.
export function dailyMother(day) {
  const open = MOTHERSHIP_KEYS.filter(k => !(MOTHERSHIPS[k].rank > 1));
  return open[dailySeed(day) % open.length];
}
// Fair daily rules: same seed, same mothership, full map, no Heat, no handicap, no lab and pilot rank 1 (no unlocks).
export const dailyRules = (day) => ({ seed: dailySeed(day), mother: dailyMother(day), mode: 'full', heat: 0, mutator: '', rank: 1, lab: null });
// First try counts: the try is taken when the daily run starts; a later start the same day is practice.
export const dailyCounts = (taken, day) => !(taken && taken.day === day);

const fleetOf = (f) => Object.fromEntries(COMBAT_KINDS.filter(k => (f || {})[k] > 0).map(k => [k, f[k] | 0]));
export const fleetSize = (f) => Object.values(f || {}).reduce((a, n) => a + (n | 0), 0);
// One finished run as a history entry: result, fleet, cards and the route (every sector with its result and time).
export function hallEntry(run, at) {
  const st = run.stats || {}, total = run.map ? run.map.length : 0;
  return {
    at: String(at || ''), seed: run.seed, mode: run.mode || 'full', mother: run.mother || 'prospector', heat: run.heat || 0,
    ...(run.daily ? { daily: run.daily.day, counts: !!run.daily.counts } : {}),
    won: run.phase === 'won', jump: run.jump | 0, total, sectors: st.duels | 0, time: Math.round(st.time || 0),
    kills: st.kills | 0, lost: st.lost | 0, fleet: fleetOf(run.fleet), cards: (run.cards || []).slice(), relics: (run.relics || []).slice(),
    route: (run.history || []).map(h => ({ name: h.name, won: !!h.won, t: Math.round(h.t || 0) })),
  };
}
// Better run first: won, then more sectors, then a bigger fleet, then the shorter time.
export function better(a, b) {
  return (b.won - a.won) || (b.sectors - a.sectors) || (fleetSize(b.fleet) - fleetSize(a.fleet)) || (a.time - b.time);
}
// The best fleet of all saved runs (the one that goes out as your ghost); null when no run has a fighting ship.
export function bestEntry(list) {
  const ok = (list || []).filter(e => e && fleetSize(e.fleet) > 0);
  return ok.length ? ok.slice().sort(better)[0] : null;
}
export function addEntry(list, e) { return [...(list || []), e].slice(-HALL.keep); }
