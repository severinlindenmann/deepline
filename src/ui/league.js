// Ghost League screens (PER-417): HTML builders for the mothership pick, the dock (line, offers, systems), the fight HUD,
// the result and the end of a run. HTML strings only; shell/league.js wires the taps. Drawn icons, no emoji.
import { LEAGUE, LSHIPS, LSYSTEMS, LMOTHERS, LMOTHER_KEYS, SPECIALS } from '../sim/data/league.js';
import { cardStats, shipName, lineStats } from '../sim/leaguefight.js';
import { sellPrice, leagueName, canBuy, slotCount, fleetOf } from '../sim/league.js';
import { shipPic, motherPic } from '../render/leaguefight.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const svg = (d, w = 14, h = 14, vb = '0 0 7 7') => `<svg viewBox="${vb}" width="${w}" height="${h}" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
export const ICON = {
  heart: svg('M1 1h2v1h1V1h2v1h1v2H6v1H5v1H4v1H3V6H2V5H1V4H0V2h1z'),
  ore: svg('M3 0h1v1h1v1h1v3H5v1H4v1H3V6H2V5H1V2h1V1h1z'),
  crown: svg('M0 1h1v1h1v1h1V1h1v2h1V2h1V1h1v5H0z'),
  bolt: svg('M4 0h2L4 3h2L2 7l1-3H1z'),
  lock: svg('M2 0h3v1h1v2h1v4H0V3h1V1h1zm0 1v2h3V1z'),
};
const squares = (n, of, cls) => Array.from({ length: of }, (_, i) => `<i class="${cls}${i < n ? ' on' : ''}"></i>`).join('');
const pips = (ship) => `<span class="lg-pips">${[1, 2, 3].map(m => `<i class="${ship.mk >= m ? 'on' : ''}"></i>`).join('')}</span>`;
const spWord = (k) => LSHIPS[k].sp ? `<em class="lg-sp">${LSHIPS[k].sp}</em>` : '';

// one ship card (in the line or the dock)
export function shipCard(ship, systems, { where, i, sel, cost, front, hint, stats } = {}) {
  const c = stats || cardStats(ship, systems), d = LSHIPS[ship.k], need = ship.mk < 3 ? LEAGUE.need[ship.mk] : 0;
  const stack = where === 'line' && need ? `<span class="lg-stack">${ship.n}/${need}</span>` : '';
  return `<button class="lg-card${sel ? ' sel' : ''}${hint ? ' hint' : ''}${front ? ' front' : ''}" data-${where}="${i}" title="${esc(shipName(ship))}: ${esc(SPECIALS[d.sp])}">`
    + (cost ? `<span class="lg-cost">${cost}</span>` : '') + (where === 'line' ? pips(ship) : `<span class="lg-tier">T${d.tier}</span>`) + spWord(ship.k)
    + `<img src="${shipPic(ship.k, 2)}" alt="">`
    + `<span class="lg-name">${esc(shipName(ship))}</span>${stack}`
    + `<span class="lg-atk">${c.atk}</span><span class="lg-hull">${c.hull}</span></button>`;
}
const emptySlot = (i, front, hint) => `<button class="lg-card empty${hint ? ' hint' : ''}${front ? ' front' : ''}" data-line="${i}">${front ? 'front' : 'empty'}</button>`;

