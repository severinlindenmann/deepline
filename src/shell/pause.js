// Pause menu (PER-350): resume, restart, menu, volumes, speed, autopilot, keys.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { command } from '../sim/duel.js';
import { totalJumps } from '../sim/run.js';
import { kv } from '../kv.js';
import { cap, is } from '../ui/keys.js';
import { $, put, sfx, save, loadSave, newGame, setMode } from './core.js';
// ---------- pause menu (PER-350) ----------
// Single-player: pauses the game (mode 'paused', the loop skips its steps). Live duel: time cannot stop, so the same menu
// opens as settings only (sound, music, keys) and the duel runs on behind it.
const SPEEDS = [0.5, 1, 2, 3];
function pmOpen() { return !$('pausescr').hidden; }
function pmSync() {
  const vsm = S.mode === 'versus', menuMode = !!$('pausescr') && pmOpen();
  put('pm-title', vsm ? 'Settings' : 'Paused', 'textContent');
  put('pm-note', vsm ? 'The live duel runs on. You cannot pause it.' : S.run && S.run.dev ? 'Dev run: not saved.' : '', 'textContent');
  $('pm-run').hidden = vsm; $('pm-speed-line').hidden = vsm; $('pm-auto-line').hidden = vsm; if (vsm) $('pm-confirm').hidden = true;
  put('resume', (vsm ? 'Back to the duel' : 'Resume') + ' <kbd data-kbd="pause"></kbd>');
  $('pm-sfx').value = Math.round(sfx.sfxVol * 100); $('pm-mus').value = Math.round(sfx.musicVol * 100);
  put('pm-sfx-n', Math.round(sfx.sfxVol * 100) + '%', 'textContent'); put('pm-mus-n', Math.round(sfx.musicVol * 100) + '%', 'textContent');
  put('pm-snd', (sfx.on ? 'Sound on' : 'Sound muted') + ' <kbd data-kbd="sound"></kbd>'); $('pm-snd').classList.toggle('off', !sfx.on);
  put('pm-music', (sfx.music ? 'Music on' : 'Music off') + ' <kbd data-kbd="music"></kbd>'); $('pm-music').classList.toggle('off', !sfx.music);
  for (const b of document.querySelectorAll('[data-speed]')) b.classList.toggle('on', Number(b.dataset.speed) === S.speed);
  const on = !vsm && S.sim && Object.values(S.sim.player.auto).some(Boolean);
  put('pm-auto', (on ? 'Autopilot ON' : 'Autopilot off') + ' <kbd data-kbd="auto"></kbd>'); $('pm-auto').classList.toggle('hot', !!on);
  const tag = $('speedtag'); tag.textContent = S.speed + 'x speed'; tag.classList.toggle('show', S.speed !== 1);
  A.fillCaps();
}
function pmConfirm(kind) {
  const el = $('pm-confirm'); el.hidden = !kind; el.dataset.kind = kind || '';
  put('pm-ask', kind === 'restart' ? 'Restart this sector from the start? Progress in this fight is lost.' : kind === 'menu' ? 'Back to the menu? The run stays saved; this fight starts again when you continue.' : '', 'textContent');
  if (kind) $('pm-yes').focus();
}
function pauseOpen() {
  if (S.mode === 'versus') { $('pausescr').hidden = false; pmSync(); $('resume').focus(); return; }
  if (S.mode !== 'play') return;
  setMode('paused'); pmConfirm(''); pmSync(); $('resume').focus();
}
function pauseClose() {
  pmConfirm('');
  if (S.mode === 'versus') { $('pausescr').hidden = true; return; }
  if (S.mode === 'paused') setMode('play');
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
}
function pauseToggle() {
  if (S.mode !== 'play' && S.mode !== 'paused' && S.mode !== 'versus') return;
  if (pmOpen()) { if (!$('pm-confirm').hidden) { pmConfirm(''); return; } pauseClose(); } else pauseOpen();
}
$('resume').onclick = pauseClose; $('b-pause').onclick = pauseToggle;
$('pm-restart').onclick = () => pmConfirm('restart'); $('pm-menu').onclick = () => pmConfirm('menu'); $('pm-no').onclick = () => pmConfirm('');
$('pm-yes').onclick = () => {
  const kind = $('pm-confirm').dataset.kind; pmConfirm('');
  if (kind === 'restart' && S.run) { setMode('play'); A.startDuel(); A.toast('Sector restarted'); }
  else if (kind === 'menu') backToMenu();
  else if (kind === 'dive') A.leanAgain();
};
function backToMenu() {
  save();   // the run is saved when each sector starts; a dev run is never saved
  newGame((Math.random() * 1e6) | 0, 'smart'); setMode('title');
  const sv = loadSave(); $('continue').hidden = !sv;
  if (sv) $('continue').innerHTML = `Continue run · jump ${sv.jump + 1} of ${totalJumps()} <kbd data-kbd="cont">${cap('cont')}</kbd>`;
}
$('pm-sfx').oninput = (e) => { sfx.unlock(); sfx.setSfxVol(e.target.value / 100); put('pm-sfx-n', e.target.value + '%', 'textContent'); };
$('pm-sfx').onchange = (e) => { sfx.play('card'); e.target.blur(); };
$('pm-mus').oninput = (e) => { sfx.unlock(); sfx.setMusicVol(e.target.value / 100); put('pm-mus-n', e.target.value + '%', 'textContent'); };
$('pm-mus').onchange = (e) => e.target.blur();
$('pm-snd').onclick = () => soundToggle(); $('pm-music').onclick = () => musicToggle();
for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => { setSpeed(Number(b.dataset.speed)); };
function setSpeed(x) { S.speed = SPEEDS.includes(x) ? x : 1; kv.set('deepline.speed', String(S.speed)); if (pmOpen()) pmSync(); else put('speedtag', S.speed + 'x speed', 'textContent'), $('speedtag').classList.toggle('show', S.speed !== 1); }
$('pm-auto').onclick = () => { if (S.sim && command(S.sim, { type: 'auto', key: 'all' })) { sfx.play('card'); } pmSync(); };
$('pm-keys').onclick = () => A.ovToggle('help');
for (const b of document.querySelectorAll('.b-sound:not(.b-music):not(.b-style):not(#b-help-top)')) b.onclick = soundToggle;
function soundToggle() { sfx.unlock(); const on = sfx.toggle(); syncSound(); if (pmOpen()) pmSync(); A.toast(on ? 'Sound on' : 'Sound off'); }
for (const b of document.querySelectorAll('.b-music')) b.onclick = musicToggle;
for (const b of document.querySelectorAll('[data-mstyle]')) b.onclick = () => { sfx.unlock(); A.toast('Music style: ' + sfx.setMusicStyle(b.dataset.mstyle)); syncSound(); };
for (const b of document.querySelectorAll('[data-sstyle]')) b.onclick = () => { sfx.unlock(); A.toast('Sound style: ' + sfx.setSfxStyle(b.dataset.sstyle)); syncSound(); };
function musicToggle() { sfx.unlock(); const on = sfx.toggleMusic(); syncSound(); if (pmOpen()) pmSync(); A.toast(on ? 'Music on' : 'Music off'); }
function syncSound() {
  for (const b of document.querySelectorAll('[data-mstyle]')) b.classList.toggle('on', b.dataset.mstyle === sfx.musicStyle);
  for (const b of document.querySelectorAll('[data-sstyle]')) b.classList.toggle('on', b.dataset.sstyle === sfx.sfxStyle);
  for (const b of document.querySelectorAll('.b-music')) { b.classList.toggle('muted', !sfx.music); b.title = (sfx.music ? 'Music on (' : 'Music off (') + cap('music') + ')'; } for (const b of document.querySelectorAll('.b-sound:not(.b-music):not(.b-style):not(#b-help-top)')) { b.classList.toggle('muted', !sfx.on); b.title = (sfx.on ? 'Sound on (' : 'Sound off (') + cap('sound') + ')'; } }

// PER-366: keys for the pause menu buttons (restart, menu, yes, speed); Esc already backs out of the question or closes.
function pauseKey(k, e) {
  const ask = !$('pm-confirm').hidden, vis = (id) => { const b = $(id); return b && !b.closest('[hidden]') && b.offsetWidth > 0; };
  if (ask && is('yes', k)) { e.preventDefault(); $('pm-yes').click(); return; }
  if (ask) return;
  if (is('restart', k) && vis('pm-restart')) $('pm-restart').click();
  else if (is('tomenu', k) && vis('pm-menu')) $('pm-menu').click();
  else if (is('speed', k) && vis('pm-speed')) setSpeed(SPEEDS[(SPEEDS.indexOf(S.speed) + 1) % SPEEDS.length]);
}
Object.assign(A, { pmOpen, pauseKey, pauseToggle, soundToggle, musicToggle, syncSound });
