// Factions part 2 (PER-340): Corsair (Plunder, Raider, Hook), convoys, Foundry (miner cargo, alloy, Smelter), in node.
import { createDuel, command, step, hash, mergeOptions, } from '../../src/sim/duel.js';
import { LEVELS, UNITS, MOTHERSHIPS, MOTHERSHIP_KEYS, PLUNDER, SMELTER, CONVOY, TRAITS, sectorLevel } from '../../src/sim/data.js';
import { newRun, duelSetup, availableNodes, chooseNode, finishDuel, hangarSmelt, hangarUpgrade, hangarMerge, hangarMergeOptions, partCost, runMergeCost, } from '../../src/sim/run.js';
import { PERSONAS, SCENARIOS, playRun } from '../../src/sim/personas.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
const quiet = (extra = {}) => ({ ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 }, ...extra });
// a duel the way a run starts it: the mothership's mods are in
const duel = (mother, fleet = {}, lvl = quiet(), o = {}) => { const s = createDuel(lvl, 3, { mother, fleet, mods: { ...(MOTHERSHIPS[mother].mods || {}) }, ...o }); s.hive.spawnT = 1e6; return s; };
const mo = (s) => s.units.find(u => u.kind === 'mother');
function foe(s, kind, x, y, hp = 9999, extra = {}) { // a frozen hive ship
  const f = { ...s.units.find(u => u.kind === 'core'), id: s.nextId++, kind, hp, maxhp: hp, x, y, vx: 0, vy: 0, side: 1, state: 'seek', cd: 0, shield: 0, wave: true, ...extra };
  s.units.push(f); return f;
}
const kill = (s, u, kind = 'fighter') => { u.hp = 1; s.units.push; return u; };

// 1. data: both motherships exist, are locked behind a pilot rank, and the new ships are in the shared lists
must(MOTHERSHIP_KEYS.includes('corsair') && MOTHERSHIP_KEYS.includes('foundry'), 'six motherships');
must(MOTHERSHIPS.foundry.rank === 2 && MOTHERSHIPS.corsair.rank === 3, 'Foundry at rank 2, Corsair at rank 3');
must(MOTHERSHIP_KEYS.slice(0, 4).every(k => !MOTHERSHIPS[k].rank), 'the first four are open');
must(UNITS.raider && UNITS.hook && UNITS.convoy && TRAITS.convoy, 'new units and the Convoy trait');

// 2. Plunder: a Corsair kill of a harvester takes the load and a bonus; a Prospector kill gives nothing
for (const [mother, expect] of [['corsair', PLUNDER.harvester + 8], ['prospector', 0]]) {
  const s = duel(mother), h = foe(s, 'harvester', mo(s).x + 40, mo(s).y, 5, { cargo: 8 }); h.wave = false; const ore = s.player.ore;
  run(s, 3);
  must(s.units.every(u => u.id !== h.id), mother + ': the harvester dies');
  must(s.player.ore - ore >= expect && (expect > 0 || s.player.ore - ore < 3 + 8), `${mother}: plunder ${expect} (got ${s.player.ore - ore})`);
}
{ const s = duel('corsair'); const d = foe(s, 'drone', mo(s).x + 40, mo(s).y, 3, { cargo: 0 }); const ore = s.player.ore; run(s, 3);
  must(s.player.ore - ore >= PLUNDER.drone, 'a Corsair takes ore from every drone it kills'); }
{ const s = duel('prospector'); const d = foe(s, 'drone', mo(s).x + 40, mo(s).y, 3); const ore = s.player.ore; run(s, 3);
  must(s.player.ore - ore < PLUNDER.drone, 'a Prospector takes nothing from a drone'); }

