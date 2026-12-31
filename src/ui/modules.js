// Mothership module slots and the module shelf of the hangar (PER-324): HTML builders only, the clicks are wired in shell/events.js.
import { MODULES, MODULE_KEYS, MODULE_SLOTS } from '../sim/data.js';
import { partCost, moduleBlocked, slotsFree } from '../sim/run.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The slots as plain data: [{ id, name, text }] with `id: ''` for an empty slot (used by the hangar and the inventory).
export function moduleSlots(run) {
  const have = run.modules || [];
  return Array.from({ length: MODULE_SLOTS }, (_, i) => have[i] ? { id: have[i], name: MODULES[have[i]].name, text: MODULES[have[i]].text } : { id: '', name: 'Empty slot', text: 'Fit a module for ore.' });
}

// swap: the module id the player picked while all slots are full (the slots then offer "Replace").
export function hangarModulesHtml(run, swap = '') {
  const slots = moduleSlots(run);
  const row = `<div class="mslots" data-free="${slotsFree(run)}">` + slots.map((s, i) => `<div class="mslot ${s.id ? '' : 'empty'}"><small>Slot ${i + 1}</small><b>${esc(s.name)}</b>` +
    (s.id ? `<span>${esc(s.text)}</span>${swap ? `<button class="mtake swap" data-replace="${s.id}">Replace with ${esc(MODULES[swap].name)}</button>` : `<button class="mtake" data-take="${s.id}" title="Take it out for good, no refund">Take out</button>`}` : `<span>${esc(s.text)}</span>`) + '</div>').join('') + '</div>';
  const shelf = MODULE_KEYS.map((id) => {
    const M = MODULES[id], why = moduleBlocked(run, id), c = partCost(run, id), fitted = why === 'fitted', full = !why && slotsFree(run) < 1;
    const note = fitted ? 'Fitted' : why ? why : swap === id ? 'Pick the slot to replace above' : full ? `${c} ore · slots full: replaces one` : `${c} ore`;
    const cls = fitted ? 'max' : why || (c !== null && run.ore < c) ? 'off' : swap === id ? 'armed' : '';
    return `<button class="part ${cls}" data-part="${id}" title="${esc(M.text)}"><small>${esc(M.name)}</small><span class="pips"><i class="${fitted ? 'on' : ''}"></i></span><b>${esc(M.text)}</b><em>${esc(note)}</em></button>`;
  }).join('');
  return row + `<div class="mshelf">${shelf}</div>`;
}
