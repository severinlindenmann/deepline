// Shell core: page helpers, renderer and sound, pilot, screens (setMode), starting a duel, saving.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { addCodex } from '../sim/branch.js';
import { S, A } from './state.js';
import { createDuel } from '../sim/duel.js';
import { HEAT, MUTATORS, EASY } from '../sim/data.js';
import { newPilot, migratePilot, rankOf, nextRank, heatAvailable, easyAvailable, xpFactor } from '../sim/pilot.js';
import { migrateRun } from '../sim/run.js';
import { makeAudio } from '../audio.js';
import { kv } from '../kv.js';
import { smartBot, passiveBot, rushBot, idleBot, boostBot } from '../sim/bot.js';
import { makeRenderer } from '../render/renderer.js';
import { makeFx } from '../render/fx.js';
import { cap } from '../ui/keys.js';
export const Q = new URLSearchParams(location.search);
export const $ = (id) => document.getElementById(id);
// Change the page only when the text really changed (rewriting the HUD 12 times a second made it flicker).
export const put = (id, html, prop = 'innerHTML') => { const el = $(id); if (el && el[prop] !== String(html)) el[prop] = html; };
export const BOTS = { smart: smartBot, passive: passiveBot, rush: rushBot, idle: idleBot, boost: boostBot };
export const screen = $('screen');
export const R = makeRenderer(screen);
export const sfx = makeAudio();

S.hold = Q.get('hold') === '1';
S.sim = undefined; S.fx = undefined; S.ui = undefined; S.bot = null; S.mode = 'title'; S.acc = 0; S.freeze = 0; S.last = 0; S.wall = 0; S.speed = 1;
export const perf = { frames: 0, ms: 0, worst: 0, sim: 0, hud: 0, draw: 0, log: [] }; // log: per frame [gap, work, sim, hud, draw] ms, when window.__dlPerfLog is on

S.run = null;
const SAVE = 'deepline.save';
// Pilot rank across runs (PER-298): xp is kept in its own key, so it survives a lost or won run.
const PILOT = 'deepline.pilot';
S.pilot = newPilot(); S.heatSel = 0; S.mutSel = ''; S.easySel = false;
export function loadPilot() { try { S.pilot = migratePilot(JSON.parse(kv.get(PILOT) || 'null')); } catch (e) { S.pilot = newPilot(); } }
export function savePilot() { try { kv.set(PILOT, JSON.stringify(S.pilot)); } catch (e) { /* private mode */ } }
export function pilotHtml() {
  const r = rankOf(S.pilot.xp), nx = nextRank(S.pilot.xp);
  put('pilot-rank', r.name, 'textContent');
  put('pilot-xp', nx ? `${S.pilot.xp} / ${nx.xp} xp` : `${S.pilot.xp} xp · top rank`, 'textContent');
  $('pilot-bar').style.width = (nx ? (S.pilot.xp - r.xp) / (nx.xp - r.xp) * 100 : 100) + '%';
  put('pilot-next', nx ? `Next: ${nx.name} unlocks ${nx.unlock.charAt(0).toLowerCase() + nx.unlock.slice(1)}` : 'You have unlocked everything. Rank never makes the ship stronger, only gives more ways to play.', 'textContent');
  put('pf-open', (S.pilot.cores ? `Pilot file: ${S.pilot.cores} data cores to spend` : 'Pilot file: ranks, lab, codex') + ` <kbd data-kbd="pfile">${cap('pfile')}</kbd>`);
  const avail = heatAvailable(S.pilot, HEAT.length); if (S.heatSel > avail) S.heatSel = avail;
  const h = $('hard'); h.hidden = avail < 1; h.classList.toggle('on', S.heatSel > 0);
  h.textContent = S.heatSel > 0 ? `${HEAT[S.heatSel].name}: ${HEAT[S.heatSel].text} Pilot xp x${xpFactor({ heat: S.heatSel, mutator: S.mutSel })}.` : `Harder run: off (${avail} step${avail === 1 ? '' : 's'} open)`;
  const ez = $('easy'); ez.hidden = !easyAvailable(S.pilot) || S.heatSel > 0; if (ez.hidden) S.easySel = false; // PER-411 D
  ez.classList.toggle('on', S.easySel); ez.textContent = S.easySel ? `${EASY.name}: ${EASY.text}` : 'Easy: off (a gentler hive, offered after a lost run)';
  const mu = $('mut'); mu.hidden = S.heatSel < 1; if (S.heatSel < 1) S.mutSel = '';
  mu.classList.toggle('on', !!S.mutSel); mu.textContent = S.mutSel ? `Handicap: ${MUTATORS[S.mutSel].name}. ${MUTATORS[S.mutSel].text}` : 'Handicap: none (pick one for more xp)';
}
// A dev run (dev mode) is never saved over the real run.
// Phones have no keys: the tutorial says Tap instead of Press (PER-302).
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export function save() { if (!S.run || S.run.dev) return; if (S.run.found && addCodex(S.pilot, S.run.found).length) savePilot(); /* PER-322: found evolutions go into the pilot's codex */ try { const key = S.run.lean ? 'deepline.lean' : SAVE; if (S.run.phase === 'won' || S.run.phase === 'lost') kv.remove(key); else kv.set(key, JSON.stringify(S.run)); } catch (e) { /* private mode */ } }
export function loadSave() { try { const r = JSON.parse(kv.get(SAVE) || 'null'); return migrateRun(r); } catch (e) { return null; } }

// A duel from the title screen demo (plain level 1) or from the run (level object, fleet and cards).
export function newGame(seed, withBot, setup) {
  S.sim = setup ? createDuel(setup.level, setup.seed, setup.opts) : createDuel(1, seed); S.fx = makeFx();
  S.ui = { done: new Set(), seen: new Set(), orders: 0, overdrives: 0, waveClearedAt: 0, waveSeen: 0, lastHud: 0, shownObjective: '', ended: false };
  S.bot = withBot ? (BOTS[withBot] || smartBot)() : null;
  S.acc = 0;
}

export function setMode(m) {
  if (m !== 'play' && m !== 'versus') A.ovHide();
  { const h = A.closeHint && S.ui && S.ui.hintOpen; if (h && (h === 'map' ? m !== 'map' : m !== 'play' && m !== 'paused')) A.closeHint(); } // PER-358: a hint goes with its screen
  S.mode = m; document.body.dataset.mode = m === 'versus' ? 'play' : m; document.body.classList.toggle('vs', m === 'versus');
  if (m !== 'play' && m !== 'paused') sfx.setMood('calm');
  for (const el of document.querySelectorAll('[data-screen]')) el.hidden = el.dataset.screen !== m;
  if (m === 'map' && A.firstHint) { try { A.firstHint(['map']); } catch (e) { /* a hint must never stop the map */ } }
}

