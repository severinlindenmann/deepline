// The shop in the inventory (PER-406): swap modules, sell ore and buy in one place, with one wallet on top.
// HTML only. In the hangar every button carries data-shop="<verb>:<id>" (wired in shell/panels.js, same sim calls as the
// hangar screen); in a duel the Buy column holds the mid-round upgrades (data-field, as before) and Swap/Sell say "in the hangar".
import { MODULES, MODULE_KEYS, MARKET, SHOP, COMBAT_KINDS, FIELD_UPGRADES, FIELD_STEP } from '../sim/data.js';
import { partCost, moduleBlocked, slotsFree, marketPrice, squadCost, shipCredits, shipSellPrice, motherOf, hangarBuildCost } from '../sim/run.js';
import { fieldCost, fieldBlocked } from '../sim/duel.js';
import { moduleSlots } from './modules.js';
import { cap } from './keys.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// One offer: name, what it does, a price tag and why it cannot be had now ('' = it can).
// state: '' | 'poor' (short of the money) | 'done' (fitted, sold out) | 'armed' (picked, waiting for a slot)
function offer({ attr, name, text, price, state = '', why = '', kbd = '' }) {
  const off = state === 'done';
  return `<button class="sh-item ${state}" ${attr} ${off ? 'disabled' : ''}>${kbd ? `<kbd>${esc(kbd)}</kbd>` : ''}<b>${esc(name)}</b><span>${esc(text)}</span>` +
    `<i class="tag">${esc(price)}</i>${why ? `<em>${esc(why)}</em>` : ''}</button>`;
}
const short = (have, cost, unit) => have < cost ? `${cost - have} ${unit} short` : '';

// The wallet: what the player can spend, in the order the shop uses it.
export function walletHtml(w) {
  const chip = (cls, n, label) => `<div class="wal ${cls}"><b>${n}</b><span>${label}</span></div>`;
  return `<div class="sh-wallet">${chip('ore', w.ore, 'ore')}${chip('crys', w.crystal, 'crystal')}` +
    (w.credits !== null ? chip('cred', w.credits, 'credits') : '') + (w.alloy !== null ? chip('alloy', w.alloy, 'alloy') : '') +
    (w.power !== null ? chip('pow', w.power, 'fleet power') : '') + '</div>';
}

// swap: the module the player picked while every slot is full (then the slots say "Replace").
function swapCol(run, hangar, swap) {
  const slots = moduleSlots(run);
  const row = slots.map((s, i) => `<div class="sh-slot ${s.id ? '' : 'empty'}"><small>Slot ${i + 1}</small><b>${esc(s.name)}</b><span>${esc(s.text)}</span>` +
    (hangar && s.id ? (swap ? `<button class="sh-mini swap" data-shop="replace:${s.id}">Replace with ${esc(MODULES[swap].name)}</button>` : `<button class="sh-mini" data-shop="take:${s.id}" title="Take it out for good, no refund">Take out</button>`) : '') + '</div>').join('');
  if (!hangar) return `<div class="sh-slots">${row}</div><p class="sh-note">Swap modules in the hangar after this sector.</p>`;
  const full = slotsFree(run) < 1;
  const shelf = MODULE_KEYS.map((id) => {
    const M = MODULES[id], why = moduleBlocked(run, id), c = partCost(run, id);
    if (why === 'fitted') return offer({ attr: `data-shop="fit:${id}"`, name: M.name, text: M.text, price: 'Fitted', state: 'done' });
    if (why) return offer({ attr: `data-shop="fit:${id}"`, name: M.name, text: M.text, price: '-', state: 'done', why });
    const poor = run.ore < c;
    return offer({ attr: `data-shop="fit:${id}"`, name: M.name, text: M.text, price: `${c} ore`, state: swap === id ? 'armed' : poor ? 'poor' : '',
      why: swap === id ? 'Pick the slot to replace' : poor ? short(run.ore, c, 'ore') : full ? 'Slots full: replaces one' : '' });
  }).join('');
  return `<div class="sh-slots">${row}</div><div class="sh-list">${shelf}</div>`;
}

// One row per ship type in the fleet: sell one ship for ore (PER-408). The last fighting ship cannot be sold.
function shipRows(run, names) {
  const total = COMBAT_KINDS.reduce((n, k) => n + (run.fleet[k] || 0), 0);
  const rows = COMBAT_KINDS.filter((k) => run.fleet[k] > 0).map((k) => offer({ attr: `data-shop="sellship:${k}"`, name: `Sell 1 ${names[k] || k}`,
    text: `You have ${run.fleet[k]}. It goes back for ore; buy another below.`, price: `+${shipSellPrice(k)} ore`, state: total < 2 ? 'poor' : '', why: total < 2 ? 'Your last ship stays' : '' }));
  return `<p class="sh-rate">Sell ships: pick the one you want</p><div class="sh-list ships">${rows.join('')}</div>`;
}

