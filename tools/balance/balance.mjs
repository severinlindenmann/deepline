// Deepline balance gate (PER-343). Plays thousands of whole runs on all cores with bots, watches for bugs, compares with the saved baseline.
// Usage: tools/balance smoke|full|compare|sens|search|tune|repro|update-baseline [options]   (see tools/balance/README.md)
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PERSONAS, SCENARIOS, } from './personas.mjs';
import { runJob, numericLeaves, } from './play.mjs';
import { aggregate, compare, checkTargets, unusedContent, wilson } from './stats.mjs';
import { writeReport } from './report.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE_FILE = path.join(ROOT, 'docs/balance/baseline.json'), TARGETS = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/balance/targets.json'), 'utf8'));
const OUT = path.join(ROOT, 'tmp/balance'), CACHE = path.join(ROOT, '.balance-cache');
fs.mkdirSync(OUT, { recursive: true });

// ---------- arguments ----------
const argv = process.argv.slice(2), mode = argv[0] || 'smoke';
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
// Default: 4 workers (a quarter of the host, MGMT-301: all cores froze the develop VM). --cores N, but at most 6 unless --force-cores.
// PER-360: tools/limit.sh sets DL_WORKERS (smoke cores/4, full cores/2) and may raise the cap to it.
const LIMIT_W = Number(process.env.DL_WORKERS || 0);
const CORES = Math.max(1, Math.min(Number(opt('cores', LIMIT_W || 4)), argv.includes('--force-cores') ? 1e3 : Math.max(4, LIMIT_W)));  // at most 4 (Management PER-364)
const seedRange = (s) => { const [a, b] = String(s).split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); };

// ---------- the worker pool ----------
function runJobs(jobs, label = '') {
  if (!jobs.length) return Promise.resolve([]);
  if (CORES <= 1) return Promise.resolve(jobs.map(runJob));
  return new Promise((resolve, reject) => {
    const results = new Array(jobs.length), chunk = Math.max(1, Math.min(8, Math.floor(jobs.length / (CORES * 4)))); let next = 0, done = 0, live = 0;
    const t0 = Date.now(), tick = () => { if (process.stderr.isTTY && label) process.stderr.write(`\r${label} ${done}/${jobs.length}  ${Math.round(done / Math.max(0.1, (Date.now() - t0) / 1000))} runs/s   `); };
    const n = Math.min(CORES, Math.ceil(jobs.length / chunk)), workers = [];
    const feed = (w) => {
      if (next >= jobs.length) { if (--live === 0) { workers.forEach(x => x.terminate()); if (process.stderr.isTTY && label) process.stderr.write('\r' + ' '.repeat(60) + '\r'); resolve(results); } return; }
      const from = next; next = Math.min(jobs.length, next + chunk); w.from = from; w.postMessage(jobs.slice(from, next));
    };
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.mjs', import.meta.url)); workers.push(w); live++;
      w.on('message', (rs) => { rs.forEach((r, k) => { results[w.from + k] = r; }); done += rs.length; tick(); feed(w); });
      w.on('error', reject); feed(w);
    }
  });
}

