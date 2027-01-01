// Card, set, relic, reroll and lock markup for the hangar and the map (PER-323). HTML strings only; the shell wires the clicks.
import { CARD_FAMILIES, CARD_SETS, RELICS, MODULES, MODULE_SLOTS } from '../sim/data.js';
import { cardOf, cardLevel, familyCount, activeSets, rerollCost, canReroll } from '../sim/run.js';
import { cardArt } from './look.js';
import { cap } from './keys.js';

const famName = (f) => (CARD_FAMILIES[f] || {}).name || '';
const relicOf = (id) => RELICS.find(r => r.id === id);
const esc = (t) => String(t).replace(/"/g, '&quot;');

// What taking this card would do to its family: "2nd Laser card: set bonus ..." or '' when nothing new switches on.
function setHint(run, c) {
  if (cardLevel(run.cards, c.id)) return '';
  const n = (familyCount(run.cards)[c.fam] || 0) + 1, st = (CARD_SETS[c.fam] || {})[n];
  return st ? `<em class="set">${n} ${famName(c.fam)}: ${st.text}</em>` : '';
}

// One card of the offer (or the trade post). price: text for the shop line, or ''.
export function cardButton(run, id, i, { shop = false, sold = false, price = '' } = {}) {
  const c = cardOf(id), lv = cardLevel(run.cards, id), up = lv > 0, locked = !shop && run.locked === id;
  const rar = c.rarity.charAt(0).toUpperCase() + c.rarity.slice(1);
  const body = up ? `Level 2: ${c.upText}.` : c.text;
  const lock = shop ? '' : `<i class="lock ${locked ? 'on' : ''}" data-lock="${i}" role="button" title="Keep this card for the next hangar">${locked ? 'Locked' : 'Lock'}</i>`;
  return `<button class="card ${c.rarity} fam-${c.fam} ${sold ? 'sold' : ''} ${up ? 'lvl2' : ''} ${locked ? 'locked' : ''}" data-r="${i}">${cardArt(id)}`
    + `<b>${c.name}${up ? ' <i class="lv">II</i>' : ''}</b><span>${body}${setHint(run, c)}</span>`
    + `<small><i class="fam">${famName(c.fam)}</i> · ${up ? 'Upgrade' : rar}${c.rule ? ' · Rule' : ''}${price ? ' · ' + price : ''}</small>${lock}<kbd>${cap('card' + (i + 1))}</kbd></button>`;
}

// The bar under the cards: reroll for ore and what a lock does.
export function cardBar(run) {
  if (run.shop || !run.offer.length || run.offerPicked) return run.locked && !run.shop ? `<p class="hg-lockline">Locked for the next hangar: <b>${cardOf(run.locked).name}</b></p>` : '';
  const cost = rerollCost(run), ok = canReroll(run);
  return `<button class="act reroll ${ok ? '' : 'off'}" id="hg-reroll"><b>Reroll cards</b><small>${cost} ore · new cards</small></button>`
    + `<p class="hg-lockline ${run.locked ? 'has' : ''}">${run.locked ? `Locked: <b>${cardOf(run.locked).name}</b> comes back first next time.` : 'Lock a card you cannot take now: it comes back first in the next hangar.'}</p>`;
}

// Relics an elite sector offers: take one, or leave both.
export function relicOffer(run) {
  const ro = run.relicOffer || [];
  if (!ro.length) return '';
  return `<div class="relics"><span class="lbl">Relic from the elite guard: take one, or leave both</span>`
    + ro.map((id, i) => { const r = relicOf(id); return `<button class="relic" data-relic="${i}"><b>${r.name}</b><span class="plus">${r.text}</span><span class="minus">${r.cost}</span></button>`; }).join('')
    + `<button class="act relic-skip" data-relic="-1"><b>Leave both</b></button></div>`;
}

// PER-410 B: a module find (elite sector, event): pick 1 of 2, fitted free; with all slots full it takes the place of the last fitted one.
export function moduleOffer(run) {
  const mo = run.moduleOffer || [];
  if (!mo.length) return '';
  const full = (run.modules || []).length >= MODULE_SLOTS, last = full ? (MODULES[run.modules[run.modules.length - 1]] || {}).name : '';
  return `<div class="relics modfind"><span class="lbl">Module find: take one, fitted free${full ? ` (replaces ${last})` : ''}, or leave both</span>`
    + mo.map((id, i) => { const m = MODULES[id]; return `<button class="relic" data-modfind="${i}"><b>${m.name}</b><span class="plus">${m.text}</span></button>`; }).join('')
    + `<button class="act relic-skip" data-modfind="-1"><b>Leave both</b></button></div>`;
}

// Your cards (one chip per card, II for level 2), the set bonuses that are on, and your relics.
export function cardChips(cards, relics = []) {
  const ids = [...new Set(cards || [])];
  const chips = ids.map(id => { const c = cardOf(id); if (!c) return ''; const lv = cardLevel(cards, id); return `<i class="${c.rarity} fam-${c.fam}" title="${esc(famName(c.fam) + ': ' + c.text)}">${c.name}${lv > 1 ? ' II' : ''}</i>`; }).join('');
  const sets = activeSets(cards).filter((s, k, a) => !a.some(o => o.fam === s.fam && o.n > s.n)).map(s => `<i class="set fam-${s.fam}" title="${esc(CARD_SETS[s.fam][2].text + (s.n >= 3 ? ' ' + s.text : ''))}">${famName(s.fam)} set ${s.n}</i>`).join('');
  const rel = (relics || []).map(id => { const r = relicOf(id); return r ? `<i class="relic" title="${esc(r.text + ' ' + r.cost)}">${r.name}</i>` : ''; }).join('');
  return chips + sets + rel;
}
