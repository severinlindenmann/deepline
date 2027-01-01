// Merge branches and evolutions on screen (PER-322): the branch picker beside Merge in a duel, the branch row and the codex in the hangar.
// Plain HTML builders; the shell (hud.js, events.js) puts them in the page and wires the clicks.
import { BRANCHES, BRANCH_KEYS, EVOLUTIONS } from '../sim/data.js';
import { codexRows, recipeText, branchOfKind } from '../sim/branch.js';
import { spriteDataUrl } from '../render/sprites.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Duel: three small buttons with the Mk II of each branch. `chosen` is lit; `can` = two Mk I are there to merge now.
export function branchPickHtml(chosen, can) {
  return BRANCH_KEYS.map((k) => `<button class="br ${k === chosen ? 'on' : ''} ${can ? 'can' : ''}" data-branch="${k}" title="${esc(BRANCHES[k].name + ' (' + BRANCHES[k].role + '): ' + BRANCHES[k].text)}">`
    + `<img src="${spriteDataUrl(k, 2)}" alt=""><span>${BRANCHES[k].name}</span></button>`).join('');
}

// Hangar: one card per branch: Mk II picture, name, what it does, what its Mk III can evolve into (found names only).
export function hangarBranchHtml(chosen, canMerge, codex = []) {
  return BRANCH_KEYS.map((k) => {
    const B = BRANCHES[k], evos = EVOLUTIONS.filter(E => E.from === B.mk3);
    const ev = evos.map(E => codex.includes(E.id) ? `<i class="got">${esc(E.name)}</i>` : '<i>?</i>').join('');
    return `<button class="hb ${k === chosen ? 'on' : ''} ${canMerge ? '' : 'nomerge'}" data-hgbranch="${k}" title="${esc(B.name + ': ' + B.text)}">`
      + `<img src="${spriteDataUrl(k, 3)}" alt=""><u class="role role-${k}">${esc(B.role)}</u><b>${B.name}</b><small>${esc(B.short)}</small>`
      + `<em>${canMerge ? 'Merge 2 Mk I' : k === chosen ? 'Chosen' : 'Choose'}</em><span class="evos">${ev}</span></button>`;
  }).join('');
}

// Codex: every evolution, found ones with picture, name, recipe and effect; missing ones only "Lancer III + a card".
export function codexHtml(codex = [], ready = {}) {
  const rows = codexRows(codex), n = rows.filter(r => r.got).length;
  return `<div class="cx-head"><b>Codex</b><span>${n} of ${rows.length} evolutions found</span></div><div class="cx-grid">`
    + rows.map((r) => {
      const E = EVOLUTIONS.find(x => x.id === r.id), live = ready[E.from] === E.id;
      return `<div class="cx ${r.got ? 'got' : ''} ${live ? 'live' : ''}" data-cx="${r.id}"${r.got ? ` title="${esc(r.text)}"` : ''}>`
        + (r.got ? `<img src="${spriteDataUrl(r.id, 3)}" alt="">` : `<img class="sil" src="${spriteDataUrl(E.from, 3)}" alt="">`)
        + `<b>${esc(r.name)}</b><small>${esc(r.recipe)}</small>${r.got ? `<em>${esc(r.text)}</em>` : ''}${live ? '<u>Ready</u>' : ''}</div>`;
    }).join('') + '</div>';
}

// A toast line for an evolution.
export const evolveText = (kind) => { const E = EVOLUTIONS.find(x => x.id === kind); return E ? `Evolution: ${E.name}. ${recipeText(E)}. ${E.text}` : ''; };
// The branch a merge would make right now (for the Merge button text).
export const branchName = (kind) => (BRANCHES[branchOfKind(kind)] || {}).name || '';
