// Ghost League balance (PER-417): bots play whole runs over many seeds against bot ghosts and the report checks the bar
// from the brief: smart 30-50 % crowns, random under 10 %, motherships within 10 points, 3+ build styles at 25 %+,
// no system or ship in more than 60 % of crowned fleets, fights 12-25 s. Usage: node tools/balance/league.mjs [seeds] [--json]
import { playLeague, BUILD_STYLES } from '../../src/sim/leaguebot.js';
import { LMOTHER_KEYS, LSHIP_KEYS, LSYSTEM_KEYS } from '../../src/sim/data/league.js';

const N = Number(process.argv[2]) || 200, json = process.argv.includes('--json');
const seedOf = (i) => (i + 1) * 7919 + 13;
function batch(style, mother) {
  let crown = 0, rounds = 0, wins = 0; const ft = [], ships = {}, syss = {}, crowned = [];
  for (let i = 0; i < N; i++) {
    const { run, fights } = playLeague(seedOf(i), style, mother);
    rounds += run.round; wins += run.wins; for (const f of fights) ft.push(f.t);
    if (run.phase === 'won') {
      crown++; crowned.push(run);
      for (const k of new Set(run.line.filter(Boolean).map(s => s.k))) ships[k] = (ships[k] || 0) + 1;
      for (const k of new Set(run.systems)) syss[k] = (syss[k] || 0) + 1;
    }
  }
  ft.sort((a, b) => a - b);
  const q = (p) => +(ft[Math.min(ft.length - 1, Math.floor(ft.length * p))] || 0).toFixed(1);
  return { style, mother: mother || '', crown: +(crown / N * 100).toFixed(1), rounds: +(rounds / N).toFixed(1), wins: +(wins / N).toFixed(2), fight: { p10: q(0.1), p50: q(0.5), p90: q(0.9) }, ships, syss, crowns: crown };
}
const rows = [];
rows.push(batch('smart'));
rows.push(batch('random'));
for (const m of LMOTHER_KEYS) rows.push(batch('smart', m));
for (const s of BUILD_STYLES) rows.push(batch(s));
// the bar
const smart = rows[0], random = rows[1], moms = rows.filter(r => r.style === 'smart' && r.mother), styles = rows.filter(r => BUILD_STYLES.includes(r.style) && !r.mother);
const momSpread = Math.max(...moms.map(r => r.crown)) - Math.min(...moms.map(r => r.crown));
const stylesOk = styles.filter(r => r.crown >= 25).length;
// share of one ship or system over all crowned fleets of every bot
const tot = { crowns: 0, ships: {}, syss: {} };
for (const r of rows) { if (r.style === 'random') continue; tot.crowns += r.crowns; for (const [k, v] of Object.entries(r.ships)) tot.ships[k] = (tot.ships[k] || 0) + v; for (const [k, v] of Object.entries(r.syss)) tot.syss[k] = (tot.syss[k] || 0) + v; }
const share = (o) => Object.entries(o).map(([k, v]) => [k, +(v / Math.max(1, tot.crowns) * 100).toFixed(0)]).sort((a, b) => b[1] - a[1]);
const shipShare = share(tot.ships), sysShare = share(tot.syss), topShip = shipShare[0] || ['-', 0], topSys = sysShare[0] || ['-', 0];
const allFights = rows.map(r => r.fight.p50);
const checks = [
  ['smart crowns 30-50 %', smart.crown >= 30 && smart.crown <= 50, `${smart.crown} %`],
  ['random crowns under 10 %', random.crown < 10, `${random.crown} %`],
  ['motherships within 10 points', momSpread <= 10, moms.map(r => `${r.mother} ${r.crown}`).join(', ')],
  ['3+ build styles crown 25 %+', stylesOk >= 3, styles.map(r => `${r.style} ${r.crown}`).join(', ')],
  ['no ship in over 60 % of crowned fleets', topShip[1] <= 60, `${topShip[0]} ${topShip[1]} %`],
  ['no system in over 60 % of crowned fleets', topSys[1] <= 60, `${topSys[0]} ${topSys[1]} %`],
  ['median fight 12-25 s', allFights.every(t => t >= 12 && t <= 25), `smart p10/50/90 ${smart.fight.p10}/${smart.fight.p50}/${smart.fight.p90}`],
];
const unused = LSHIP_KEYS.filter(k => !tot.ships[k]), unusedSys = LSYSTEM_KEYS.filter(k => !tot.syss[k]);
if (json) { console.log(JSON.stringify({ N, rows, checks, shipShare, sysShare }, null, 1)); }
else {
  console.log(`Ghost League balance, ${N} seeds per row`);
  for (const r of rows) console.log(`${(r.style + (r.mother ? '/' + r.mother : '')).padEnd(20)} crown ${String(r.crown).padStart(5)} %  rounds ${r.rounds}  wins ${r.wins}  fight p10/50/90 ${r.fight.p10}/${r.fight.p50}/${r.fight.p90} s`);
  console.log('ships in crowned fleets: ' + shipShare.map(([k, v]) => `${k} ${v}`).join(', ') + (unused.length ? ` | never: ${unused.join(', ')}` : ''));
  console.log('systems in crowned fleets: ' + sysShare.map(([k, v]) => `${k} ${v}`).join(', ') + (unusedSys.length ? ` | never: ${unusedSys.join(', ')}` : ''));
  for (const [name, ok, val] of checks) console.log(`${ok ? 'PASS' : 'MISS'} ${name}: ${val}`);
  console.log(`LEAGUE GATE: ${checks.every(c => c[1]) ? 'PASS' : 'MISS'} (${checks.filter(c => c[1]).length} of ${checks.length})`);
}
