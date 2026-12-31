// Whole-run sims (PER-321): node tools/runs.mjs [personas] [seeds] [mode]: win rate, jumps, events and bounties per persona, 40 seeds by default.
import { playRun } from '../src/sim/personas.js';
const who = (process.argv[2] || 'smart,boost,idle,passive,rush').split(','), n = +(process.argv[3] || 40), mode = process.argv[4] || 'full';
for (const p of who) {
  let won = 0, jump = 0, t = 0, ev = 0, bk = 0, bt = 0;
  for (let seed = 1; seed <= n; seed++) {
    const r = playRun(p, mode === 'quick' ? 'quick' : 'standard', seed);
    won += r.won ? 1 : 0; jump += r.jump; t += r.t; ev += r.events || 0; bk += r.bountiesKept || 0; bt += r.bountiesTried || 0;
  }
  console.log(`${p.padEnd(8)} ${mode} win ${Math.round(won / n * 100)}% jump ${(jump / n).toFixed(1)} duelT ${Math.round(t / n)}s events ${(ev / n).toFixed(2)} bounties kept ${bk}/${bt}`);
}
