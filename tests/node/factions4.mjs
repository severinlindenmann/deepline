// Factions part 4 (PER-342): Guild (credits, market, sector prices, Hauler and outpost cache, hired squads), Market sector, unlocks by pilot rank, in node.
import { createDuel, command, step, hash, summary } from '../../src/sim/duel.js';
import { LEVELS, UNITS, MOTHERSHIPS, MOTHERSHIP_KEYS, MARKET, HAUL, TRAITS, COMBAT_KINDS } from '../../src/sim/data.js';
import { newRun, duelSetup, availableNodes, chooseNode, finishDuel, marketPrice, hangarSell, hangarHire, hangarBuyShip, squadCost, shipCredits, outpostFlow, hangarAuto } from '../../src/sim/run.js';
import { RANKS, rankOf } from '../../src/sim/pilot.js';
import { PERSONAS, playRun } from '../../src/sim/personas.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
const quiet = (extra = {}) => ({ ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 }, ...extra });
const duel = (mother, fleet = {}, o = {}) => { const s = createDuel(quiet(), 3, { mother, fleet, mods: { ...(MOTHERSHIPS[mother].mods || {}), ...(o.mods || {}) }, ...o, ...(o.mods ? { mods: { ...(MOTHERSHIPS[mother].mods || {}), ...o.mods } } : {}) }); s.hive.spawnT = 1e6; return s; };
// a run that has just won its first duel: in the hangar
function hangar(mother, seed = 5, pick = (a) => a[0]) {
  const r = newRun(seed, 1, 0, '', 'full', mother); chooseNode(r, pick(availableNodes(r)).id);
  const d = duelSetup(r), s = createDuel(d.level, d.seed, d.opts); s.phase = 'won'; finishDuel(r, s); return { r, s, d };
}

// 1. data: eight motherships, the Guild opens at pilot rank 6 (the others as before), the first four are open from the start
must(MOTHERSHIP_KEYS.length === 8 && MOTHERSHIP_KEYS[7] === 'guild', 'eight motherships, the Guild last');
must(['prospector', 'bulwark', 'carrier', 'mind'].every(k => !MOTHERSHIPS[k].rank), 'four open from the start');
must(MOTHERSHIPS.foundry.rank === 2 && MOTHERSHIPS.corsair.rank === 3 && MOTHERSHIPS.scrapper.rank === 5 && MOTHERSHIPS.guild.rank === 6, 'unlock ranks 2, 3, 5, 6');
must(RANKS.some(r => r.rank === 6 && /Guild/.test(r.unlock)) && rankOf(10000).rank === 6, 'rank 6 lists the Guild');
for (const k of MOTHERSHIP_KEYS) { const M = MOTHERSHIPS[k]; must(!M.rank || RANKS.some(r => r.rank === M.rank && r.unlock.includes(M.name)), M.name + ' is named in its rank'); }
must(UNITS.hauler.cargo === 30 && UNITS.hauler.haul && UNITS.merc.hired && TRAITS.market, 'Hauler, mercenary, Market trait');
must(COMBAT_KINDS.includes('hauler') && COMBAT_KINDS.includes('merc'), 'both are fleet kinds');
must(MOTHERSHIPS.guild.ships.includes('hauler') && MOTHERSHIPS.guild.market && MOTHERSHIPS.guild.haul, 'Guild builds Haulers and trades');

// 2. the cache: only with the Guild; it fills from the outposts, a Hauler carries it home, without one it just waits
{ const p = duel('prospector'); must(!p.cache && summary(p).cache === null, 'a Prospector duel has no cache'); }
{ const s = duel('guild', { hauler: 1 }, { mods: { outFlow: 1 } }); must(s.cache && s.player.cache === 0 && summary(s).cache === 0, 'Guild duel has an empty cache');
  const ore0 = s.player.ore; run(s, 80);
  must((s.player.stats.outpost || 0) > 30, 'the Hauler brought the outposts\' ore home: ' + (s.player.stats.outpost || 0));
  must(s.player.cache <= HAUL.cap && s.units.some(u => u.kind === 'hauler'), 'the cache never overflows, the Hauler lives'); }
{ const s = duel('guild', {}, { mods: { outFlow: 1 } }); run(s, 120);
  must((s.player.stats.outpost || 0) === 0 && Math.abs(s.player.cache - HAUL.cap) < 1, 'without a Hauler the cache fills up and waits'); }
{ const s = duel('guild', { hauler: 1 }, { mods: { outFlow: 1 } }); const h = s.units.find(u => u.kind === 'hauler'); h.dead = true; run(s, 2); must(!s.units.some(u => u.kind === 'hauler'), 'a Hauler can die');
  const o = s.player.stats.outpost || 0; run(s, 60); must((s.player.stats.outpost || 0) === o && s.player.cache > 40, 'its cargo and the cache are not delivered without it'); }
{ const s = duel('guild', {}, { mods: { outFlow: 1 } }); s.player.ore = 100; must(command(s, { type: 'build', kind: 'hauler' }), 'the Guild builds a Hauler'); run(s, UNITS.hauler.build + 70); must((s.player.stats.outpost || 0) > 0, 'a new Hauler fetches the cache'); }
{ const p = duel('prospector'); p.player.ore = 100; must(!command(p, { type: 'build', kind: 'hauler' }), 'a Prospector cannot build a Hauler'); }