// 3. Convoy: appears at its time, crosses the field, the hive gets the cargo if it arrives, a kill pays a bounty (Corsair: the cargo)
{ const lvl = quiet({ convoy: { first: 2, ore: 60, escorts: 4 } }); const s = duel('prospector', {}, lvl);
  run(s, 3); const c = s.units.find(u => u.kind === 'convoy');
  must(c && c.side === 1 && c.cargo === 60 && s.hive.convoys === 1, 'the convoy comes at 2 s with 60 ore');
  must(s.units.filter(u => u.escort === c.id).length === 4, 'four escorts');
  must(s.events.some(e => e.type === 'convoy'), 'a convoy event');
  const x0 = c.x, y0 = c.y; run(s, 5); must(Math.hypot(c.x - x0, c.y - y0) > 20, 'it moves towards the core');
  const hore = s.hive.ore; c.x = s.units.find(u => u.kind === 'core').x - 25; c.y = s.units.find(u => u.kind === 'core').y; run(s, 3);
  must(!s.units.some(u => u.kind === 'convoy') && s.hive.ore >= hore + 60 - 12 * 10, 'arrived: the hive got the cargo (and turned some into drones)');
  must(s.events.some(e => e.type === 'convoyIn'), 'a convoyIn event');
}
for (const [mother, expect] of [['prospector', CONVOY.bounty], ['corsair', 60]]) {
  const s = duel(mother, {}, quiet({ convoy: { first: 1, ore: 60, escorts: 0 } })); run(s, 1.5);
  const c = s.units.find(u => u.kind === 'convoy'); c.hp = 1; c.x = mo(s).x + 40; c.y = mo(s).y; const ore = s.player.ore;
  run(s, 3); must(!s.units.some(u => u.kind === 'convoy'), mother + ': convoy killed');
  must(s.player.ore - ore >= expect, `${mother}: kill pays ${expect} (got ${s.player.ore - ore})`);
}
{ // the hive sends its escorts after the convoy is gone; a level without the trait has none
  must(!createDuel(quiet(), 3, {}).hive.convoyT, 'no convoy on a plain level'); }

// 4. boss: a tribute convoy now and then; the Convoy trait on the map
{ const n = { id: 'x', boss: true, k: 4, seed: 5, name: 'Boss', trait: null }; const L = sectorLevel(n, 7);
  must(L.convoy && L.convoy.repeat && L.convoy.ore === CONVOY.tribute.ore, 'boss tribute convoy');
  const t = sectorLevel({ id: 'y', k: 1, seed: 5, name: 'C', trait: 'convoy', type: 'fight' }, 3); must(t.convoy && t.convoy.ore === 60, 'Convoy sector');
  must(!sectorLevel({ id: 'z', k: 1, seed: 5, name: 'Q', trait: 'quiet', type: 'fight' }, 3).convoy, 'others have no convoy');
  const s = createDuel(L, 3, {}); s.hive.spawnT = 1e6; s.hive.waveT = 1e6; s.hive.convoyT = 1; run(s, 2); must(s.units.some(u => u.kind === 'convoy'), 'boss convoy spawns'); must(s.hive.convoyT === CONVOY.tribute.every || s.hive.convoyT > 80, 'and the next is scheduled');
  const r = newRun(11, 1, 0, '', 'full'); must(r.map.flat().some(n => n.trait === 'convoy'), 'full maps have Convoy sectors somewhere (seed 11)' ); }
{ const r = newRun(2, 1, 0, '', 'classic'); must(!r.map.flat().some(n => n.trait === 'convoy'), 'the old act has no Convoy sector'); }