export function topBar(run) {
  return `<div class="lg-top"><div><small>Round</small><b id="lg-round">${run.round}</b></div>`
    + `<div class="lg-wins" title="Win ${LEAGUE.wins} fights for the crown"><small>Wins ${run.wins} of ${LEAGUE.wins}</small><span>${squares(run.wins, LEAGUE.wins, 'w')}</span></div>`
    + `<div class="lg-hearts" title="A lost fight costs 1 heart"><small>Hearts</small><span>${Array.from({ length: LEAGUE.hearts }, (_, i) => `<i class="${i < run.hearts ? 'on' : ''}">${ICON.heart}</i>`).join('')}</span></div>`
    + `<div class="lg-ore"><small>Ore</small><b id="lg-ore">${ICON.ore}${run.ore}</b></div></div>`;
}
export function ghostBox(g) {
  if (!g) return '';
  const who = g.who === 'bot' ? 'Bot fleet' : g.who === 'you' ? 'Your own fleet from an earlier run' : 'Fleet of a player';
  const line = g.fleet.line.slice(0, 7).map(s => `<img src="${shipPic(s.k, 1, true)}" alt="">`).join('');
  // their specials as tags, so you can counter before the fight (commuter: I saw pierce and armour only after losing)
  const sps = [...new Set(g.fleet.line.map(s => LSHIPS[s.k].sp).filter(Boolean))].slice(0, 4), tags = sps.map(x => `<em>${esc(x)}</em>`).join('');
  return `<button class="lg-ghost" id="lg-ghostbox" title="See their line"><small>Next fight: ${esc(who)}, round ${g.round}, ${g.wins} win${g.wins === 1 ? '' : 's'} · tap to scout</small><b>${esc(g.name)}</b><span class="lg-gline">${line}</span>${tags ? `<span class="lg-gtags">${tags}</span>` : ''}</button>`;
}
// scouting: the ghost's whole line with the numbers it fights with, and its systems
export function scoutHtml(g) {
  const ls = lineStats(g.fleet);
  const ships = g.fleet.line.map((s, i) => `<span class="lg-scout"><img src="${shipPic(s.k, 2, true)}" alt=""><b>${esc(shipName(s))}</b>${LSHIPS[s.k].sp ? `<em>${LSHIPS[s.k].sp}</em>` : ''}<span class="lg-atk">${ls[i] ? ls[i].atk : ''}</span><span class="lg-hull">${ls[i] ? ls[i].hull : ''}</span>${i === 0 ? '<small>front</small>' : ''}</span>`).join('');
  const sys = (g.fleet.systems || []).map(k => `<li><b>${esc(LSYSTEMS[k].name)}</b> ${esc(LSYSTEMS[k].text)}</li>`).join('') || '<li>No systems</li>';
  return `<div class="lg-modal" id="lg-scoutbox"><div class="lg-panel"><h3>${esc(g.name)}</h3><p>Their line, front first. Mothership: ${esc((LMOTHERS[g.fleet.mother] || LMOTHERS.prospector).name)}.</p><div class="lg-scouts">${ships}</div><ul class="lg-scoutsys">${sys}</ul><button class="lg-b" id="lg-scoutclose">Back to the dock</button></div></div>`;
}
export function systemsRow(run, sel) {
  const slots = Array.from({ length: LEAGUE.sysSlots }, (_, i) => {
    const k = run.systems[i]; if (!k) return `<span class="lg-sys empty">system</span>`;
    return `<button class="lg-sys${sel === i ? ' sel' : ''}" data-sys="${i}" title="${esc(LSYSTEMS[k].text)}"><b>${esc(LSYSTEMS[k].name)}</b><small>${esc(LSYSTEMS[k].text)}</small></button>`;
  }).join('');
  return `<div class="lg-systems"><small class="lg-lbl">Systems (${run.systems.length} of ${LEAGUE.sysSlots})</small><div>${slots}</div></div>`;
}