// 3. the Guild itself: weak gun, thin hull, credits
{ const s = duel('guild'); const m = s.units.find(u => u.kind === 'mother'); must(m.maxhp === MOTHERSHIPS.guild.hp && MOTHERSHIPS.guild.laser < 0.5, 'thin hull and a weak gun'); }
{ const r = newRun(5, 6, 0, '', 'full', 'guild'); must(r.credits === MOTHERSHIPS.guild.credits && r.fleet.hauler === 1 && r.hired === 0, 'Guild run: credits and a Hauler in the fleet');
  const o = newRun(5, 1, 0, '', 'full', 'prospector'); must(o.credits === undefined, 'other motherships have no credits'); }

// 4. prices: every sector has one in the swing, the same for the same seed, Market sectors pay 1.5; the boss has none
{ const a = newRun(9, 1, 0, '', 'full', 'guild'), b = newRun(9, 1, 0, '', 'full', 'prospector'), c = newRun(10, 1, 0, '', 'full', 'guild');
  const flat = (r) => r.map.flat().filter(n => !n.boss);
  must(flat(a).every(n => n.price >= MARKET.swing[0] - 1e-9 && n.price <= MARKET.swing[1] + 1e-9), 'every price in the swing');
  must(JSON.stringify(flat(a).map(n => n.price)) === JSON.stringify(flat(b).map(n => n.price)), 'the map does not depend on the mothership');
  must(JSON.stringify(flat(a).map(n => n.price)) !== JSON.stringify(flat(c).map(n => n.price)), 'another seed, other prices');
  must(new Set(flat(a).map(n => n.price)).size > 3, 'prices differ between sectors');
  must(a.map.flat().filter(n => n.boss).every(n => n.price === undefined), 'no price for the boss');
  let markets = 0; for (let seed = 1; seed <= 60; seed++) for (const n of newRun(seed, 1, 0, '', 'full').map.flat()) if (n.trait === 'market') { markets++; must(n.price === MARKET.trait && n.type === 'fight', 'Market sector: a fight, price ' + MARKET.trait); }
  must(markets > 20, 'Market sectors appear on the maps (' + markets + ' in 60 maps)'); }
{ const a = newRun(3, 1, 0, '', 'full').map.flat().filter(n => n.type === 'fight' && n.trait !== 'market').map(n => n.id), b = newRun(3, 1, 0, '', 'classic');
  must(!b.map.flat().some(n => n.trait === 'market' || n.price), 'the old act has no markets'); }

