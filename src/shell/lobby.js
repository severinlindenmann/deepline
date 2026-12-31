// Live 1v1 duel shell (PER-309): lobby -> versus -> vsend; the lockstep itself is src/ui/versus.js.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { UNITS, OVERDRIVE, FORMATIONS, STANCES } from '../sim/data.js';
import { rankOf } from '../sim/pilot.js';
import { makeFx } from '../render/fx.js';
import { duelApi, makeLockstep } from '../ui/versus.js';
import { toGame, mergeOptions as vsMergeOptions } from '../sim/versus.js';
import { $, put, sfx, setMode } from './core.js';
import { capNote } from '../ui/keys.js';
// ---------- live 1v1 duel (PER-309): lobby -> versus -> vsend ----------
// Only in the released app (it has the relay api/duel/*). The duel itself runs in src/ui/versus.js (lockstep) and src/sim/versus.js.
S.vs = null; S.vsEndAt = 0; S.vsListT = 0; S.vsOk = false;
const vsName = () => rankOf(S.pilot.xp).name;
function lobby() {
  if (S.vs) { S.vs.close(); S.vs = null; }
  $('vs-open-box').hidden = false; $('vs-wait-box').hidden = true; $('vs-note').textContent = 'Open a duel and wait, or join a pilot who is waiting. Both motherships start the same; destroy the rival\'s.';
  setMode('lobby'); vsList();
}
async function vsList() {
  S.vsListT = S.wall;
  const open = await duelApi.list();
  if (S.mode !== 'lobby' || S.vs) return;
  put('vs-list', open.length ? open.map(r => `<button class="vs-row" data-room="${r.room}"><b>${r.name}</b><small>waiting ${r.age < 60 ? r.age + ' s' : Math.floor(r.age / 60) + ' min'}</small><span>Join</span></button>`).join('') : '<div class="none">Nobody is waiting yet. Open a duel, then a rival can join it.</div>');
  for (const b of document.querySelectorAll('[data-room]')) b.onclick = () => vsJoin(b.dataset.room);
}
async function vsOpen() {
  const seat = await duelApi.open(vsName());
  if (seat.error) { A.toast(seat.error, 'warn'); return; }
  S.vs = makeLockstep(seat);
  $('vs-room').textContent = seat.room; $('vs-open-box').hidden = true; $('vs-wait-box').hidden = false;
}
async function vsJoin(room) {
  const seat = await duelApi.join(room, vsName());
  if (seat.error) { $('vs-note').textContent = 'That duel is gone or has started. Pick another one, or open your own.'; vsList(); return; }
  S.vs = makeLockstep(seat); vsStart();
}
function vsStart() {
  S.fx = makeFx(); S.vsEndAt = 0; S.ui = { ...(S.ui || {}), ended: false, lastHud: 0, shownObjective: '', vsSeen: {} };
  setMode('versus'); sfx.play('jump'); A.toast(`Live duel against ${S.vs.st.rival || 'your rival'}. Destroy the rival mothership.`);
}
function vsAct(c) {
  if (c.type === 'order') c = { ...c, x: toGame(c.x, S.vs.me) };
  const m = S.vs.summary();
  const fail = (c.type === 'build' && m.ore < UNITS[c.kind].cost) || (c.type === 'merge' && !vsMergeOptions(S.vs.s, S.vs.me).length) || (c.type === 'overdrive' && (m.overdrive < OVERDRIVE.max || m.odLeft > 0));
  if (fail) { sfx.play('nope'); A.nudge(c.type === 'build' ? (c.kind === 'miner' ? 'b-miner' : 'b-fighter') : c.type === 'merge' ? 'b-merge' : 'b-od'); return false; }
  S.vs.cmd(c);
  if (c.type === 'auto') A.toast(Object.values(m.auto).every(Boolean) ? 'Autopilot OFF' : 'Autopilot ON');
  if (c.type === 'formation') A.toast(`${FORMATIONS[c.key].name}: ${FORMATIONS[c.key].text}`);
  if (c.type === 'stance') A.toast(`${STANCES[c.key].name}: ${STANCES[c.key].text}`);
  return true;
}
function vsHud() {
  if (S.wall - S.ui.lastHud < 0.08) return;
  S.ui.lastHud = S.wall;
  const m = S.vs.summary(), st = S.vs.st;
  put('ore', m.ore, 'textContent'); put('ore-flow', '', 'textContent'); put('crystal', m.crystal, 'textContent');
  put('fl-n-fighter', m.fighters, 'textContent'); put('fl-n-heavy', m.heavies, 'textContent'); put('fl-n-elite', m.elites, 'textContent'); put('miners', m.miners, 'textContent');
  $('mother-bar').style.width = m.motherHp / m.motherMax * 100 + '%'; put('mother-n', Math.round(m.motherHp / m.motherMax * 100) + ' %', 'textContent'); put('obj-name', 'Live duel', 'textContent');
  $('core-bar').style.width = m.rivalHp / m.rivalMax * 100 + '%';
  put('core-label', `Rival · ${st.rival || 'pilot'} · fleet power ${m.rivalPower}`, 'textContent');
  const net = st.gone ? 'rival signal lost' : st.stalled > 0.5 ? 'waiting for the rival signal' : `link ${st.ping} ms`;
  put('wave', m.sudden ? `Sudden death: both hulls burn · ${net}` : `Sudden death in ${m.suddenIn} s · ${net}`, 'textContent');
  $('wave').classList.toggle('hot', m.sudden || st.stalled > 0.5);
  sfx.setMood(m.power + m.rivalPower > 0 ? 'fight' : 'play');
  put('recall-what', m.recall ? 'Miners to work' : 'Recall miners', 'textContent'); put('recall-sub', m.recall ? 'miners are home' : 'home, repair field', 'textContent');
  $('b-recall').classList.toggle('active', m.recall);
  for (const b of document.querySelectorAll('[data-auto]')) b.classList.toggle('on', !!m.auto[b.dataset.auto]);
  A.autoState(m);
  $('b-fighter').classList.toggle('off', m.ore < UNITS.fighter.cost); $('b-miner').classList.toggle('off', m.ore < UNITS.miner.cost);
  const mo = vsMergeOptions(S.vs.s, S.vs.me);
  $('b-merge').classList.toggle('off', !mo.length);
  put('merge-what', mo.length ? (mo[mo.length - 1].to === 'elite' ? 'to Mk III, 1 crystal' : 'to Mk II') : 'need 2 alike', 'textContent');
  if ($('b-branch') && $('b-branch').firstChild) { $('b-branch').innerHTML = ''; if (S.ui) S.ui.branchKey = ''; } // PER-322: the live 1v1 has no branches
  const odPct = m.odLeft > 0 ? m.odLeft / m.odTotal * 100 : m.overdrive;
  $('od-ring').style.setProperty('--p', Math.round(odPct));
  put('od-sub', m.odLeft > 0 ? `${m.odLeft.toFixed(0)} s left` : m.overdrive >= 100 ? 'ready: 2x fire' : 'charging, or kills', 'textContent');
  $('b-od').classList.toggle('ready', m.overdrive >= 100 && m.odLeft <= 0); $('b-od').classList.toggle('active', m.odLeft > 0); $('b-od').classList.toggle('off', m.overdrive < 100 && m.odLeft <= 0);
  for (const b of document.querySelectorAll('[data-form]')) b.classList.toggle('on', b.dataset.form === m.formation);
  put('fm-text', FORMATIONS[m.formation].text, 'textContent');
  A.paintStance(m.stance);
  const box = $('queue'), kinds = m.queue.join(',');
  if (box.dataset.k !== kinds) { box.dataset.k = kinds; box.innerHTML = m.queue.map(k => `<i class="${k}"></i>`).join(''); }
  const html = m.power < 4 ? `Build fighters and merge them. Autopilot${capNote('auto')} builds, merges and attacks for you.` : `Click the rival mothership to send the fleet. Recall${capNote('recall')} pulls your miners home when ships come.`;
  if (html !== S.ui.shownObjective) { S.ui.shownObjective = html; $('obj-text').innerHTML = html; }
  put('obj-list', '');
  put('clock', A.fmt(m.t), 'textContent');
}
function vsEnd() {
  const m = S.vs.summary(), st = S.vs.st, won = m.winner === S.vs.me, draw = m.winner === 2;
  const panel = document.querySelector('[data-screen=vsend]');
  panel.classList.toggle('won', won);
  put('vs-end-title', st.gone && m.phase === 'play' ? 'Rival left' : draw ? 'Draw' : won ? 'Victory' : 'Defeat', 'textContent');
  put('vs-end-sub', `Live duel against ${st.rival || 'a rival'} · ${A.fmt(m.t)}`, 'textContent');
  put('vs-end-stats', [['Built', m.stats.built], ['Merges', m.stats.merged], ['Kills', m.stats.kills], ['Ships lost', m.stats.lost], ['Ore mined', m.stats.ore]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join(''));
  vsCheck();
  if (S.mode !== 'vsend') { setMode('vsend'); sfx.play(won ? 'won' : 'lost'); }
}
function vsCheck() {
  const st = S.vs.st, el = $('vs-check');
  const text = st.agree === true ? `Same result in both browsers · fingerprint ${st.endHash}` : st.agree === false ? 'The two browsers disagree about the result. The duel does not count.' : st.desync !== null && st.desync !== undefined ? 'The two browsers got out of step. The duel does not count.' : st.gone ? 'Your rival left before the result was checked.' : 'Checking the result with your rival';
  put('vs-check', text, 'textContent');
  el.className = 'vs-check ' + (st.agree === true ? 'ok' : st.agree === false || (st.desync !== null && st.desync !== undefined) ? 'bad' : '');
}

Object.assign(A, { lobby, vsList, vsOpen, vsJoin, vsStart, vsAct, vsHud, vsEnd, vsCheck });
