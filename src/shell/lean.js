// The lean game (PER-418): the default start. Endless depth, 4 buttons, a first minute that opens in a fight. The classic game is behind ?classic=1.
// Part of the game shell (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { mergeOptions } from '../sim/duel.js';
import { newLeanRun, finishLean, leanNext, isBossDepth } from '../sim/lean.js';
import { migrateRun, pickCard, currentNode, motherOf, chooseNode } from '../sim/run.js';
import { MOTHERSHIPS, COMBAT_KINDS } from '../sim/data.js';
import { kv } from '../kv.js';
import { cardButton, } from '../ui/cardui.js';
import { fleetPicture } from '../ui/look.js';
import { countUp } from '../ui/countup.js';
import { Q, $, R, sfx, save, setMode } from './core.js';

// Lean is the default: a plain address. Any older address (mode=, dev=, daily=, play=, classic=1) keeps the classic game, so links and tests stay as they were.
export const LEAN_ON = Q.get('mode') === 'lean' || (!Q.get('mode') && !Q.get('classic') && !Q.get('dev') && !Q.get('daily') && !Q.get('play'));
S.lean = LEAN_ON; if (LEAN_ON) document.body.dataset.lean = '1';
export const LEAN_SAVE = 'deepline.lean', BEST = 'deepline.lean.best', TUT = 'deepline.lean.tut', SHIPS = ['prospector', 'bulwark', 'carrier'];
const STEPS = ['fighter', 'merge', 'od', 'recall'], BTN = { fighter: 'b-fighter', merge: 'b-merge', od: 'b-od', recall: 'b-recall' };
const best = () => +(kv.get(BEST) || 0);
const ship = () => { const m = Q.get('mother') || kv.get('deepline.lean.mother'); return SHIPS.includes(m) ? m : 'prospector'; };
function loadLean() { try { const r = migrateRun(JSON.parse(kv.get(LEAN_SAVE) || 'null')); return r && r.lean && r.phase !== 'lost' ? r : null; } catch (e) { return null; } }
S.leanTut = new Set(); // read in leanInit, after the store is loaded (the app keeps it on its server)

// ---------- start, resume, end ----------
function leanInit() {
  if (S.leanReady) return; S.leanReady = true;
  try { S.leanTut = new Set(JSON.parse(kv.get(TUT) || '[]')); } catch (e) { /* first run */ }
  const bar = document.createElement('div'); bar.id = 'lean-bar'; $('bottom').appendChild(bar);
  for (const id of ['b-fighter', 'b-merge', 'b-od', 'b-recall']) bar.appendChild($(id)); // the four buttons move; their ids and handlers stay
  $('b-pause').querySelector('b').textContent = 'Menu';
  $('pm-run').insertAdjacentHTML('afterend', '<div id="pm-lean"><div class="lbl">Next dive with</div><span class="pm-seg" id="pm-ship">' + SHIPS.map(k => `<button data-ship="${k}">${MOTHERSHIPS[k].name}</button>`).join('') + '</span>'
    + '<button class="go alt" id="pm-dive">New dive</button><button class="go alt" id="pm-classic">Classic game</button></div>');
  for (const b of document.querySelectorAll('[data-ship]')) b.onclick = () => { kv.set('deepline.lean.mother', b.dataset.ship); A.toast(`Next dive: ${MOTHERSHIPS[b.dataset.ship].name}`); syncShips(); };
  $('pm-dive').onclick = () => { $('pm-confirm').hidden = false; $('pm-confirm').dataset.kind = 'dive'; $('pm-ask').textContent = 'Start a new dive? The dive you are in is lost.'; };
  $('pm-classic').onclick = leanClassic; $('le-classic').onclick = leanClassic; $('le-again').onclick = () => leanStart(false);
  syncShips(); locks();
}
const syncShips = () => { for (const b of document.querySelectorAll('[data-ship]')) b.classList.toggle('on', b.dataset.ship === ship()); };
function leanClassic() { location.href = location.pathname + '?classic=1'; }
function leanBoot() {
  leanInit();
  const sv = loadLean();
  if (sv) { S.run = sv; leanEnter(); } else leanStart(false);
}
function leanStart() {
  leanInit();
  const seed = Number(Q.get('seed') || ((Math.random() * 1e6) | 0));
  S.run = newLeanRun(seed, 1, ship(), null, best() < 3); // the first dives are gentler (Cadet help fades out by depth 3)
  save(); leanEnter();
}
function leanEnter() {
  const r = S.run; r.branchAsked = true; // no pop-up: the strip above Merge picks the branch
  $('toast').className = ''; $('branch-ask').hidden = true;
  if (r.phase === 'map') chooseNode(r, `d${r.jump + 1}`);
  if (r.phase === 'duel') { save(); A.startDuel(); S.ui.odAt = 0; const say = $('lean-say'); say.textContent = ''; }
  else if (r.phase === 'hangar') { renderHangar(); setMode('leanhangar'); }
  else if (r.phase === 'lost') { renderEnd(); setMode('leanend'); }
}
function leanDuelEnd() {
  const n = currentNode(S.run), won = S.sim.phase === 'won', run = S.run;
  finishLean(run, S.sim);
  if (run.phase === 'lost') { const b = best(); run.score = n.col; run.newBest = n.col > b; if (n.col > b) kv.set(BEST, String(n.col)); }
  save();
  const el = $('lean-say'); el.textContent = won ? (n.boss ? 'Brood Heart destroyed' : `Depth ${n.col} cleared`) : 'Mothership lost';
  el.className = 'big ' + (won ? 'won' : 'lost'); el.style.left = '50%'; el.style.top = '40%'; S.ui.banner = true;
  setTimeout(() => { el.className = ''; el.textContent = ''; if (S.run === run) leanEnter(); }, 1300);
}
function leanAgain() { S.leanEndAt = 0; leanStart(); }

