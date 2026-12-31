// In-run overlays (PER-333): the star map (G) and the inventory (I), opened during a duel.
// Drawing only: reads the run, the duel and the data; the one thing the player changes (a mid-round upgrade) goes
// through command(sim, {type:'field', id}) in main.js. No emoji: little pixel icons and plain words.
import { TRAITS, NODE_TYPES, SHIP_PARTS, CARDS, AI_WISHES, FIELD_UPGRADES, MARK, OUTPOST, ELITES, VARIANTS, MUTATORS, FIELD_STEP, sectorLevel } from '../sim/data.js';
import { outpostNet, outpostFlow, pressure, totalJumps, partCost } from '../sim/run.js';
import { fieldCost, fieldBlocked } from '../sim/duel.js';
import { spriteDataUrl } from '../render/sprites.js';
import { planetUrl, cardArt } from './look.js';
import { cap, capNote, helpRows } from './keys.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- what the hive will bring, and what answers it ----------
// The same numbers sectorLevel gives the duel, read as short facts and counters.
export function forecast(node, jump, heat = 0) {
  const L = sectorLevel(node, jump, heat), h = L.hive, el = h.elite || {};
  const facts = [
    `First swarm after ${h.firstWave} s, then every ${h.waveEvery} s`,
    `Swarm of ${h.waveStart} drones, growing ${Math.round((h.waveGrow - 1) * 100)} % each time`,
    `${L.spines.length} spine${L.spines.length === 1 ? '' : 's'} guard a ${L.coreHp.toLocaleString('en')} hull core`,
  ];
  const foes = [];
  if (el.amber > 0) foes.push({ name: ELITES[1].name, cls: 'amber', text: `${Math.round(el.amber * 100)} % of a swarm, ${ELITES[1].hp}x hull` });
  if (el.violet > 0) foes.push({ name: ELITES[2].name, cls: 'violet', text: `${Math.round(el.violet * 100)} % of a swarm, shielded` });
  if (L.armor > 0) foes.push({ name: 'Armoured drones', cls: 'arm', text: `every hit loses ${L.armor} damage` });
  const vr = h.variants || {};
  if (vr.aegis > 0) foes.push({ name: VARIANTS.aegis.name, cls: 'arm', text: `${Math.round(vr.aegis * 100)} % of a swarm, shield grows back: ${VARIANTS.aegis.answer}` });
  if (vr.splitter > 0) foes.push({ name: VARIANTS.splitter.name, cls: 'amber', text: `${Math.round(vr.splitter * 100)} % of a swarm, bursts into mites: ${VARIANTS.splitter.answer}` });
  if (h.raid) foes.push({ name: VARIANTS.raider.name + 's', cls: 'violet', text: `${h.raid.n} every ${h.raid.every} s hunt your miners: ${VARIANTS.raider.answer}` });
  if (L.mortars && L.mortars.length) foes.push({ name: 'Mortar', cls: 'arm', text: `${L.mortars.length} artillery spine${L.mortars.length > 1 ? 's' : ''}, outrange your ships: Spear hits them 50 % harder` });
  if (node.boss) foes.push({ name: 'The hive heart', cls: 'boss', text: 'spines grow back; shield cycle and guards below two thirds; last stand at a quarter' });
  const tips = [];
  if (node.boss) tips.push('Bring Mk III ships and keep Overdrive for the last stand, and hit the core while its shield is down.');
  if (L.armor > 0) tips.push('Small guns lose to armour: merge into Mk II and Mk III.');
  if (el.violet > 0) tips.push('Violet shields soak shots: save Overdrive for the swarm, kill them near your repair field.');
  else if (el.amber > 0) tips.push('Amber drones are tough: focus fire with the Spear formation.');
  if (h.waveStart >= 4 && !node.boss) tips.push(`Big swarms: Ring formation protects the mothership, recall the miners${capNote('recall')}.`);
  if (!tips.length) tips.push('A light hive: build miners first, then fighters, then break the spines.');
  return { L, facts, foes, tips, trait: TRAITS[node.trait] || null };
}

