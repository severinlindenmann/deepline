// Plays one whole run (map, 3 duels, hangars, boss) for a persona and seed, watches for bugs, returns a small record (PER-343).
import * as D from '../../src/sim/data.js';
import { createDuel, step, command, hash } from '../../src/sim/duel.js';
import { newRun, duelSetup, finishDuel } from '../../src/sim/run.js';
import { PERSONAS, SCENARIOS, choose } from './personas.mjs';
import { DUEL_INVARIANTS, RUN_INVARIANTS } from './invariants.mjs';

// ---------- overrides of numbers in data.js ("CURVE.coreHp.1": multiplier), restored after every job ----------
const resolve = (path) => { const parts = path.split('.'); let o = D; for (const p of parts.slice(0, -1)) o = o[p]; return [o, parts.at(-1)]; };
export function withOverrides(over, fn) {
  const saved = [];
  for (const [path, mul] of over || []) { const [o, k] = resolve(path); saved.push([o, k, o[k]]); o[k] = o[k] * mul; }
  try { return fn(); } finally { for (const [o, k, v] of saved.reverse()) o[k] = v; }
}
// every numeric leaf worth turning in a sensitivity run
export function numericLeaves() {
  const out = [], add = (path, v) => { if (typeof v === 'number' && v !== 0) out.push([path, v]); };
  for (const k of ['coreHp', 'hiveHp', 'hiveDmg', 'waveStart', 'waveGrow', 'waveEvery', 'firstWave', 'spawnEvery', 'garrison', 'defCap']) D.CURVE[k].forEach((v, i) => add(`CURVE.${k}.${i}`, v));
  for (const [u, o] of Object.entries(D.UNITS)) for (const f of ['hp', 'speed', 'dmg', 'rate', 'cost', 'build', 'range', 'spawnEvery']) add(`UNITS.${u}.${f}`, o[f]);
  for (const [k, v] of Object.entries(D.OVERDRIVE)) add(`OVERDRIVE.${k}`, v);
  for (const [k, v] of Object.entries(D.SALVAGE)) add(`SALVAGE.${k}`, v);
  for (const [k, o] of Object.entries(D.FORMATIONS)) for (const f of ['dmg', 'taken']) add(`FORMATIONS.${k}.${f}`, o[f]);
  D.REPAIR.forEach((o, i) => { add(`REPAIR.${i}.rate`, o.rate); add(`REPAIR.${i}.radius`, o.radius); });
  for (const [k, v] of Object.entries(D.COMBAT)) add(`COMBAT.${k}`, v);
  return out;
}

const STALL_S = 90, SAMPLE = 30;
function playRun(job) {
  const P = PERSONAS[job.persona], sc = SCENARIOS[job.scenario || 'base'], max = job.max || 600;
  const run = newRun(job.seed, sc.rank, sc.hard), flags = [];
  const flag = (code, detail) => { if (!flags.some(f => f.code === code)) flags.push({ code, detail }); };
  const opts = { ...(P.hangar || {}) }; if (job.hangar) Object.assign(opts, job.hangar);
  const rec = { persona: job.persona, scenario: job.scenario || 'base', seed: job.seed, fights: [], flags, ticks: 0 };
  let guard = 0;
  while ((run.phase === 'map' || run.phase === 'hangar' || run.phase === 'duel') && guard++ < 20) {
    if (run.phase !== 'duel') {
      choose(run, opts);
      for (const inv of RUN_INVARIANTS) { const w = inv.check(run); if (w) flag(inv.id, w); }
      continue;
    }
    const d = duelSetup(run), s = createDuel(d.level, d.seed, d.opts), bot = P.bot(job.params);
    const f = { name: d.level.name, boss: !!d.level.boss, jump: run.jump, fleet: run.fleet.fighter + run.fleet.heavy + run.fleet.elite, ore0: Math.round(run.ore) };
    let sig = '', sigT = 0;
    while (s.phase === 'play' && s.t < max) {
      for (const c of bot(s)) command(s, c);
      step(s); rec.ticks++;
      if (s.tick % SAMPLE === 0) {
        for (const inv of DUEL_INVARIANTS) { const w = inv.check(s); if (w) flag(inv.id, `jump ${run.jump} t=${s.t.toFixed(1)} ${w}`); }
        if (!P.quiet) {
          const core = s.units.find(u => u.kind === 'core'), mo = s.units.find(u => u.kind === 'mother'), st = s.player.stats;
          const g = `${st.kills}|${st.built}|${st.ore}|${st.merged}|${core ? Math.round(core.hp) : 0}|${mo ? Math.round(mo.hp) : 0}|${s.units.length}`;
          if (g !== sig) { sig = g; sigT = s.t; } else if (s.t - sigT > STALL_S) { flag('soft-lock', `jump ${run.jump} no change for ${STALL_S}s from t=${sigT.toFixed(0)}`); break; }
        }
      }
    }
    if (s.phase === 'play') { s.phase = 'lost'; f.timeout = true; if (!P.quiet) flag('timeout', `jump ${run.jump} not finished after ${max}s`); }
    f.won = s.phase === 'won'; f.t = +s.t.toFixed(1); f.lost = s.player.stats.lost; f.kills = s.player.stats.kills; f.built = s.player.stats.built; f.merged = s.player.stats.merged;
    const mo = s.units.find(u => u.kind === 'mother'); f.motherHp = mo ? Math.round(mo.hp) : 0;
    rec.fights.push(f);
    finishDuel(run, s);
    for (const inv of RUN_INVARIANTS) { const w = inv.check(run); if (w) flag(inv.id, w); }
  }
  if (guard >= 20) flag('run-guard', 'run did not end in 20 steps');
  rec.won = run.phase === 'won'; rec.jump = run.jump; rec.time = run.stats.time; rec.cards = run.cards.slice(); rec.ship = { ...run.ship };
  rec.fleetEnd = { ...run.fleet }; rec.merged = run.stats.merged; rec.outposts = (run.outposts || []).length;
  rec.hash = hash0(run);
  return rec;
}
// cheap fingerprint of a finished run (for the same-seed desync check)
function hash0(run) { const j = JSON.stringify([run.phase, run.jump, run.ore, run.crystal, run.fleet, run.cards, run.ship, run.stats, run.history]); let h = 2166136261; for (let i = 0; i < j.length; i++) { h ^= j.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); }

export function runJob(job) {
  const t0 = performance.now();
  try {
    const rec = withOverrides(job.over, () => playRun(job));
    if (job.twice) { const again = withOverrides(job.over, () => playRun(job)); if (again.hash !== rec.hash) rec.flags.push({ code: 'desync', detail: `same seed, two results: ${rec.hash} vs ${again.hash}` }); }
    rec.ms = Math.round(performance.now() - t0);
    return rec;
  } catch (e) {
    return { persona: job.persona, scenario: job.scenario || 'base', seed: job.seed, fights: [], won: false, jump: 0, time: 0, ticks: 0, flags: [{ code: 'exception', detail: String(e && e.stack || e).split('\n').slice(0, 3).join(' | ') }], ms: Math.round(performance.now() - t0) };
  }
}
