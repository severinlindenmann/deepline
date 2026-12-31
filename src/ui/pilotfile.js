// Pilot file page (PER-325): ranks with their unlocks, ship paint, lab (spend data cores) and codex (everything seen). HTML builders only.
import { UNITS, CARDS, RELICS, EVENTS, MOTHERSHIPS, PAINTS, BRANCH_MARK } from '../sim/data.js';
import { RANKS, rankOf } from '../sim/pilot.js';

export const SHIP_NAMES = { miner: 'Miner', fighter: 'Fighter', heavy: 'Mk II', elite: 'Mk III', swarmling: 'Swarmling', dart: 'Dart', anvil: 'Anvil', longbow: 'Longbow', mender: 'Mender', raider: 'Raider', hook: 'Hook', salvager: 'Salvager', minelayer: 'Minelayer', flare: 'Flare', ...BRANCH_MARK }; // PER-322: the merge branches and their evolutions
export const ENEMY_NAMES = { drone: 'Drone', harvester: 'Harvester', spine: 'Spine', mortar: 'Mortar', convoy: 'Supply ship', core: 'Hive core' };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// every codex slot: [group name, [[id, name, text]]]
export function codexGroups() {
  return [
    ['Ships', Object.keys(SHIP_NAMES).filter(k => UNITS[k]).map(k => ['ship:' + k, SHIP_NAMES[k], `${UNITS[k].hp} hit points${UNITS[k].dmg ? `, ${UNITS[k].dmg} damage` : ''}.`])],
    ['Hive', Object.keys(ENEMY_NAMES).map(k => ['enemy:' + k, ENEMY_NAMES[k], `${UNITS[k].hp} hit points.`])],
    ['Motherships', Object.keys(MOTHERSHIPS).map(k => ['mother:' + k, MOTHERSHIPS[k].name, MOTHERSHIPS[k].rule])],
    ['Cards', CARDS.map(c => ['card:' + c.id, c.name, c.text])],
    ['Relics', RELICS.map(r => ['relic:' + r.id, r.name, r.text + ' ' + r.cost])],
    ['Events', EVENTS.map(e => ['event:' + e.id, e.name, e.text])],
  ];
}
export function codexTotals(p) { let seen = 0, all = 0; for (const [, l] of codexGroups()) for (const [id] of l) { all++; if (p.codex[id]) seen++; } return { seen, all }; }

// the things the lab sells: [id, kind label, name, text, cores]
export function labItems() {
  return [...CARDS.filter(c => c.lab).map(c => ['card:' + c.id, 'Card', c.name, c.text, c.lab]), ...RELICS.filter(r => r.lab).map(r => ['relic:' + r.id, 'Relic', r.name, r.text + ' ' + r.cost, r.lab]), ...EVENTS.filter(e => e.lab).map(e => ['event:' + e.id, 'Event', e.name, e.text, e.lab])];
}

export function pilotFileHtml(p) {
  const rk = rankOf(p.xp), tot = codexTotals(p);
  const ranks = RANKS.map(r => `<li class="${r.rank <= rk.rank ? 'got' : ''} ${r.rank === rk.rank ? 'now' : ''}"><b>${r.rank}. ${r.name}</b><span>${esc(r.unlock)}</span><i>${r.rank <= rk.rank ? 'Unlocked' : r.xp + ' xp'}</i></li>`).join('');
  const paints = PAINTS.map(a => { const open = a.rank <= rk.rank; return `<button class="paint ${p.paint === a.id ? 'on' : ''}" data-paint="${a.id}" ${open ? '' : 'disabled'}><i style="background:${a.color}"></i>${a.name}${open ? '' : ` · rank ${a.rank}`}</button>`; }).join('');
  const lab = labItems().map(([id, kind, name, text, cost]) => { const have = p.lab.includes(id); return `<div class="lab-it ${have ? 'got' : ''}"><span class="k">${kind}</span><b>${esc(name)}</b><small>${esc(text)}</small>${have ? '<em>Unlocked</em>' : `<button data-buy="${id}" data-cost="${cost}" ${p.cores >= cost ? '' : 'disabled'}>Unlock · ${cost} cores</button>`}</div>`; }).join('');
  const codex = codexGroups().map(([g, l]) => `<h4>${g} <span>${l.filter(([id]) => p.codex[id]).length} of ${l.length}</span></h4><div class="cx">${l.map(([id, name, text]) => p.codex[id] ? `<div class="cx-it"><b>${esc(name)}</b><small>${esc(text)}</small></div>` : '<div class="cx-it empty"><b>?</b><small>Not seen yet</small></div>').join('')}</div>`).join('');
  return `<section><h3>Pilot rank</h3><p class="note">${rk.rank} of ${RANKS.length}, ${p.xp} xp. A rank opens more ways to play, never a stronger ship.</p><ol class="ranks">${ranks}</ol></section>
<section><h3>Ship paint</h3><div class="paints">${paints}</div></section>
<section><h3>Lab · <b id="cores-n">${p.cores}</b> data cores</h3><p class="note">Cores come from won sectors, the boss, bounties and wins (more on higher Heat). They add options to the cards, relics and events you can find, never power. The first run needs none.</p><div class="lab">${lab}</div></section>
<section><h3>Codex · ${tot.seen} of ${tot.all} seen</h3>${codex}</section>`;
}