// ---------- the star map ----------
const NODE_PLANET = (n, won) => planetUrl(won ? 'won' : n.boss ? 'boss' : (n.type === 'fight' ? n.trait : n.type) || n.trait, 7);
function routeRow(run, jump) {
  const hist = run.history.map((h) => `<li class="done"><b>${esc(h.name)}</b><span>${h.won ? 'won' : 'lost'}, ${Math.round(h.t)} s</span></li>`);
  return hist.join('');
}
export function mapHtml(run, sim, view = {}) {
  const jump = run.jump, cur = run.map.flat().find((n) => n.id === run.nodeId);
  const heat = run.heat || 0;
  // the sector being fought now is the top line: live facts from the paused duel
  const here = cur ? forecast(cur, jump + 1, heat) : null;
  const pr = pressure(run), net = outpostNet(run);
  const left = `<section class="ov-sec"><h3>Route so far</h3><ol class="route">${routeRow(run, jump)}` +
    `<li class="now"><b>${esc(cur ? cur.name : '')}</b><span>fighting now, ${esc((TRAITS[cur && cur.trait] || { label: 'Boss' }).label)}</span></li></ol>` +
    `<div class="pressure"><span>Hive pressure</span><div class="bar"><i style="width:${Math.max(4, pr)}%"></i></div><b>${pr} %</b></div>` +
    `<p class="note">The hive spreads one column with every jump.</p></section>`;
  // the next three columns (a full map has more than fits)
  const next = run.map.slice(jump + 1, jump + 4).map((col, i) => {
    const c = jump + 1 + i, boss = col[0].boss;
    const lvl = c + 1;
    const nodes = col.map((n) => {
      if (!n.boss && n.type && !['fight', 'elite'].includes(n.type)) { // no fight here: say what the stop is
        return `<div class="nx"><img src="${NODE_PLANET(n, false)}" alt=""><div><b>${esc(NODE_TYPES[n.type].label)}</b><small>${esc(NODE_TYPES[n.type].text)}</small></div></div>`;
      }
      const f = forecast(n, lvl, heat), t = f.trait;
      return `<div class="nx ${n.boss ? 'boss' : ''}"><img src="${NODE_PLANET(n, false)}" alt=""><div><b>${boss ? esc(n.name) : esc((n.type === 'elite' ? 'Elite · ' : '') + t.label)}</b>` +
        `<small>${boss ? 'Act boss' : esc(t.text)}</small>` +
        `<ul>${f.facts.slice(1, 2).map((x) => `<li>${esc(x)}</li>`).join('')}${f.foes.map((x) => `<li class="${x.cls}">${esc(x.name)}: ${esc(x.text)}</li>`).join('')}</ul>` +
        `<em>${esc(f.tips[0])}</em></div></div>`;
    }).join('');
    const lbl = boss ? 'Boss' : `Sector ${c + 1}`;
    return `<div class="ncol"><h4>${lbl}<small>${boss ? 'the hive heart' : col.length + ' to choose from'}</small></h4>${nodes}</div>`;
  }).join('') || '<p class="note">This is the last fight. Win it and the act is yours.</p>';
  const midHere = here ? `<div class="ncol here"><h4>This sector<small>live</small></h4><div class="nx"><div>${sim ? fieldSvg(sim.units, 0) : ''}<ul>${here.facts.map((x) => `<li>${esc(x)}</li>`).join('')}${here.foes.map((x) => `<li class="${x.cls}">${esc(x.name)}: ${esc(x.text)}</li>`).join('')}</ul><em>${esc(here.tips[0])}</em></div></div></div>` : '';
  const mid = `<section class="ov-sec wide"><h3>What comes next</h3><div class="ncols">${midHere}${next}</div></section>`;
  const posts = `<section class="ov-sec"><h3>Outposts</h3>` + (net.length
    ? `<ul class="posts">${net.map((o) => `<li><b>${esc(o.name)}</b><span>${OUTPOST[o.type].name}, ${o.links} link${o.links === 1 ? '' : 's'}</span><i>${o.flow.toFixed(1)} ore/s</i></li>`).join('')}</ul><p class="total">Network total <b>${outpostFlow(run).toFixed(1)} ore per second</b> in every duel</p>`
    : '<p class="note">No outposts yet. Every sector you win becomes one and sends ore into the later duels.</p>') + '</section>';
  return `<div class="ov-head"><h2>Star map</h2><span class="sub">Act 1, jump ${jump + 1} of ${totalJumps(run)}</span></div><div class="ov-grid map">${left}${mid}${posts}</div>`;
}