// 5. the hangar market: the Guild sells at the sector's price, others only at a Market sector; credits buy ships and a squad
{ const { r } = hangar('guild'); const n = r.map.flat().find(x => x.id === r.nodeId); r.ore = 100; r.credits = 0;
  const p = marketPrice(r); must(Math.abs(p - n.price) < 1e-9, 'the Guild gets the price of the sector');
  must(hangarSell(r) && r.ore === 100 - MARKET.sell && r.credits === Math.round(MARKET.sell * p * MARKET.rate), 'selling 20 ore pays price x 20 credits');
  r.ore = 5; must(hangarSell(r) && r.ore === 0, 'a last handful of ore sells too'); must(!hangarSell(r), 'nothing left to sell');
  r.credits = shipCredits('hauler') - 1; must(!hangarBuyShip(r, 'hauler'), 'not enough credits for a Hauler');
  r.credits = shipCredits('hauler') + shipCredits('fighter'); const h0 = r.fleet.hauler, f0 = r.fleet.fighter;
  must(hangarBuyShip(r, 'hauler') && hangarBuyShip(r, 'fighter') && r.fleet.hauler === h0 + 1 && r.fleet.fighter === f0 + 1 && r.credits === 0, 'credits buy a Hauler and a fighter');
  must(!hangarBuyShip(r, 'dart') && !hangarBuyShip(r, 'flare'), 'only what the Guild builds, and only fleet ships');
  r.credits = squadCost(r) * 3; must(hangarHire(r) && r.hired === MARKET.squad.n && hangarHire(r) && r.hired === 2 * MARKET.squad.n, 'two squads can wait'); must(!hangarHire(r), 'a third squad is too many'); }
{ // a hired squad fights one duel and is gone
  const { r } = hangar('guild'); r.credits = 500; hangarHire(r);
  must(r.hired === 3, 'a squad is waiting'); r.phase = 'map'; const next = availableNodes(r)[0]; chooseNode(r, next.id);
  const d = duelSetup(r); must(d.opts.hired === 3, 'the next duel gets it');
  const s = createDuel(d.level, d.seed, d.opts); must(s.units.filter(u => u.kind === 'merc' && u.side === 0).length === 3, 'three mercenaries start with the fleet');
  run(s, 3); s.phase = 'won'; finishDuel(r, s);
  must(r.hired === 0 && (r.fleet.merc || 0) === 0, 'after the duel they are gone, not in the fleet'); }
{ const r0 = newRun(11, 1, 0, '', 'full', 'prospector'); let found = null;
  for (let seed = 1; seed <= 40 && !found; seed++) { const r = newRun(seed, 1, 0, '', 'full', 'prospector'); const n = r.map[0].find(x => x.trait === 'market'); if (n) { chooseNode(r, n.id); const s = createDuel(duelSetup(r).level, 1, duelSetup(r).opts); s.phase = 'won'; finishDuel(r, s); found = r; } }
  must(found && marketPrice(found) === MARKET.trait, 'any mothership sells at a Market sector');
  found.ore = 60; found.credits = 0; must(hangarSell(found) && found.credits === Math.round(MARKET.sell * MARKET.trait), 'a Prospector sells there at 1.5');
  must(squadCost(found) === Math.round(MARKET.squad.cost * 1.5) && !hangarBuyShip(found, 'fighter'), 'a squad costs 50 % more outside the Guild, and no ships for credits');
  const { r } = hangar('prospector', 5, (a) => a.find(n => n.trait !== 'market') || a[0]); must(marketPrice(r) === 0 && !hangarSell(r), 'a Prospector cannot sell in an ordinary sector'); }

// 6. outposts pay more for the Guild
{ const a = hangar('guild', 5).r, b = hangar('prospector', 5).r; a.outposts = b.outposts = [{ id: 'x', trait: 'rich', type: 'drill' }, { id: 'y', trait: 'rich', type: 'drill' }];
  must(outpostFlow(a) > outpostFlow(b) * 1.2, 'Guild outposts pay more: ' + outpostFlow(a) + ' against ' + outpostFlow(b)); }

// 7. the one-click hangar and the bot plan keep a Guild run going; determinism
{ const { r } = hangar('guild'); r.ore = 200; hangarAuto(r); must(r.phase === 'hangar', 'one-click hangar works for the Guild'); }
{ const mk = () => { const r = newRun(4, 1, 0, '', 'quick', 'guild'); chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r); const s = createDuel(d.level, d.seed, { ...d.opts, auto: { build: true, merge: true, attack: true, recall: true } }); run(s, 90); return s; };
  must(hash(mk()) === hash(mk()), 'Guild duel is deterministic'); }
for (const sc of ['quick', 'standard']) { const r = playRun('trader', sc, 3); must(r.fights.length >= 1 && r.fleetPeak >= 2, 'trader persona plays ' + sc); must(playRun('trader', sc, 3).runHash === r.runHash, 'same seed, same run'); }
must(PERSONAS.trader.mother === 'guild' && PERSONAS.trader.faction === 'guild', 'trader persona is the Guild');
console.log('factions4 ok: eight motherships and rank unlocks, cache and Hauler, prices, Market sector, sell, buy, hire, outposts, runs, determinism');
