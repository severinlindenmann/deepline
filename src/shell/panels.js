// In-run overlays (star map G, inventory I), key caps on buttons, stance buttons.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { summary } from '../sim/duel.js';
import { stanceSvg } from '../render/stanceicons.js';
import { STANCES } from '../sim/data.js';
import { mapHtml, inventoryHtml, versusMapHtml, helpHtml } from '../ui/overlays.js';
import { cap } from '../ui/keys.js';
import { $, put, sfx } from './core.js';
// ---------- in-run overlays (PER-333): star map G, inventory I ----------
// In a single-player duel they pause the game (the loop skips its steps), in a live duel only the map opens and time runs on.
const ovCan = (which) => which === 'help' || (S.mode === 'play' && !!S.run) || (S.mode === 'versus' && which === 'map');
function ovRender() {
  if (!S.ui.ov) return;
  let html;
  if (S.ui.ov === 'help') html = helpHtml();
  else if (S.mode === 'versus') html = versusMapHtml(S.vs.summary(), S.vs.st, S.vs.view().units, 0);
  else if (S.ui.ov === 'map') { html = mapHtml(S.run, S.sim); }
  else html = inventoryHtml(S.run, S.sim, summary(S.sim));
  const body = $('ov-body'), keep = $('ov').querySelector('.ov-card').scrollTop;
  body.innerHTML = html; $('ov').querySelector('.ov-card').scrollTop = keep;
  $('ov').dataset.kind = S.ui.ov;
  $('b-map').classList.toggle('on', S.ui.ov === 'map'); $('b-inv').classList.toggle('on', S.ui.ov === 'inv');
  fillCaps();
  S.ui.ovAt = S.wall;
}
// Key caps (PER-345): every <kbd data-kbd="id"> shows the real binding; a touch device has no caps.
function fillCaps() {
  for (const el of document.querySelectorAll('[data-kbd]')) { const t = cap(el.dataset.kbd); if (el.textContent !== t) el.textContent = t; }
  for (const el of document.querySelectorAll('[data-kbd-list]')) { const t = el.dataset.kbdList.split(' ').map(cap).join(''); if (el.textContent !== t) el.textContent = t; }
  for (const b of document.querySelectorAll('.b-music')) b.title = (sfx.music ? 'Music on (' : 'Music off (') + cap('music') + ')';
}
const touchQ = matchMedia('(pointer: coarse)');
S.kbUsed = false;   // a real key press means a keyboard exists, even on a coarse-pointer device
const syncTouch = () => document.body.classList.toggle('touch', touchQ.matches && !S.kbUsed);
function ovHide() { if (typeof S.ui === 'undefined' || !S.ui) return; S.ui.ov = ''; const el = $('ov'); if (el) el.hidden = true; $('b-map').classList.remove('on'); $('b-inv').classList.remove('on'); }
function ovToggle(which) {
  if (S.ui.ov === which) { ovHide(); return true; }
  if (!ovCan(which)) return false;
  S.ui.ov = which; $('ov').hidden = false; ovRender(); sfx.play('card'); return true;
}
function ovBuy(id) {
  if (S.mode !== 'play' || !A.act({ type: 'field', id })) { if (S.mode === 'play') sfx.play('nope'); return false; }
  sfx.play('upgrade'); A.toast('Fitted: ' + id); ovRender(); A.hud(true); return true;
}
$('b-help').onclick = () => ovToggle('help'); $('b-help-top').onclick = () => ovToggle('help');
$('b-map').onclick = () => ovToggle('map'); $('b-inv').onclick = () => ovToggle('inv'); $('ov-x').onclick = ovHide;
$('ov').addEventListener('pointerdown', (e) => { if (e.target === $('ov')) ovHide(); });
$('ov-body').addEventListener('click', (e) => { const b = e.target.closest('[data-field]'); if (b && !b.disabled) ovBuy(b.dataset.field); });

// Stance buttons and the name on the bar (PER-346).
const STANCE_SHORT = { aggressive: 'Attack', protective: 'Follow', defensive: 'Guard' };
function paintStance(key) {
  const b = $('b-stance');
  put('stance-now', STANCES[key].name, 'textContent');
  if (b.dataset.k !== key) { b.dataset.k = key; $('stance-ico').innerHTML = stanceSvg(key); put('stance-lab', STANCE_SHORT[key], 'textContent'); b.classList.toggle('on', key !== 'aggressive'); }
  b.title = STANCES[key].name + ': ' + STANCES[key].text + ' Tap to change the stance.';
}

Object.assign(A, { ovRender, fillCaps, touchQ, syncTouch, ovHide, ovToggle, ovBuy, paintStance });