// ---------- the live-duel map: the field, both hulls, the clock ----------
const SIZE = { mother: 6, core: 7, spine: 4, harvester: 4, brute: 5, elite: 4, heavy: 3, fighter: 2, miner: 2, drone: 2 };
export function fieldSvg(units, mine = 0) {
  const dots = units.map((u) => { const d = (SIZE[u.kind] || 2) * 2; const col = u.side === mine ? (u.kind === 'elite' ? '#ffd84a' : u.kind === 'miner' ? '#ffb347' : '#5ef0f0') : '#ff7aa8'; return `<rect x="${(u.x - d / 2).toFixed(0)}" y="${(u.y - d / 2).toFixed(0)}" width="${d}" height="${d}" fill="${col}"/>`; }).join('');
  return `<svg class="field" viewBox="0 0 640 360" shape-rendering="crispEdges" role="img" aria-label="Field overview"><rect width="640" height="360" fill="#0b0a14"/>${dots}</svg>`;
}
export function versusMapHtml(m, st, units, me) {
  const pct = (a, b) => Math.round(a / Math.max(1, b) * 100);
  return `<div class="ov-head"><h2>Duel map</h2><span class="sub">The live duel keeps running while this is open</span></div>` +
    `<div class="ov-grid vs"><section class="ov-sec wide">${fieldSvg(units, me)}</section>` +
    `<section class="ov-sec"><h3>You</h3><div class="pressure"><span>Hull</span><div class="bar own"><i style="width:${pct(m.motherHp, m.motherMax)}%"></i></div><b>${pct(m.motherHp, m.motherMax)} %</b></div><p class="total">Fleet power <b>${m.power}</b> · ore <b>${m.ore}</b></p></section>` +
    `<section class="ov-sec"><h3>Rival ${esc(st.rival || '')}</h3><div class="pressure"><span>Hull</span><div class="bar"><i style="width:${pct(m.rivalHp, m.rivalMax)}%"></i></div><b>${pct(m.rivalHp, m.rivalMax)} %</b></div><p class="total">Fleet power <b>${m.rivalPower}</b></p></section>` +
    `<section class="ov-sec"><h3>Clock</h3><p class="total">${m.sudden ? 'Sudden death: both hulls burn' : `Sudden death in <b>${m.suddenIn} s</b>`}</p></section></div>`;
}

