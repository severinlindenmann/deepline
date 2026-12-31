// Hall of fleets page (PER-326): today's daily run with its board, your best fleet and your run history. HTML builders only.
import { MOTHERSHIPS, HALL } from '../sim/data.js';
import { cardOf, relicOf } from '../sim/run.js';
import { fleetSize } from '../sim/hall.js';
import { shareText, sectorBlocks, fleetWords } from './share.js';
import { fleetPicture } from './look.js';

const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const motherName = (id) => (MOTHERSHIPS[id] || {}).name || id;
const result = (e) => e.won ? 'Won' : `Lost at ${Math.min(e.jump + 1, e.total)} of ${e.total}`;
export const cardNames = (e) => [...e.cards.map(id => (cardOf(id) || {}).name || id), ...(e.relics || []).map(id => (relicOf(id) || {}).name || id)];
// the share card as a read-only text box plus a copy button (the shell wires data-share)
export const shareBox = (e, id) => `<div class="share-card"><textarea readonly rows="6" wrap="off" id="${id}-text" aria-label="Share card">${esc(shareText(e))}</textarea><button class="share-copy" data-share="${id}-text">Copy share card</button></div>`;

function boardHtml(b) {
  if (!b) return '<p class="hall-note">The board of the day is on the app only.</p>';
  if (!b.count) return '<p class="hall-note">Nobody has flown today\'s daily yet.</p>';
  return `<ol class="hall-board">${b.board.map(r => `<li class="${r.you ? 'you' : ''}"><b>${esc(r.name)}${r.you ? ' (you)' : ''}</b><span>${r.won ? 'Won' : `${r.sectors}/${r.total} sectors`}</span><span>${clock(r.time)}</span><span>${esc(fleetWords(r.fleet))}</span></li>`).join('')}</ol>`
    + (b.count > b.board.length ? `<p class="hall-note">${b.count} pilots flew today.</p>` : '');
}
// day: 'YYYY-MM-DD', rules: dailyRules(day), mine: your counting daily entry of today (or null), taken: true when today's try is used,
// board: server answer of api/daily (or null), list: history entries (old to new), best: bestEntry(list)
export function hallHtml({ day, rules, mine, taken, board, list, best }) {
  const daily = `<section class="hall-sec hall-daily"><h3>Daily run · ${day}</h3>`
    + `<p class="hall-note">The same sectors and the same mothership (${motherName(rules.mother)}) for every pilot today, no unlocks. Only your first try counts.</p>`
    + (mine ? `<p class="hall-mine"><span class="blocks">${sectorBlocks(mine)}</span> ${result(mine)} · ${clock(mine.time)}</p>${shareBox(mine, 'hall-share')}`
      : taken ? '<p class="hall-mine">Your try of today is used (the run did not finish). You can fly it again as practice.</p>' : '<p class="hall-mine">Not flown yet today.</p>')
    + `<div class="cta"><button class="go" id="hall-daily">${taken ? 'Fly it as practice' : 'Fly the daily run'}</button></div>`
    + `<h4>Board of the day</h4>${boardHtml(board)}</section>`;
  const bestH = best ? `<section class="hall-sec"><h3>Best fleet</h3><div class="end-fleet">${fleetPicture(best.fleet, (MOTHERSHIPS[best.mother] || {}).look)}</div>`
    + `<p class="hall-note">${motherName(best.mother)} · ${result(best)} · ${best.sectors} sectors · ${clock(best.time)} · ${best.at ? esc(best.at) : ''}. Other pilots meet this fleet as your ghost.</p></section>` : '';
  const rows = (list || []).slice(-HALL.shown).reverse().map(e => `<li class="${e === best ? 'best' : ''}">`
    + `<div class="hr-top"><b>${esc(e.at || '')}</b><span>${e.daily ? `Daily ${esc(e.daily)}${e.counts ? '' : ' (practice)'}` : e.mode === 'quick' ? 'Quick run' : 'Run'}</span><span>${motherName(e.mother)}</span><span class="blocks">${sectorBlocks(e)}</span><span>${result(e)}</span><span>${clock(e.time)}</span></div>`
    + `<div class="hr-line">Fleet: ${esc(fleetSize(e.fleet) ? fleetWords(e.fleet) : 'none left')}</div>`
    + `<div class="hr-line">Cards: ${esc(cardNames(e).join(', ') || 'none')}</div>`
    + `<div class="hr-line">Route: ${esc(e.route.map(r => r.name + (r.won ? '' : ' (lost)')).join(' > ') || 'none')}</div></li>`).join('');
  const hist = `<section class="hall-sec"><h3>Your runs</h3>${rows ? `<ul class="hall-runs">${rows}</ul>` : '<p class="hall-note">Finished runs show up here with their fleet, cards and route.</p>'}</section>`;
  return daily + bestH + hist;
}
