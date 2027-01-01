// Detail card of a map node (PER-349): name + type tag, one line, then rows. Hover on desktop, tap on touch (main.js). Pure HTML builder.
import { TRAITS, NODE_TYPES, SHOP, DOCK } from '../sim/data.js';
import { bountyRewardText } from '../sim/run.js';

const row = (k, v, cls = '') => `<span class="nr"><em>${k}</em><u class="${cls}">${v}</u></span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// first swarm: how much earlier or later than a normal sector, and how big (trait.hive offsets from data.js)
export function swarmText(trait) {
  const h = (TRAITS[trait] || {}).hive || {}, t = h.firstWave || 0, n = h.waveStart || 0, out = [];
  out.push(t < 0 ? [`${-t} s earlier`, 'bad'] : t > 0 ? [`${t} s later`, 'good'] : ['on time', '']);
  const size = n ? (n > 0 ? `${plural(n, 'ship')} bigger` : `${plural(-n, 'ship')} smaller`) : '';
  return { text: out[0][0] + (size ? ', ' + size : ''), cls: t < 0 || (t === 0 && n > 0) ? 'bad' : t > 0 || n < 0 ? 'good' : '' };
}

// n: map node, type: 'fight'|'elite'|'shop'|'dock'|'event'|'unknown'|'boss', tag: label shown beside the name, extra: html line (ghost fleet)
// bounty: the sector's bounty (sim/run.js bountyFor) or null
export function nodeCard(n, type, tag, extra = '', bounty = null) {
  const t = TRAITS[n.trait] || {}, f = t.field || {};
  const head = `<span class="nh"><strong>${n.name}</strong><i class="ntag">${tag}</i></span>`;
  const go = '<span class="ngo">Tap again to jump</span>';
  let line, rows = '';
  if (type === 'unknown') { line = NODE_TYPES.unknown.text; rows = row('Could be', 'fight, event, trade post, repair dock or elite'); }
  else if (type === 'shop') { line = NODE_TYPES.shop.text; rows = row('Sells', `${SHOP.cards} cards for ore`) + row('Ship parts', `${Math.round((1 - SHOP.partDiscount) * 100)} % cheaper`, 'good') + row('Crystal', `${SHOP.crystal} ore, up to ${SHOP.crystalMax}`) + row('Fight', 'none, no swarm', 'good'); }
  else if (type === 'dock') { line = NODE_TYPES.dock.text; rows = row('Free', `${plural(DOCK.fighters, 'new fighter')}`, 'good') + row('Crystal', `+${DOCK.crystal}`, 'good') + row('Fight', 'none, no swarm', 'good'); }
  else if (type === 'event') { line = NODE_TYPES.event.text; rows = row('You choose', 'a story with a price') + row('Might give', 'ore, ships, crystal or a card') + row('Fight', 'none, no swarm', 'good'); }
  else if (type === 'boss') { line = 'The hive heart: a core, spines that grow back and a mortar. Shield and guard below two thirds, last stand at a quarter.'; rows = row('Swarms', 'the biggest of the act', 'bad') + row('After a win', 'the act is won', 'gold'); }
  else {
    const elite = type === 'elite', s = swarmText(n.trait);
    line = elite ? `${t.text || ''} Elite guard: harder, bigger salvage.` : t.text || NODE_TYPES.fight.text;
    rows = row('Rocks', `<i class="ic rock"></i>${f.rocks ?? '?'}`) + row('Crystal', `<i class="ic crys"></i>${f.crystals ?? '?'}`)
      + (t.convoy ? row('Convoy', `${t.convoy.ore} ore, ${t.convoy.escorts} escorts, after ${t.convoy.first} s`, 'bad') : '') + row('First swarm', s.text, s.cls) + row('After a win', `${elite ? 'a rare card, more salvage' : plural(t.cards || 3, 'card') + (t.relic ? ' and a relic' : '')}, outpost`, 'gold')
      + (bounty ? row('Bounty', `${bounty.text}. Pays ${bountyRewardText(bounty)} (optional)`, 'gold') : '');
  }
  return `${head}<span class="nt">${line}${extra}</span>${rows}${go}`;
}