function sellCol(run, hangar, names = {}) {
  if (!hangar) return '<p class="sh-note">Ore sells at a market: a Market sector, or every hangar of the Guild.</p>';
  return shipRows(run, names) + sellOre(run);
}
function sellOre(run) {
  const px = marketPrice(run), n = Math.min(MARKET.sell, Math.floor(run.ore));
  if (!px) return `<p class="sh-note">Nobody buys ore in this sector. Markets are marked on the galaxy map.</p>`;
  return `<p class="sh-rate">Ore sells here at <b>x${px.toFixed(2)}</b></p>` +
    offer({ attr: 'data-shop="sell:ore"', name: 'Sell ore', text: `${n} ore for ${Math.round(n * px * MARKET.rate)} credits`, price: `${MARKET.sell} ore a click`, state: n < 1 ? 'poor' : '', why: n < 1 ? 'No ore left' : '' });
}

function buyCol(run, hangar, sim, m, names) {
  if (!hangar) {
    const ups = FIELD_UPGRADES.map((u, i) => {
      const why = fieldBlocked(sim, u.id), cost = fieldCost(sim, u.id), poor = !why && m.ore < cost;
      return `<button class="up sh-item ${why ? 'done' : poor ? 'poor' : ''}" data-field="${u.id}" ${why ? 'disabled' : ''}><kbd>${cap('upg' + (i + 1))}</kbd><b>${esc(u.name)}</b><span>${esc(u.text)}</span>` +
        `<i class="tag">${why === 'bought' ? 'Fitted' : why ? esc(why) : `${cost} ore`}</i>${poor ? `<em>${cost - m.ore} ore short</em>` : ''}</button>`;
    }).join('');
    return `<p class="sh-rate">Upgrades for this duel, fitted once each; every one makes the next cost ${FIELD_STEP} more.</p><div class="sh-list ups">${ups}</div>`;
  }
  const M = motherOf(run), cr = run.credits || 0, bc = hangarBuildCost(run), out = [];
  out.push(offer({ attr: 'data-shop="build:main"', name: `Build ${names[M.main] || M.main}`, text: 'Joins your fleet for the next sector', price: `${bc} ore`, state: run.ore < bc ? 'poor' : '', why: short(run.ore, bc, 'ore') }));
  if (run.shop) {
    const left = SHOP.crystalMax - (run.crystalBought || 0);
    out.push(offer({ attr: 'data-shop="crystal:1"', name: 'Crystal', text: `Trade post: ${left} of ${SHOP.crystalMax} left`, price: `${SHOP.crystal} ore`, state: left < 1 ? 'done' : run.ore < SHOP.crystal ? 'poor' : '', why: left < 1 ? 'Sold out' : short(run.ore, SHOP.crystal, 'ore') }));
  }
  if (M.market) for (const k of M.ships.filter((x) => COMBAT_KINDS.includes(x))) {
    const c = shipCredits(k);
    out.push(offer({ attr: `data-shop="ship:${k}"`, name: `Buy ${names[k] || k}`, text: `A ${names[k] || k} joins your fleet`, price: `${c} credits`, state: cr < c ? 'poor' : '', why: short(cr, c, 'credits') }));
  }
  if (run.credits !== undefined || M.market) {
    const c = squadCost(run), full = (run.hired || 0) >= 2 * MARKET.squad.n;
    out.push(offer({ attr: 'data-shop="hire:squad"', name: 'Hire a squad', text: `${MARKET.squad.n} mercenaries fight for you in the next duel only${run.hired ? ` (${run.hired} wait)` : ''}`, price: `${c} credits`, state: full ? 'done' : cr < c ? 'poor' : '', why: full ? 'Two squads wait already' : short(cr, c, 'credits') }));
  }
  return `<div class="sh-list">${out.join('')}</div>`;
}

// ctx: { hangar: bool, sim, m (duel summary), swap, names }
export function shopHtml(run, ctx) {
  const col = (cls, title, sub, body) => `<section class="ov-sec sh-col ${cls}"><h3>${title} <small>${sub}</small></h3>${body}</section>`;
  return `<div class="sh-shop" data-where="${ctx.hangar ? 'hangar' : 'duel'}">` +
    col('swap', 'Swap', ctx.hangar ? 'fit a module; with all slots full pick one to replace' : 'your module slots', swapCol(run, ctx.hangar, ctx.swap || '')) +
    col('sell', 'Sell', ctx.hangar ? 'ships for ore, ore for credits' : 'ore for credits', sellCol(run, ctx.hangar, ctx.names || {})) +
    col('buy', 'Buy', ctx.hangar ? 'ships, squads and supplies' : 'mid-round upgrades', buyCol(run, ctx.hangar, ctx.sim, ctx.m, ctx.names || {})) + '</div>';
}