// ---------- the screens between sectors ----------
function renderHangar() {
  const r = S.run, n = r.jump + 1, boss = isBossDepth(r.jump);
  $('lh-sub').textContent = boss ? 'The Brood Heart is destroyed' : `Depth ${r.jump} cleared`;
  $('lh-title').textContent = 'Pick one';
  $('lh-fleet').innerHTML = fleetPicture(r.fleet, motherOf(r).look);
  $('lh-cards').innerHTML = r.offer.map((id, i) => cardButton(r, id, i)).join('');
  for (const b of document.querySelectorAll('#lh-cards [data-r]')) b.onclick = () => pick(+b.dataset.r);
  for (const l of document.querySelectorAll('#lh-cards .lock')) l.remove();
  $('lh-next').textContent = isBossDepth(n) ? `Next: depth ${n} · the Brood Heart` : `Next: depth ${n}`;
}
function pick(i) { if (!pickCard(S.run, i)) return; sfx.play('card'); leanNext(S.run); save(); leanEnter(); }
function renderEnd() {
  const r = S.run, s = r.stats, b = best();
  $('le-sub').textContent = r.newBest ? 'New best depth' : 'Signal lost';
  $('le-title').textContent = `You fell at depth ${r.score || r.jump + 1}`;
  $('le-fleet').innerHTML = fleetPicture(r.fleet, motherOf(r).look);
  $('le-stats').innerHTML = [['Best depth', b, b, ''], ['Sectors won', s.duels, s.duels, ''], ['Run time', A.fmt(s.time), s.time, 'time']].map(([k, v, n, f]) => `<div><span>${k}</span><b data-n="${+n || 0}" data-fmt="${f}">${v}</b></div>`).join('');
  countUp($('le-stats'));
  $('le-tip').textContent = endTip(r);
}
// one line on why, and what helps next time (round 3: the end screen gave no cause)
function endTip(r) {
  const d = r.score || r.jump + 1, f = COMBAT_KINDS.reduce((a, k) => a + (r.fleet[k] || 0), 0);
  if (isBossDepth(d)) return 'The Brood Heart outlasted you. Tip: save Overdrive for its last stand, and hit the spines while its shield is up.';
  if (f <= 3) return 'The swarms wore your fleet down. Tip: Recall the fleet when a swarm comes, then send it back together.';
  return 'The hive broke through to your mothership. Tip: keep a few ships home (Recall) when the swarm timer is low.';
}