// the dock: line (front on the right, where the enemy is), systems, offers, actions, one info line
export function dockHtml(run, ui) {
  const n = slotCount(run.round, run.mother), sel = ui.sel || {}, tip = ui.tip || {}, ls = lineStats(fleetOf(run));
  const idx = (i) => run.line.slice(0, i).filter(Boolean).length; // compact fight index of slot i
  const line = Array.from({ length: n }, (_, i) => n - 1 - i).map(i => {
    const s = run.line[i], hint = (sel.dock != null && (canBuy(run, sel.dock, i) || (s && run.ore + sellPrice(s) >= LEAGUE.shipCost))) || (sel.line != null && sel.line !== i) || tip.target === `line-${i}`;
    return s ? shipCard(s, run.systems, { where: 'line', i, sel: sel.line === i, front: i === 0, hint, stats: ls[idx(i)] }) : emptySlot(i, i === 0, hint);
  }).join('');
  const offers = run.dock.map((o, i) => o ? shipCard({ k: o.k, mk: 1, n: 0 }, run.systems, { where: 'dock', i, sel: sel.dock === i, cost: LEAGUE.shipCost, hint: tip.target === 'dock' }) : `<span class="lg-card gone"></span>`).join('');
  const sysOffer = run.sysOffer ? `<button class="lg-sysoffer${run.ore < LEAGUE.sysCost || run.systems.length >= LEAGUE.sysSlots ? ' off' : ''}" id="lg-buysys" title="${esc(LSYSTEMS[run.sysOffer].text)}"><span class="lg-cost">${LEAGUE.sysCost}</span><b>${esc(LSYSTEMS[run.sysOffer].name)}</b><small>${esc(LSYSTEMS[run.sysOffer].text)}</small></button>`
    : run.round < LEAGUE.sysFrom ? `<span class="lg-sysoffer wait">Systems from round ${LEAGUE.sysFrom}</span>` : '';
  const selShip = sel.line != null ? run.line[sel.line] : null;
  const info = ui.info || (selShip ? `${shipName(selShip)}: ${SPECIALS[LSHIPS[selShip.k].sp]} Tap another slot to move it, or Sell.`
    : sel.dock != null && run.dock[sel.dock] ? `${LSHIPS[run.dock[sel.dock].k].name}: ${SPECIALS[LSHIPS[run.dock[sel.dock].k].sp]} Tap a glowing slot (or a ship to replace it), or tap it again to buy it into the first free slot.`
      : 'Tap a ship in the dock, then a slot in your line. 3 of the same ship merge into a Mk II.');
  const reroll = run.freeRolls > 0 ? 'free' : LEAGUE.reroll;
  return `${topBar(run)}${ghostBox(ui.ghost)}`
    + `<div class="lg-mother"><img src="${motherPic(run.mother, 1)}" alt=""><span><b>${esc(LMOTHERS[run.mother].name)}</b> ${esc(LMOTHERS[run.mother].text)}</span></div>`
    + `<div class="lg-linebox"><small class="lg-lbl">Your line: the right one is in front and is hit first (numbers as they fight)</small><div class="lg-line" style="--n:${n}">${line}</div></div>`
    + systemsRow(run, sel.sys)
    + `<div class="lg-dockbox"><small class="lg-lbl">Dock: every ship costs ${LEAGUE.shipCost} ore${run.frozen ? ' · frozen for next round' : ''}</small><div class="lg-dock${run.frozen ? ' frozen' : ''}">${offers}${sysOffer}</div></div>`
    + `<div class="lg-info" id="lg-info">${esc(info)}</div>`
    + `<div class="lg-acts"><button id="lg-reroll" class="lg-b${tip.target === 'reroll' ? ' hint' : ''}">Reroll <small>${reroll}${reroll === 'free' ? '' : ' ore'}</small></button>`
    + `<button id="lg-freeze" class="lg-b${run.frozen ? ' on' : ''}">${run.frozen ? 'Frozen' : 'Freeze'} <small>keep offers</small></button>`
    + `<button id="lg-sell" class="lg-b"${selShip || sel.sys != null ? '' : ' disabled'}>${sel.sys != null ? 'Remove' : 'Sell'} <small>${selShip ? '+' + sellPrice(selShip) + ' ore' : sel.sys != null ? 'system' : 'pick a ship'}</small></button>`
    + `<button id="lg-fight" class="lg-b go${tip.target === 'fight' ? ' hint' : ''}">Fight <small>plays by itself</small></button></div>`;
}

// free system after a merge: pick 1 of 2
export function pickHtml(run, ui = {}) {
  const full = run.systems.length >= LEAGUE.sysSlots;
  if (full && ui.pickI != null && run.pick[ui.pickI]) { // second step: which of yours goes
    return `<div class="lg-modal lg-pickbox"><div class="lg-panel"><h3>Swap for ${esc(LSYSTEMS[run.pick[ui.pickI]].name)}</h3><p>Your 5 slots are full. Tap the system that goes.</p>`
      + run.systems.map((k, i) => `<button class="lg-pick" data-swap="${i}"><b>${esc(LSYSTEMS[k].name)}</b><small>${esc(LSYSTEMS[k].text)}</small></button>`).join('')
      + `<button class="lg-b" data-pick="-1">Keep mine (no thanks)</button></div></div>`;
  }
  return `<div class="lg-modal lg-pickbox"><div class="lg-panel"><h3>Merged! Take a free system</h3><p>It works for the whole run. ${full ? 'Your 5 slots are full: the next tap asks which one goes.' : `${run.systems.length} of ${LEAGUE.sysSlots} slots used.`}</p>`
    + run.pick.map((k, i) => `<button class="lg-pick" data-pick="${i}"><b>${esc(LSYSTEMS[k].name)}</b><small>${esc(LSYSTEMS[k].text)}</small></button>`).join('')
    + `<button class="lg-b" data-pick="-1">No thanks</button></div></div>`;
}

