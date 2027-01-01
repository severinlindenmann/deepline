// In-run overlays (star map G, inventory I), key caps on buttons, stance buttons.
// Part of the game shell, split out of main.js (PER-347): shared state is S, functions other parts call are in A (src/shell/state.js).
import { S, A } from './state.js';
import { summary } from '../sim/duel.js';
import { ORDER, orderOf } from '../ui/orders.js';
import { drawRoutes } from '../ui/look.js';
import { mapHtml, inventoryHtml, hangarCarry, versusMapHtml, helpHtml } from '../ui/overlays.js';
import { hangarUpgrade, hangarRemove, hangarSell, hangarSellShip, hangarBuyShip, hangarHire, hangarBuild, buyCrystal, moduleBlocked, partCost, slotsFree } from '../sim/run.js';
import { cap } from '../ui/keys.js';
import { $, put, sfx, save } from './core.js';
// ---------- in-run overlays (PER-333): star map G, inventory I ----------
// In a single-player duel they pause the game (the loop skips its steps), in a live duel only the map opens and time runs on.
const ovCan = (which) => which === 'help' || (S.mode === 'play' && !!S.run) || (S.mode === 'versus' && which === 'map') || (S.mode === 'hangar' && which === 'inv' && !!S.run); // PER-406: the shop opens in the hangar too
function ovRender() {
  if (!S.ui.ov) return;
  let html;
  if (S.ui.ov === 'help') html = helpHtml();
  else if (S.mode === 'versus') html = versusMapHtml(S.vs.summary(), S.vs.st, S.vs.view().units, 0);
  else if (S.ui.ov === 'map') { html = mapHtml(S.run, S.sim).replace('<div class="ov-grid map">', '<section class="ov-sec ov-galaxy"><h3>Galaxy map <small>the same map you choose from; you are in the bright column</small></h3><div id="ov-map-slot"></div></section><div class="ov-grid map">'); }
  else if (S.mode === 'hangar') html = inventoryHtml(S.run, null, hangarCarry(S.run), { hangar: true, swap: S.swap || '', names: A.NAMES });
  else html = inventoryHtml(S.run, S.sim, summary(S.sim));
  const body = $('ov-body'), keep = $('ov').querySelector('.ov-card').scrollTop;
  mapHome();
  body.innerHTML = html; $('ov').querySelector('.ov-card').scrollTop = keep;
  if ($('ov-map-slot')) galaxyIn($('ov-map-slot'));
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
// F2 (PER-391): the star map in a duel shows the real galaxy map of the map screen, read-only. The #map element itself moves into
// the overlay (one map, one look) and goes back to the map screen when the overlay closes or shows something else.
const MAP_HOME = { parent: null, next: null };
function galaxyIn(slot) {
  const m = $('map');
  if (!MAP_HOME.parent) { MAP_HOME.parent = m.parentNode; MAP_HOME.next = m.nextSibling; }
  A.renderMap();
  for (const b of m.querySelectorAll('[data-node]')) { b.disabled = true; b.onclick = null; const k = b.querySelector('kbd'); if (k) k.remove(); }
  m.classList.add('ro'); slot.appendChild(m);
  requestAnimationFrame(() => { drawRoutes(m); const cur = m.querySelector('.mcol.now'); if (cur && m.scrollWidth > m.clientWidth) m.scrollLeft = Math.max(0, cur.offsetLeft - 40); });
}
function mapHome() {
  const m = $('map');
  if (!m || !MAP_HOME.parent || m.parentNode === MAP_HOME.parent) return;
  m.classList.remove('ro'); MAP_HOME.parent.insertBefore(m, MAP_HOME.next);
  const sh = document.getElementById('node-sheet'); if (sh) sh.hidden = true;
}
function ovHide() { if (typeof S.ui === 'undefined' || !S.ui) return; mapHome(); S.ui.ov = ''; const el = $('ov'); if (el) el.hidden = true; $('b-map').classList.remove('on'); $('b-inv').classList.remove('on'); }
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
$('b-map').onclick = () => ovToggle('map'); $('b-inv').onclick = () => ovToggle('inv'); $('hg-shop').onclick = () => ovToggle('inv'); $('ov-x').onclick = ovHide;
$('ov').addEventListener('pointerdown', (e) => { if (e.target === $('ov')) ovHide(); });
$('ov-body').addEventListener('click', (e) => { const b = e.target.closest('[data-field]'); if (b && !b.disabled) ovBuy(b.dataset.field); const sh = e.target.closest('[data-shop]'); if (sh && !sh.disabled) shopAct(sh.dataset.shop, sh); });

// The shop in the hangar (PER-406): the same sim calls as the hangar screen, then both redraw and the run is saved.
function shopAct(what, el) {
  if (S.mode !== 'hangar' || !S.run) return false;
  const [verb, id] = what.split(':'), r = S.run;
  let ok = false, sound = 'upgrade';
  if (verb === 'fit') {
    if (moduleBlocked(r, id) || (partCost(r, id) ?? 1e9) > r.ore) ok = false;
    else if (slotsFree(r) < 1) { S.swap = S.swap === id ? '' : id; ovRender(); return true; }
    else ok = hangarUpgrade(r, id);
  } else if (verb === 'replace') ok = !!S.swap && hangarUpgrade(r, S.swap, id);
  else if (verb === 'take') { ok = hangarRemove(r, id); sound = 'formation'; }
  else if (verb === 'sell') ok = hangarSell(r);
  else if (verb === 'sellship') ok = hangarSellShip(r, id);
  else if (verb === 'ship') ok = hangarBuyShip(r, id);
  else if (verb === 'hire') ok = hangarHire(r);
  else if (verb === 'build') { ok = hangarBuild(r); sound = 'launch'; }
  else if (verb === 'crystal') ok = buyCrystal(r);
  if (!ok) { sfx.play('nope'); A.nudge(null, el); return false; }
  if (verb === 'fit' || verb === 'replace') S.swap = '';
  sfx.play(sound); A.hangarRefresh(); if (A.renderRewards) A.renderRewards(); save(); ovRender(); return true;
}

// Order buttons and the name on the bar (F11, PER-391; was stances PER-346).
function paintOrder(formation, stance) {
  const id = orderOf(formation, stance), o = ORDER[id];
  for (const b of document.querySelectorAll('[data-order]')) b.classList.toggle('on', b.dataset.order === id);
  put('stance-now', o.name, 'textContent'); put('fm-text', o.text, 'textContent');
}

Object.assign(A, { ovRender, fillCaps, touchQ, syncTouch, ovHide, ovToggle, ovBuy, shopAct, paintOrder });
