// Every rule the simulation must always obey, in one file (PER-343). Each check returns '' when fine, else a short reason.
// Duel invariants run every 30 ticks inside a duel; run invariants run after every duel of a whole run.
import { WORLD } from '../../src/sim/data.js';

const fin = Number.isFinite;
export const DUEL_INVARIANTS = [
  { id: 'nan', text: 'No unit, ore or crystal is NaN or infinite',
    check: (s) => { for (const u of s.units) if (!fin(u.x) || !fin(u.y) || !fin(u.hp)) return `${u.kind}#${u.id} x=${u.x} y=${u.y} hp=${u.hp}`;
      return !fin(s.player.ore) || !fin(s.player.crystal) ? `ore=${s.player.ore} crystal=${s.player.crystal}` : ''; } },
  { id: 'negative', text: 'Ore and crystal never go below zero',
    check: (s) => (s.player.ore < -1e-6 || s.player.crystal < 0 ? `ore=${s.player.ore} crystal=${s.player.crystal}` : '') },
  { id: 'overheal', text: 'Hit points stay between 0 and max',
    check: (s) => { for (const u of s.units) if (u.hp > u.maxhp + 1e-6 || u.hp < -1e-6) return `${u.kind}#${u.id} hp=${u.hp} max=${u.maxhp}`; return ''; } },
  { id: 'bounds', text: 'Every unit stays inside the world',
    check: (s) => { for (const u of s.units) if (u.x < -40 || u.y < -40 || u.x > WORLD.w + 40 || u.y > WORLD.h + 40) return `${u.kind}#${u.id} at ${u.x.toFixed(0)},${u.y.toFixed(0)}`; return ''; } },
  { id: 'runaway', text: 'No more than 400 units and 40 queued builds',
    check: (s) => (s.units.length > 400 ? `${s.units.length} units` : s.player.queue.length > 40 ? `${s.player.queue.length} queued` : '') },
  { id: 'one-mother', text: 'While playing, exactly one mothership and at least one core exist',
    check: (s) => { if (s.phase !== 'play') return ''; const m = s.units.filter(u => u.kind === 'mother').length, c = s.units.filter(u => u.kind === 'core').length;
      return m !== 1 || c < 1 ? `${m} mothers, ${c} cores` : ''; } },
  { id: 'alloy-convoy', text: 'Alloy is never negative; a convoy is a hive ship and carries ore only until it arrives or dies (PER-340)',
    check: (s) => { if (s.player.alloy !== undefined && (!fin(s.player.alloy) || s.player.alloy < -1e-6)) return `alloy=${s.player.alloy}`;
      for (const u of s.units) if (u.kind === 'convoy' && (u.side !== 1 || !(u.cargo >= 0))) return `convoy#${u.id} side=${u.side} cargo=${u.cargo}`; return ''; } },
  { id: 'cache', text: 'The outpost cache stays between 0 and its cap, and a Hauler carries at most its load (PER-342)',
    check: (s) => { if (s.player.cache !== undefined && (!fin(s.player.cache) || s.player.cache < -1e-6 || s.player.cache > 90 + 1e-6)) return `cache=${s.player.cache}`;
      for (const u of s.units) if (u.kind === 'hauler' && (u.side !== 0 || u.cargo < 0 || u.cargo > 30)) return `hauler#${u.id} side=${u.side} cargo=${u.cargo}`; return ''; } },
  { id: 'dup-id', text: 'Unit ids are unique',
    check: (s) => { const seen = new Set(); for (const u of s.units) { if (seen.has(u.id)) return `id ${u.id} twice`; seen.add(u.id); } return ''; } },
];

export const RUN_INVARIANTS = [
  { id: 'run-nan', text: 'Run numbers are finite and never negative',
    check: (r) => { for (const k of ['ore', 'crystal', 'salvage']) if (!fin(r[k]) || r[k] < 0) return `${k}=${r[k]}`; if (r.alloy !== undefined && (!fin(r.alloy) || r.alloy < 0)) return `alloy=${r.alloy}`;
      if (r.credits !== undefined && (!fin(r.credits) || r.credits < 0)) return `credits=${r.credits}`; if (!(r.hired >= 0 && r.hired <= 6)) return `hired=${r.hired}`;
      for (const k of ['fighter', 'heavy', 'elite']) if (!fin(r.fleet[k]) || r.fleet[k] < 0) return `fleet.${k}=${r.fleet[k]}`; return ''; } },
  { id: 'run-phase', text: 'Run phase is a known one',
    check: (r) => (['map', 'duel', 'hangar', 'event', 'won', 'lost'].includes(r.phase) ? '' : `phase ${r.phase}`) },
  { id: 'run-history', text: 'One history entry per finished stop; the jump never runs ahead of it',
    check: (r) => (r.jump > r.history.length ? `jump ${r.jump} but ${r.history.length} duels` : '') },
  { id: 'run-map', text: 'Every node has a way in and a way out, and the last column is the boss; an event run waits on a real event',
    check: (r) => { const m = r.map || []; if (!m.length || !m[m.length - 1][0].boss) return 'no boss at the end';
      for (let c = 0; c + 1 < m.length; c++) for (const n of m[c]) if (!n.links || !n.links.length) return `${n.id} leads nowhere`;
      for (let c = 1; c < m.length; c++) for (const n of m[c]) if (!m[c - 1].some(a => a.links.includes(n.id))) return `${n.id} has no way in`;
      return r.phase === 'event' && !r.event ? 'event phase without an event' : ''; } },
  { id: 'run-cards', text: 'No card more than twice in the run (level 2 is the top, PER-323), no relic twice',
    check: (r) => { const n = {}; for (const c of r.cards) n[c] = (n[c] || 0) + 1;
      if (Object.values(n).some(x => x > 2)) return `cards ${r.cards.join(',')}`;
      return new Set(r.relics || []).size !== (r.relics || []).length ? `relics ${r.relics.join(',')}` : ''; } },
];