export function motherHtml(opened, guide) {
  const cards = LMOTHER_KEYS.map((k, i) => {
    const m = LMOTHERS[k], open = opened.includes(k);
    return `<button class="lg-ms${open ? '' : ' locked'}" data-mother="${k}"${open ? '' : ' disabled'}><img src="${motherPic(k, 2)}" alt=""><b>${esc(m.name)}</b><small>${esc(m.text)}</small>${open ? `<kbd>${i + 1}</kbd>` : `<em>${ICON.lock} opens after your first run</em>`}</button>`;
  }).join('');
  return `<div class="lg-start"><div class="lg-new">New mode</div><h2>Ghost League</h2>`
    + `<p class="lg-goal">Buy ships, line them up, watch them fight a saved fleet. <b>Win ${LEAGUE.wins} fights before you lose ${LEAGUE.hearts} hearts.</b></p>`
    + `<div class="lg-mslist">${cards}</div>`
    + `<div class="lg-foot"><button class="lg-b" id="lg-guide">Guide: ${guide ? 'on' : 'off'}</button><button class="lg-b" id="lg-back">Back to title <kbd>Esc</kbd></button></div></div>`;
}

export function fightHud(f, ghost, speed) {
  const hp = (s) => { const L = f.sides[s].line; return L.reduce((a, u) => a + u.hp, 0); };
  return { a: hp(0), b: hp(1), ships: [f.sides[0].line.length, f.sides[1].line.length], t: f.t, speed, ghost };
}

export function resultHtml(res, run) {
  const word = res.phase === 'won' ? 'Win' : res.phase === 'lost' ? 'Loss' : 'Draw';
  const sub = res.phase === 'won' ? `${run.wins} of ${LEAGUE.wins} wins` : res.phase === 'lost' ? `${run.hearts} heart${run.hearts === 1 ? '' : 's'} left` : 'No heart lost';
  const fx = res.facts;
  const facts = fx ? `<div class="lg-facts"><span>Ships <b>${fx.ships[0]}</b> against <b>${fx.ships[1]}</b></span><span>Damage <b>${fx.dealt[0]}</b> against <b>${fx.dealt[1]}</b></span></div>${fx.tip ? `<p class="lg-rtip">${esc(fx.tip)}</p>` : ''}` : '';
  return `<div class="lg-result ${res.phase}"><h2>${word}</h2><p class="lg-why">${esc(res.why)}</p>${facts}<p>${sub}</p>${topBar(run)}`
    + `<button class="lg-b go" id="lg-next">${run.phase === 'won' || run.phase === 'lost' ? 'See the end of the run' : `Round ${run.round}: to the dock`} <kbd>Enter</kbd></button></div>`;
}

export function endHtml(run, info) {
  const won = run.phase === 'won', fleet = run.line.filter(Boolean);
  const rows = run.history.map(h => `<i class="${h.result}" title="Round ${h.round}: ${h.result} against ${esc(h.ghost)}"></i>`).join('');
  return `<div class="lg-end ${won ? 'won' : 'lost'}"><div class="lg-new">${won ? ICON.crown + ' Crown' : 'Run over'}</div>`
    + `<h2>${won ? 'You took the crown' : 'Out of hearts'}</h2>`
    + `<p>${run.wins} win${run.wins === 1 ? '' : 's'} in ${run.history.length} round${run.history.length === 1 ? '' : 's'} · league <b>${leagueName(run.wins)}</b></p>`
    + `<div class="lg-hist">${rows}</div>`
    + `<div class="lg-endfleet">${fleet.map(s => `<span><img src="${shipPic(s.k, 2)}" alt=""><small>${esc(shipName(s))}</small></span>`).join('')}</div>`
    + `<p class="lg-ghostnote">${esc(info.ghostNote)}</p>${info.unlock ? `<p class="lg-unlock">${esc(info.unlock)}</p>` : ''}`
    + `<div class="lg-foot"><button class="lg-b go" id="lg-again">New league run <kbd>Enter</kbd></button><button class="lg-b" id="lg-back">Back to title <kbd>Esc</kbd></button></div></div>`;
}