// ---------- the bar and the first minute ----------
// A returning player has every button from the start. A new one gets one at a time: Fighter, then Merge (two fighters), Overdrive (first swarm), Recall (a while later).
function leanHud(m) {
  const sim = S.sim, T = S.leanTut, all = T.size >= STEPS.length;
  if (!all) {
    const can = { fighter: () => sim.t >= 3, merge: () => mergeOptions(sim).length > 0, od: () => m.waves >= 1 || m.overdrive >= 100, recall: () => sim.t - (S.ui.odAt || 0) > 15 };
    for (const id of STEPS) {
      if (T.has(id)) continue;
      if (can[id]()) { T.add(id); kv.set(TUT, JSON.stringify([...T])); S.ui['new' + id] = S.wall; sfx.play('card'); if (id === 'od') S.ui.odAt = sim.t; }
      break; // one at a time
    }
  }
  locks(all);
  $('b-fighter').classList.toggle('hot', !all && T.has('fighter') && !T.has('merge') && sim.player.stats.built === 0);
  say(m, all);
}
// which of the four buttons show (a new one pulses for 4 s)
function locks(all = S.leanTut.size >= STEPS.length) {
  const T = S.leanTut;
  for (const id of STEPS) { const b = $(BTN[id]), on = all || T.has(id); b.dataset.lock = on ? '' : '1'; b.classList.toggle('new', !all && on && S.ui && S.wall - (S.ui['new' + id] || -9) < 4.2); }
  document.body.classList.toggle('lean-nomerge', !(all || T.has('merge')));
}
function say(m, all) {
  const el = $('lean-say'), sim = S.sim, T = S.leanTut; let txt = '', at = null;
  if (S.ui.banner) return; // the big line at the end of a sector stays
  const core = sim.units.find(u => u.kind === 'core');
  if (!all && sim.phase === 'play') {
    if (!S.ui.orders) { txt = 'Tap the hive'; at = core && { x: core.x - 60, y: core.y - 56 }; if (core && R.toScreen(core.x, core.y).x > innerWidth) { at = 'edge'; txt = 'Tap the arrow'; } }
    else if (T.has('fighter') && !T.has('merge') && sim.player.stats.built === 0) { txt = 'Build a fighter'; at = 'bar'; }
    else if (T.has('merge') && !sim.player.stats.merged && !T.has('od')) { txt = 'Merge your fighters'; at = 'bar'; }
    else if (T.has('od') && !S.ui.overdrives && m.overdrive >= 100 && m.odLeft <= 0) { txt = 'Swarm! Overdrive'; at = 'bar'; }
  }
  if (!txt && sim.phase === 'play' && m.nextWave <= 6 && !m.boss && (all || T.has('recall'))) { // round 2: the fleet is out and a swarm comes: a real reason for Recall
    const mo = sim.units.find(u => u.kind === 'mother'), out = sim.units.filter(u => u.side === 0 && u.kind !== 'miner' && u.kind !== 'mother' && mo && u.x - mo.x > 220).length;
    if (out >= 3) { txt = 'Swarm coming: Recall?'; at = 'bar'; }
  }
  if (el.textContent !== txt) el.textContent = txt;
  if (!txt) return;
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  if (at === 'bar') { const br = $('b-branch'), r = (br && br.offsetWidth ? br : $('lean-bar')).getBoundingClientRect(); el.style.left = Math.round(innerWidth / 2 / z) + 'px'; el.style.top = Math.round((r.top - 30) / z) + 'px'; }
  else if (at === 'edge') { const p = R.toScreen(0, core.y); el.style.left = Math.round(innerWidth * 0.66 / z) + 'px'; el.style.top = Math.round((p.y - 44) / z) + 'px'; }
  else if (at) { const p = R.toScreen(at.x, at.y); el.style.left = Math.round(p.x / z) + 'px'; el.style.top = Math.round(p.y / z) + 'px'; }
}
// Recall: the whole fleet flies home to the mothership (the miners flee a swarm by themselves)
function leanRecall() { const mo = S.sim.units.find(u => u.kind === 'mother'); return mo ? A.act({ type: 'order', x: Math.round(mo.x + 40), y: Math.round(mo.y) }) : false; }
const leanName = () => `Depth ${S.run.jump + (S.ui && S.ui.banner && S.run.phase !== 'lost' ? 0 : 1)} · ${S.sim.level.name}${best() ? ' · best ' + best() : ''}`;
const leanInfo = () => S.run && S.run.lean ? { depth: S.run.jump + 1, phase: S.run.phase, best: best(), boss: !!S.sim && !!S.sim.level.boss, tut: [...S.leanTut], fleet: { ...S.run.fleet }, cards: [...S.run.cards], score: S.run.score || 0, offer: [...(S.run.offer || [])] } : null;
Object.assign(A, { leanPick: pick, leanBoot, leanStart, leanAgain, leanEnter, leanDuelEnd, leanHud, leanRecall, leanName, leanInfo, leanClassic });
