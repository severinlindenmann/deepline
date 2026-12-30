// Plays one whole run through the persona matrix of the game (src/sim/personas.js playRun), watches for bugs, returns the row (PER-343).
import * as D from '../../src/sim/data.js';
import { playRun } from '../../src/sim/personas.js';
import { QUIET } from './personas.mjs';
import { DUEL_INVARIANTS, RUN_INVARIANTS } from './invariants.mjs';

// ---------- overrides of numbers in data.js ("CURVE.coreHp.1": multiplier), restored after every job ----------
const resolve = (path) => { const parts = path.split('.'); let o = D; for (const p of parts.slice(0, -1)) o = o[p]; return [o, parts.at(-1)]; };
export function withOverrides(over, fn) {
  const saved = [];
  try {
    for (const [path, mul] of over || []) { const [o, k] = resolve(path); saved.push([o, k, o[k]]); o[k] = o[k] * mul; }
    return fn();
  } finally { for (const [o, k, v] of saved.reverse()) o[k] = v; }
}
// every numeric leaf worth turning in a sensitivity run
export function numericLeaves() {
  const out = [], add = (path, v) => { if (typeof v === 'number' && v !== 0) out.push([path, v]); };
  for (const k of ['coreHp', 'hiveHp', 'hiveDmg', 'waveStart', 'waveGrow', 'waveEvery', 'firstWave', 'spawnEvery', 'garrison', 'defCap']) (D.CURVE[k] || []).forEach((v, i) => add(`CURVE.${k}.${i}`, v));
  for (const [u, o] of Object.entries(D.UNITS)) for (const f of ['hp', 'speed', 'dmg', 'rate', 'cost', 'build', 'range', 'spawnEvery']) add(`UNITS.${u}.${f}`, o[f]);
  for (const [k, v] of Object.entries(D.OVERDRIVE)) add(`OVERDRIVE.${k}`, v);
  for (const [k, v] of Object.entries(D.SALVAGE)) add(`SALVAGE.${k}`, v);
  for (const [k, v] of Object.entries(D.ECON)) add(`ECON.${k}`, v);
  for (const [k, o] of Object.entries(D.FORMATIONS)) for (const f of ['dmg', 'taken']) add(`FORMATIONS.${k}.${f}`, o[f]);
  D.REPAIR.forEach((o, i) => { add(`REPAIR.${i}.rate`, o.rate); add(`REPAIR.${i}.radius`, o.radius); });
  for (const [k, v] of Object.entries(D.COMBAT)) if (typeof v === 'number') add(`COMBAT.${k}`, v);
  return out;
}

const STALL_S = 90;
function play(job) {
  const flags = [], flag = (code, detail) => { if (!flags.some(f => f.code === code)) flags.push({ code, detail }); };
  let jump = 0, sig = '', sigT = 0, lastSeed = -1;
  const watch = (s, run) => {
    if (run.jump !== jump || s.tick === 30) { jump = run.jump; sig = ''; }
    for (const inv of DUEL_INVARIANTS) { const w = inv.check(s); if (w) flag(inv.id, `jump ${run.jump} t=${s.t.toFixed(1)} ${w}`); }
    if (QUIET.has(job.persona)) return false;
    const core = s.units.find(u => u.kind === 'core'), mo = s.units.find(u => u.kind === 'mother'), st = s.player.stats;
    const g = `${st.kills}|${st.built}|${st.ore}|${st.merged}|${core ? Math.round(core.hp) : 0}|${mo ? Math.round(mo.hp) : 0}|${s.units.length}`;
    if (g !== sig) { sig = g; sigT = s.t; return false; }
    if (s.t - sigT > STALL_S) { flag('soft-lock', `jump ${run.jump} nothing changed for ${STALL_S}s from t=${sigT.toFixed(0)}`); return true; }
    return false;
  };
  const onRun = (run) => { for (const inv of RUN_INVARIANTS) { const w = inv.check(run); if (w) flag(inv.id, w); } };
  const row = playRun(job.persona, job.scenario || 'standard', job.seed, { max: job.max || 600, watch, onRun, plan: job.plan, fix: job.fix });
  for (const f of row.fights) if (f.timeout && !QUIET.has(job.persona)) flag('timeout', `${f.name} not finished after ${job.max || 600}s`);
  row.flags = flags; row.time = row.t;
  return row;
}

export function runJob(job) {
  const t0 = performance.now();
  try {
    const row = withOverrides(job.over, () => play(job));
    if (job.twice) { const again = withOverrides(job.over, () => play(job)); if (again.runHash !== row.runHash || again.t !== row.t) row.flags.push({ code: 'desync', detail: `same seed, two results: ${row.runHash}/${row.t} vs ${again.runHash}/${again.t}` }); }
    row.ms = Math.round(performance.now() - t0);
    return row;
  } catch (e) {
    return { persona: job.persona, scenario: job.scenario || 'standard', seed: job.seed, fights: [], won: false, jump: 0, t: 0, time: 0, ticks: 0, flags: [{ code: 'exception', detail: String(e && e.stack || e).split('\n').slice(0, 3).join(' | ') }], ms: Math.round(performance.now() - t0) };
  }
}