// ---------- the inventory ----------
// One list of module slots, so the modules of PER-324 plug in here once: today the four mothership parts fill the slots.
export function moduleSlots(run) {
  return Object.entries(SHIP_PARTS).map(([id, P]) => {
    const l = (run.ship || {})[id] || 0, c = partCost(run, id);
    return { id, name: P.name, level: l, top: P.mods.length - 1, text: P.text[l], next: c === null ? '' : P.text[l + 1] };
  });
}
export function relics(run) {
  const out = (run.wishMods || []).map((m) => AI_WISHES.find((w) => JSON.stringify(w.yes) === JSON.stringify(m) || JSON.stringify(w.deal) === JSON.stringify(m))).filter(Boolean)
    .map((w) => ({ name: w.name, text: w.yesText }));
  if (MUTATORS[run.mutator]) out.push({ name: MUTATORS[run.mutator].name, text: MUTATORS[run.mutator].text });
  return out;
}
export function inventoryHtml(run, sim, m) {
  const slots = moduleSlots(run);
  const NEW = { swarmling: 'Swarmlings', dart: 'Darts', anvil: 'Anvils', longbow: 'Longbows', mender: 'Menders', raider: 'Raiders', hook: 'Hooks' }; // PER-339: the mothership's own ships, when it has any
  const fleet = ['fighter', 'heavy', 'elite'].map((k) => `<div class="mk ${k}"><img src="${spriteDataUrl(k, 3)}" alt=""><b>${m[k === 'fighter' ? 'fighters' : k === 'heavy' ? 'heavies' : 'elites']}</b><span>${MARK[k]}</span></div>`).join('') +
    Object.keys(NEW).filter((k) => m.ships && m.ships[k] > 0).map((k) => `<div class="mk ${k}"><img src="${spriteDataUrl(k, 3)}" alt=""><b>${m.ships[k]}</b><span>${NEW[k]}</span></div>`).join('') +
    `<div class="mk"><img src="${spriteDataUrl('miner', 3)}" alt=""><b>${m.miners}</b><span>miners</span></div>`;
  const cards = run.cards.length ? run.cards.map((id) => { const c = CARDS.find((x) => x.id === id); return `<div class="ic ${c.rarity}" title="${esc(c.text)}">${cardArt(id)}<b>${esc(c.name)}</b><small>${esc(c.text)}</small></div>`; }).join('') : '<p class="note">No cards yet. You pick one after every sector.</p>';
  const rel = relics(run);
  const mods = slots.map((s) => `<div class="slot"><small>${esc(s.name)}</small><span class="pips">${Array.from({ length: s.top + 1 }, (_, i) => `<i class="${i <= s.level ? 'on' : ''}"></i>`).join('')}</span><b>${esc(s.text)}</b></div>`).join('');
  const ups = FIELD_UPGRADES.map((u, i) => {
    const why = fieldBlocked(sim, u.id), cost = fieldCost(sim, u.id), poor = !why && m.ore < cost;
    return `<button class="up ${why ? 'done' : poor ? 'poor' : ''}" data-field="${u.id}" ${why ? 'disabled' : ''}><kbd>${cap('upg' + (i + 1))}</kbd><b>${esc(u.name)}</b><span>${esc(u.text)}</span>` +
      `<i>${why === 'bought' ? 'Fitted' : why ? esc(why) : `${cost} ore${poor ? ` (${cost - m.ore} short)` : ''}`}</i></button>`;
  }).join('');
  return `<div class="ov-head"><h2>Inventory</h2><span class="sub">The duel is paused</span></div>` +
    `<div class="ov-res"><div><b style="color:var(--ore)">${m.ore}</b><span>ore</span></div><div><b style="color:var(--gold)">${m.crystal}</b><span>crystal</span></div><div><b>${m.power}</b><span>fleet power</span></div></div>` +
    `<div class="ov-grid inv"><section class="ov-sec"><h3>Fleet</h3><div class="fleet4">${fleet}</div>` +
    `<h3>Modules</h3><div class="slots">${mods}</div></section>` +
    `<section class="ov-sec"><h3>Cards and relics</h3><div class="cards">${cards}</div>` +
    (rel.length ? `<ul class="rel">${rel.map((r) => `<li><b>${esc(r.name)}</b> ${esc(r.text)}</li>`).join('')}</ul>` : '<p class="note">No relics yet. Your AI chip offers them as wishes in the hangar.</p>') + `</section>` +
    `<section class="ov-sec wide"><h3>Upgrade now <small>fitted once each, every one makes the next cost ${FIELD_STEP} more</small></h3><div class="ups">${ups}</div></section></div>`;
}

// The key list (PER-345): built from the one key list, so it always matches the caps on the buttons.
export function helpHtml() {
  const cols = helpRows().map((g) => `<section class="ov-sec"><h3>${esc(g.group)}</h3><ul class="keylist">` +
    g.rows.map((r) => `<li><span class="caps">${r.caps.map((c) => `<kbd>${esc(c)}</kbd>`).join('')}</span><span>${esc(r.text)}</span></li>`).join('') + `</ul></section>`).join('');
  return `<div class="ov-head"><h2>Keys</h2><span class="sub">Press ${esc(cap('help'))} or ${esc(cap('close'))} to close</span></div><div class="ov-grid keys">${cols}</div>`;
}