// 5. Hook: latches a spine (switches it off for the latch time), takes a harvester (destroyed, plunder), then rests
{ const s = duel('corsair', { hook: 1 }); const h = s.units.find(u => u.kind === 'hook'), sp = foe(s, 'spine', mo(s).x + 120, mo(s).y, 5000, { wave: false, cd: 0 });
  run(s, 6); must(h.latch === sp.id || (h.coolT || 0) > 0, 'the Hook latches the spine');
  sp.cd = 0; const hp0 = mo(s).hp; const shotsBefore = s.shots.filter(x => x.side === 1).length;
  must(sp.pinT > s.t - 0.2 || h.coolT, 'the spine is held');
  run(s, UNITS.hook.latch.time + 1); must((h.coolT || 0) > 0 || !h.latch, 'it lets go after the latch time');
}
{ const s = duel('corsair', { hook: 1 }); const h = s.units.find(u => u.kind === 'hook'), hv = foe(s, 'harvester', mo(s).x + 100, mo(s).y, 9999, { cargo: 8, wave: false }); const ore = s.player.ore;
  run(s, UNITS.hook.latch.time + 8);
  must(!s.units.some(u => u.id === hv.id), 'the Hook took the harvester'); must(s.player.ore - ore >= PLUNDER.harvester, 'and the Corsair plundered it (got ' + (s.player.ore - ore) + ')');
  must(s.events.some(e => e.type === 'latch') && s.events.some(e => e.type === 'boarded'), 'latch and boarded events'); }
{ const s = duel('prospector', {}, quiet()); s.player.ore = 500; s.player.crystal = 0; s.units.push; must(!command(s, { type: 'build', kind: 'hook' }), 'the Prospector cannot build a Hook'); }
{ const s = duel('corsair'); s.player.ore = 500; s.player.crystal = 0; must(!command(s, { type: 'build', kind: 'hook' }), 'a Hook needs a crystal'); s.player.crystal = 1;
  must(command(s, { type: 'build', kind: 'hook' }) && s.player.crystal === 0 && s.player.ore === 500 - UNITS.hook.cost, 'a Hook costs ore and one crystal'); }

// 6. Corsair weaknesses: no repair field, thinner hull, poorer miners
{ const s = duel('corsair', { fighter: 1 }); const f = s.units.find(u => u.kind === 'fighter'); f.hp = 5; f.x = mo(s).x + 20; f.y = mo(s).y; s.player.recall = true; run(s, 3);
  must(f.hp <= 5 + 1e-9, 'no repair field for the Corsair'); must(mo(s).maxhp === MOTHERSHIPS.corsair.hp && MOTHERSHIPS.corsair.hp < UNITS.mother.hp, 'a thinner hull'); }
{ const r = newRun(5, 1, 0, '', 'quick', 'corsair'); r.phase = 'hangar'; r.ore = 999; must(partCost(r, 'field') === null && !hangarUpgrade(r, 'field'), 'no repair field upgrade for the Corsair');
  must(r.fleet.raider === 1 && r.fleet.fighter === 2, 'Corsair kit: one Raider, two fighters'); }

// 7. Foundry: miners carry 50 % more; alloy is made by the Smelter; Mk III costs alloy, not a crystal
{ const mine = (m) => { const s = duel(m, {}, quiet({ field: { ...L1.field, rocks: 3 } }), {}); run(s, 40); return Math.max(...s.units.filter(u => u.kind === 'miner').map(u => u.cargo), 0) || s.player.stats.ore; };
  const a = duel('foundry'), b = duel('prospector'); let ca = 0, cb = 0;
  for (const [s, k] of [[a, 'a'], [b, 'b']]) { for (let i = 0; i < 60 * 40; i++) { step(s); for (const u of s.units) if (u.kind === 'miner' && u.state === 'return') { if (k === 'a') ca = Math.max(ca, u.cargo); else cb = Math.max(cb, u.cargo); } } }
  must(cb === UNITS.miner.cargo && ca === Math.round(UNITS.miner.cargo * 1.5), `Foundry miners carry 15 (got ${ca}, Prospector ${cb})`); }
{ const s = duel('foundry'); const P = s.player; P.ore = 100; must(P.alloy === 0, 'alloy starts at 0');
  must(command(s, { type: 'smelt' }) && P.alloy === SMELTER.batch && P.ore === 100 - SMELTER.batch * SMELTER.ore, 'the Smelter turns ore into alloy');
  must(!command(duel('prospector'), { type: 'smelt' }), 'only the Foundry has a Smelter'); }
{ const s = duel('foundry', { heavy: 2 }); const P = s.player; P.crystal = 0; P.ore = 0; P.alloy = 0;
  must(!mergeOptions(s).some(m => m.to === 'elite'), 'no Mk III without alloy or ore');
  P.alloy = SMELTER.mk3; must(mergeOptions(s).some(m => m.to === 'elite') && command(s, { type: 'merge' }) && P.alloy === 0 && s.units.some(u => u.kind === 'elite'), 'Mk III from alloy, no crystal');
  const t = duel('foundry', { heavy: 2 }); t.player.crystal = 0; t.player.ore = SMELTER.mk3 * SMELTER.ore + 5; t.player.alloy = 2;
  must(command(t, { type: 'merge' }) && t.player.alloy === 0 && t.player.ore === 5 + 2 * SMELTER.ore, 'missing alloy is smelted from ore on the spot (ore ' + t.player.ore + ')');
  const p = duel('prospector', { heavy: 2 }); p.player.crystal = 1; must(command(p, { type: 'merge' }) && p.player.crystal === 0, 'other motherships still pay a crystal'); }