// ---------- code hash and cache ----------
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]);
function codeHash() {
  const h = crypto.createHash('sha1');
  for (const f of [...files(path.join(ROOT, 'src/sim')), ...files(path.join(ROOT, 'tools/balance')), path.join(ROOT, 'docs/balance/targets.json')].filter(f => /\.(js|mjs|json)$/.test(f)).sort()) h.update(f).update(fs.readFileSync(f));
  return h.digest('hex').slice(0, 12);
}
let gitInfo = ''; try { gitInfo = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch {}

// ---------- plans: which games each mode plays ----------
function plan(m) {
  const P = TARGETS.plans[m]; if (!P) throw new Error('no plan ' + m);
  const jobs = [];
  for (const entry of P) {
    const personas = entry.personas === '*' ? Object.keys(PERSONAS) : entry.personas, seeds = seedRange(entry.seeds), scs = entry.scenarios === '*' ? Object.keys(SCENARIOS) : entry.scenarios || ['standard'];
    for (const persona of personas) for (const scenario of scs) for (const seed of seeds) jobs.push({ persona, scenario, seed, twice: seed % (TARGETS.desyncEvery || 10) === 0 });
  }
  return jobs;
}

async function suite(m) {
  const key = m + '-' + codeHash(), cf = path.join(CACHE, key + '.json');
  if (!opt('no-cache') && fs.existsSync(cf)) { const c = JSON.parse(fs.readFileSync(cf, 'utf8')); c.cached = true; return c; }
  const jobs = plan(m), t0 = Date.now(), recs = await runJobs(jobs, m);
  const secs = (Date.now() - t0) / 1000, simTime = recs.reduce((a, r) => a + (r.ticks || 0), 0) / 60;
  const res = { mode: m, git: gitInfo, codeHash: codeHash(), games: recs.length, secs: +secs.toFixed(1), cores: CORES, simHours: +(simTime / 3600).toFixed(1), agg: aggregate(recs, TARGETS), bugs: collectBugs(recs), unused: unusedContent(recs) };
  fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(cf, JSON.stringify(res));
  return res;
}
function collectBugs(recs) {
  const by = {};
  for (const r of recs) for (const f of r.flags || []) { const b = by[f.code] ||= { code: f.code, count: 0, examples: [] }; b.count++; if (b.examples.length < 3) b.examples.push(`${r.persona}/${r.scenario} seed ${r.seed}: ${f.detail}`); }
  return Object.values(by).sort((a, b) => b.count - a.count);
}

// ---------- printing ----------
const pct = (x) => (x === null || x === undefined ? '-' : Math.round(x * 100) + '%');
function printSummary(res, cmp, tgt, verdict) {
  const L = [];
  L.push(`DEEPLINE BALANCE ${res.mode.toUpperCase()}  ${res.games} runs in ${res.secs}s on ${res.cores} cores (${res.simHours} h of game time)${res.cached ? '  [cached: same code as before]' : ''}  code ${res.codeHash} git ${res.git}`);
  const rows = Object.entries(res.agg).filter(([k]) => /\/standard$/.test(k) || /^(smart|boost|idle)\//.test(k));
  L.push('persona/scenario        runs  wins   [95% range]   fights won of reached (S1 S2 S3 Boss)     win time');
  for (const [k, a] of rows) L.push(`${k.padEnd(22)} ${String(a.n).padStart(4)}  ${pct(a.winRate).padStart(4)}   [${pct(a.ci[0])}-${pct(a.ci[1])}]`.padEnd(52) + a.fights.map(f => (f.rate === null ? '-' : pct(f.rate)).padStart(5)).join(' ') + `    ${a.meanWinTime ?? '-'}s`);
  L.push(`BUGS: ${res.bugs.length ? res.bugs.map(b => `${b.code} x${b.count}`).join(', ') : 'none'}`);
  for (const b of res.bugs.slice(0, 6)) L.push(`   ${b.code}: ${b.examples[0]}   (repro: tools/balance repro ${b.examples[0].split(/[ :]/)[0].replace('/', ' ')})`);
  const off = tgt.filter(t => t.status === 'low' || t.status === 'high');
  L.push(`TARGETS: ${tgt.filter(t => t.status === 'ok').length} in band, ${off.length} off` + (off.length ? ':' : ''));
  for (const t of off.slice(0, 8)) L.push(`   ${t.key} ${t.fight !== undefined ? 'fight ' + (t.fight + 1) + ' ' : ''}${t.metric} = ${t.value} (${t.status}, wanted ${t.band[0]}..${t.band[1]}): ${t.text}`);
  if (res.unused.length) L.push('UNUSED: ' + res.unused.join('; '));
  if (cmp) { L.push(`VS BASELINE: ${cmp.moved.length ? cmp.moved.length + ' numbers moved, ' + cmp.bad.length + ' over the limit' : 'identical'}`); for (const m of cmp.moved.slice(0, 12)) L.push(`   ${m.over ? '!!' : '  '} ${m.key} ${m.what}: ${m.was} -> ${m.now}`); }
  else L.push('VS BASELINE: no baseline for this mode yet (tools/balance ' + res.mode + ' --update-baseline)');
  L.push(`GATE: ${verdict}   report: tmp/balance/${res.mode}.html`);
  console.log(L.join('\n'));
}

function loadBaseline() { try { return JSON.parse(fs.readFileSync(BASE_FILE, 'utf8')); } catch { return {}; } }

// ---------- modes ----------
async function gate(m) {
  const res = await suite(m), base = loadBaseline()[m];
  if (opt('update-baseline')) { const all = loadBaseline(); all[m] = { mode: m, git: res.git, codeHash: res.codeHash, games: res.games, agg: res.agg, bugs: res.bugs.map(b => ({ code: b.code, count: b.count })) }; fs.writeFileSync(BASE_FILE, JSON.stringify(all, null, 1) + '\n'); console.log('baseline written: docs/balance/baseline.json (' + m + ')'); }
  const cmp = base ? compare(base, res, TARGETS.thresholds) : null, tgt = checkTargets(TARGETS, res);
  const fatal = res.bugs.filter(b => !(base && (base.bugs.find(x => x.code === b.code) || { count: 0 }).count >= b.count));
  const verdict = fatal.length ? `FAIL (bugs: ${fatal.map(b => b.code).join(', ')})` : cmp && cmp.bad.length ? `FAIL (${cmp.bad.length} numbers moved over the limit; if on purpose: --update-baseline)` : 'PASS';
  fs.writeFileSync(path.join(OUT, m + '.json'), JSON.stringify({ ...res, compare: cmp, targets: tgt, verdict }, null, 1));
  writeReport(path.join(OUT, m + '.html'), { res, cmp, tgt, verdict, personas: PERSONAS });
  printSummary(res, cmp, tgt, verdict);
  process.exitCode = verdict.startsWith('PASS') ? 0 : 1;
}

async function sens() {
  const seeds = seedRange(opt('seeds', '1-100')), persona = opt('persona', 'smart'), pctChange = Number(opt('pct', 10)) / 100, leaves = numericLeaves();
  const only = opt('only', ''), pick = leaves.filter(([p]) => !only || p.includes(only));
  const mk = (over) => seeds.map(seed => ({ persona, scenario: 'standard', seed, over }));
  const summarize = (recs) => { const w = recs.filter(r => r.won); return { win: w.length / recs.length, time: w.length ? w.reduce((a, r) => a + r.time, 0) / w.length : 0, jump: recs.reduce((a, r) => a + r.jump, 0) / recs.length }; };
  const base = summarize(await runJobs(mk([])));
  const jobs = []; for (const [p] of pick) for (const sgn of [-1, 1]) jobs.push({ p, sgn, over: [[p, 1 + sgn * pctChange]] });
  const all = await runJobs(jobs.flatMap(j => mk(j.over)), 'sens'), n = seeds.length, rows = {};
  jobs.forEach((j, i) => { const s = summarize(all.slice(i * n, (i + 1) * n)); (rows[j.p] ||= {})[j.sgn] = s; });
  const out = Object.entries(rows).map(([p, r]) => ({ path: p, dWinMinus: (r[-1].win - base.win) * 100, dWinPlus: (r[1].win - base.win) * 100, dJumpPlus: r[1].jump - base.jump, dTimePlus: r[1].time - base.time })).map(o => ({ ...o, impact: Math.max(Math.abs(o.dWinMinus), Math.abs(o.dWinPlus)) })).sort((a, b) => b.impact - a.impact);
  fs.writeFileSync(path.join(OUT, 'sens.json'), JSON.stringify({ persona, seeds: n, pct: pctChange, base, rows: out }, null, 1));
  console.log(`SENSITIVITY ${persona}, ${n} seeds, each number +-${pctChange * 100}%  (base win ${pct(base.win)}, ${base.time.toFixed(0)}s)\nnumber                       win rate at -10% / +10%   run-time change at +10%`);
  for (const o of out.slice(0, Number(opt('top', 20)))) console.log(`${o.path.padEnd(28)} ${(o.dWinMinus >= 0 ? '+' : '') + o.dWinMinus.toFixed(1).padStart(5)} / ${(o.dWinPlus >= 0 ? '+' : '') + o.dWinPlus.toFixed(1).padStart(5)} pp        ${(o.dTimePlus >= 0 ? '+' : '') + o.dTimePlus.toFixed(0)}s`);
  const noise = 200 * Math.sqrt(base.win * (1 - base.win) / n); console.log(`Noise: the game is chaotic, so with ${n} seeds a move under about ${noise.toFixed(0)} pp can be chance (more seeds: --seeds 1-300); trust the big, repeated ones.`);
  const dead = out.filter(o => o.impact < 0.01).length; console.log(`${dead} of ${out.length} numbers changed nothing at this size (candidates for "does not matter"). Full table: tmp/balance/sens.json`);
}

// ---------- search bots: an evolution strategy over a whole plan (duel knobs, hangar policy, map choice); it tries to break the game ----------
async function search() {
  const gens = Number(opt('gens', 8)), lam = Number(opt('pop', 16)), mu = 4, train = seedRange(opt('seeds', '1-30')), hold = seedRange(opt('holdout', '1001-1150')), scenario = opt('scenario', 'standard');
  let rng = Number(opt('rng', 7)); const rnd = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283185 * rnd());
  const PARTS = [['field', 'laser', 'hull'], ['hull', 'laser', 'field'], ['laser', 'hull', 'field'], ['laser'], ['hull'], ['field'], []], MAPS = [['rich'], ['nest'], ['quiet'], 'first'];
  const RANGE = { think: [0.2, 4, 0], miners: [2, 16, 1], attackPower: [8, 44, 1], keepAttack: [4, 24, 1] }, FLAGS = ['minersFirst', 'ring', 'forms', 'od', 'recall'];
  const S = PERSONAS.smart, startG = { d: { think: 0.5, miners: 4, minersFirst: false, attackPower: 16, keepAttack: 8, ring: true, forms: true, od: true, recall: true }, parts: 0, ai: 0, build: true, cards: 'best', wish: 'no', m: 0 };
  const planOf = (g) => ({ d: { ...S.d, ...g.d, merge: true }, h: { ...S.h, parts: PARTS[g.parts], ai: g.ai, build: g.build, cards: g.cards, wish: g.wish }, m: MAPS[g.m] });
  const clone = (g) => ({ ...g, d: { ...g.d } });
  const evalMany = async (genomes, seeds, label) => {
    const jobs = genomes.flatMap(g => seeds.map(seed => ({ persona: 'smart', scenario, seed, plan: planOf(g) })));
    const rs = await runJobs(jobs, label), n = seeds.length;
    return genomes.map((g, i) => { const r = rs.slice(i * n, (i + 1) * n), w = r.filter(x => x.won).length; return { g, wins: w, n, rate: w / n, fit: w / n + 0.25 * r.reduce((a, x) => a + x.jump, 0) / (4 * n), ci: wilson(w, n), time: r.filter(x => x.won).reduce((a, x) => a + x.t, 0) / Math.max(1, w), bugs: r.reduce((a, x) => a + x.flags.length, 0) }; });
  };
  let pop = await evalMany([startG], train, 'start'); let sigma = 0.25; const hist = [];
  for (let gen = 1; gen <= gens; gen++) {
    const kids = []; for (let i = 0; i < lam; i++) {
      const g = clone(pop[Math.floor(rnd() * Math.min(mu, pop.length))].g);
      for (const [k, [lo, hi, int]] of Object.entries(RANGE)) if (rnd() < 0.4) { const v = Math.min(hi, Math.max(lo, g.d[k] + gauss() * sigma * (hi - lo))); g.d[k] = int ? Math.round(v) : +v.toFixed(2); }
      for (const k of FLAGS) if (rnd() < 0.08) g.d[k] = !g.d[k];
      if (rnd() < 0.15) g.parts = Math.floor(rnd() * PARTS.length); if (rnd() < 0.1) g.ai = Math.floor(rnd() * 3); if (rnd() < 0.1) g.build = !g.build;
      if (rnd() < 0.1) g.cards = g.cards === 'best' ? 'first' : 'best'; if (rnd() < 0.1) g.wish = g.wish === 'no' ? 'smart' : 'no'; if (rnd() < 0.1) g.m = Math.floor(rnd() * MAPS.length);
      kids.push(g);
    }
    const ev = await evalMany(kids, train, `gen ${gen}/${gens}`); pop = [...pop, ...ev].sort((a, b) => b.fit - a.fit).slice(0, mu); sigma *= 0.85;
    hist.push({ gen, best: +pop[0].rate.toFixed(3), fit: +pop[0].fit.toFixed(3) }); process.stderr.write(`gen ${gen}: best win ${pct(pop[0].rate)} on training seeds\n`);
  }
  const [bestH, defH] = await evalMany([pop[0].g, startG], hold, 'holdout');
  const g = bestH.g, diff = [...Object.entries(g.d).filter(([k, v]) => v !== startG.d[k]).map(([k, v]) => `${k} ${startG.d[k]} -> ${v}`), ...['ai', 'build', 'cards', 'wish'].filter(k => g[k] !== startG[k]).map(k => `${k} ${startG[k]} -> ${g[k]}`), ...(g.parts ? [`parts ${JSON.stringify(PARTS[g.parts])}`] : []), ...(g.m ? [`map ${JSON.stringify(MAPS[g.m])}`] : [])];
  const out = { scenario, hist, best: planOf(g), holdout: { best: { rate: bestH.rate, ci: bestH.ci, time: bestH.time }, smart: { rate: defH.rate, ci: defH.ci, time: defH.time } }, diff, bugs: bestH.bugs };
  fs.writeFileSync(path.join(OUT, 'search.json'), JSON.stringify(out, null, 1));
  const gain = (bestH.rate - defH.rate) * 100;
  console.log(`SEARCH on scenario ${scenario} (${gens} generations x ${lam}, ${train.length} training seeds, ${hold.length} held-out seeds)\nbest plan wins ${pct(bestH.rate)} [${pct(bestH.ci[0])}-${pct(bestH.ci[1])}] held out, the smart plan ${pct(defH.rate)} [${pct(defH.ci[0])}-${pct(defH.ci[1])}]: ${gain >= 0 ? '+' : ''}${gain.toFixed(0)} pp\nwhat the best plan does differently: ${diff.join(', ') || 'nothing'}`);
  console.log(gain >= 15 && bestH.rate > 0.7 ? 'VERDICT: a dominant strategy exists (+15 pp over a decent player and above 70 %): the biggest difference above is the cheapest exploit; fix it, then run search again.' : gain >= 15 ? 'VERDICT: a plan clearly better than the smart one exists (the list above), but it does not break the game (under 70 %).' : 'VERDICT: no plan beats a decent player by 15 pp: no dominant strategy found with these knobs.');
}

// ---------- tuning: which number, by how much, brings a metric into its band ----------
async function tune() {
  const persona = opt('persona', 'smart'), seeds = seedRange(opt('seeds', '1-100')), [lo, hi] = String(opt('band', '0.30,0.40')).split(',').map(Number), metric = opt('metric', 'winRate');
  const knobs = opt('knob', '') ? [opt('knob')] : Object.keys(TARGETS.knobs), mid = (lo + hi) / 2;
  const measure = async (over) => { const rs = await runJobs(seeds.map(seed => ({ persona, scenario: 'standard', seed, over })));
    const w = rs.filter(r => r.won); return metric === 'winRate' ? w.length / rs.length : metric === 'time' ? w.reduce((a, r) => a + r.time, 0) / Math.max(1, w.length) : rs.reduce((a, r) => a + r.jump, 0) / rs.length; };
  const cur = await measure([]); console.log(`TUNE ${persona} ${metric}: now ${metric === 'winRate' ? pct(cur) : cur.toFixed(2)}, wanted ${lo}..${hi}`);
  if (cur >= lo && cur <= hi) { console.log('already in band, nothing to change'); return; }
  const res = [];
  for (const k of knobs) {
    const over = (m) => TARGETS.knobs[k].map(p => [p, m]); let a = 0.4, b = 2.5, fa = await measure(over(a)), fb = await measure(over(b));
    if ((fa - mid) * (fb - mid) > 0 && !(fa >= lo && fa <= hi) && !(fb >= lo && fb <= hi)) { res.push({ k, note: 'cannot reach the band by scaling this knob alone (0.4x..2.5x)' }); continue; }
    let m = 1; for (let i = 0; i < 9; i++) { m = Math.sqrt(a * b); const f = await measure(over(m)); if (f >= lo && f <= hi) { res.push({ k, mul: m, value: f }); break; } if ((f - mid) * (fa - mid) > 0) { a = m; fa = f; } else { b = m; fb = f; } if (i === 8) res.push({ k, mul: m, value: f, note: 'closest found' }); }
  }
  res.sort((x, y) => Math.abs(Math.log(x.mul || 99)) - Math.abs(Math.log(y.mul || 99)));
  const D = await import('../../src/sim/data.js');
  for (const r of res) {
    if (!r.mul) { console.log(`- ${r.k}: ${r.note}`); continue; }
    console.log(`- ${r.k} x${r.mul.toFixed(2)} gives ${metric === 'winRate' ? pct(r.value) : r.value.toFixed(1)}${r.note ? ' (' + r.note + ')' : ''}; suggested diff in data.js:`);
    for (const p of TARGETS.knobs[r.k]) { const parts = p.split('.'); let o = D; for (const q of parts.slice(0, -1)) o = o[q]; const v = o[parts.at(-1)]; console.log(`    ${p}: ${v} -> ${+(v * r.mul).toPrecision(3)}`); }
  }
  console.log('(measured on ' + seeds.length + ' seeds, the game is chaotic: confirm with --seeds 1-300 before you apply a diff; then run: tools/balance.sh smoke)');
}

async function repro() {
  const [, persona, seed, scenario] = argv; const rec = runJob({ persona, seed: Number(seed), scenario: scenario || 'standard', twice: true });
  console.log(JSON.stringify(rec, null, 1));
}

const MODES = { selftest: async () => { await import('./selftest.mjs'); }, smoke: () => gate('smoke'), full: () => gate('full'), plan: () => gate(opt('mode', 'smoke')), compare: () => gate(opt('mode', 'smoke')), sens, search, tune, repro, 'update-baseline': async () => { argv.push('--update-baseline'); await gate(opt('mode', 'smoke')); } };
if (!MODES[mode]) { console.error('modes: ' + Object.keys(MODES).join(' | ')); process.exit(2); }
await MODES[mode]();
