// Dev mode (` or Shift+D, or ?dev=1): start anywhere with a ready fleet.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { step } from '../sim/duel.js';
import { OVERDRIVE } from '../sim/data.js';
import { devRun } from '../ui/dev.js';
import { Q, $ } from './core.js';
// ---------- dev mode (` or Shift+D, or ?dev=1) ----------
S.dev = Q.get('dev') === '1';
function devToggle() { S.dev = !S.dev; syncDev(); A.toast(S.dev ? 'Dev mode on' : 'Dev mode off'); }
function syncDev() {
  document.body.classList.toggle('dev', S.dev);
  $('dev').hidden = !S.dev;
}
function devStart(where, fleet) {
  S.run = devRun(where, fleet, Number(Q.get('seed') || 1), Q.get('mode') || 'classic'); S.run.rank = Number(Q.get('rank') || 1); if (Q.get('autolock') === '1') S.run.autoLock = true; A.enter();
}
function devDuel(what) { // only in dev mode: end the duel or add ore at once
  if (!S.dev || S.mode !== 'play' || S.sim.phase !== 'play') return;
  if (what === 'win') { const c = S.sim.units.find(u => u.kind === 'core'); if (c) { for (const u of S.sim.units) if (u.kind === 'spine') u.hp = 0; c.hp = 1; c.shield = 0; S.sim.units = S.sim.units.filter(u => u.hp > 0); c.hp = -1; c.dead = true; } step(S.sim); }
  if (what === 'lose') { const m = S.sim.units.find(u => u.kind === 'mother'); if (m) { m.dead = true; } step(S.sim); }
  if (what === 'ore') S.sim.player.ore += 200;
  if (what === 'od') S.sim.player.overdrive = OVERDRIVE.max;
}

Object.assign(A, { devToggle, syncDev, devStart, devDuel });