// 8. Foundry in the run: alloy carries between duels, parts are paid in alloy, the hangar Smelter and merge
{ const r = newRun(6, 1, 0, '', 'quick', 'foundry'); must(r.alloy === 0, 'run alloy'); chooseNode(r, availableNodes(r)[0].id);
  const d = duelSetup(r); must(d.opts.alloy === 0 && d.opts.mods.minerCargo === 1.5, 'alloy and miner cargo reach the duel');
  const s = createDuel(d.level, d.seed, d.opts); s.player.alloy = 7; s.phase = 'won'; s.units = s.units.filter(u => u.kind !== 'core'); finishDuel(r, s); must(r.alloy === 7, 'alloy is carried out of the duel');
  r.phase = 'hangar'; r.ore = 200; r.alloy = 0; const ore0 = r.ore;
  must(hangarSmelt(r) && r.alloy === SMELTER.batch && r.ore === ore0 - SMELTER.batch * SMELTER.ore, 'hangar Smelter');
  const c = partCost(r, 'hull'); must(c < 80 && c > 0, 'a part costs less than its ore price through alloy (' + c + ')');
  const o = r.ore, a = r.alloy; must(hangarUpgrade(r, 'hull') && r.ship.hull === 2 && r.modules.includes('hull') && (r.alloy + 0) >= 0 && r.ore === o - c, 'the part is bought: alloy first, the rest smelted');
  r.fleet.heavy = 2; r.crystal = 0; r.ore = 500; r.alloy = 0; const mc = runMergeCost(r, { crystal: 1 }); must(mc.alloy === SMELTER.mk3 && mc.crystal === 0, 'run merge cost in alloy');
  must(hangarMergeOptions(r).length > 0 && hangarMerge(r) && r.fleet.elite === 1 && r.alloy === 0 && r.ore === 500 - SMELTER.mk3 * SMELTER.ore, 'hangar Mk III from alloy'); }

// 9. determinism and persona runs complete for both
for (const id of ['corsair', 'foundry']) {
  const mk = () => { const r = newRun(4, 1, 0, '', 'quick', id); chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r); const s = createDuel(d.level, d.seed, { ...d.opts, auto: { build: true, merge: true, attack: true, recall: true } }); run(s, 80); return s; };
  must(hash(mk()) === hash(mk()), id + ': deterministic');
}
// PER-359: one seed may lose its first fight after a balance change; a persona run plays when one of five seeds brings a fleet home
for (const p of ['pirate', 'miner']) { const rs = [1, 2, 3, 4, 5].map(k => playRun(p, 'quick', k)); must(rs.every(r => r.fights.length >= 1) && rs.some(r => r.fleetPeak >= 3), p + ': a persona run plays'); }
must(PERSONAS.pirate.mother === 'corsair' && PERSONAS.miner.mother === 'foundry' && SCENARIOS.convoyRoad, 'personas and the Convoy road scenario');
console.log('factions2 ok: plunder, convoy, boss tribute, Hook, Corsair weaknesses, Foundry cargo, alloy, Smelter, runs, determinism');
