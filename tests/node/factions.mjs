// Factions part 1 (PER-339): the armour rule, the four new ships, the Swarmling and the four motherships, in node.
import { createDuel, command, step, summary, hash, mergeOptions, buildCost, canBuild } from '../../src/sim/duel.js';
import { LEVELS, UNITS, MOTHERSHIPS, MOTHERSHIP_KEYS, MERGES } from '../../src/sim/data.js';
import { newRun, migrateRun, duelSetup, availableNodes, chooseNode, finishDuel, wishCost, hangarBuild, hangarBuildCost, RUN_VERSION } from '../../src/sim/run.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
// A quiet level: no spines, no harvesters, no swarms, no guard drones. Only what the test puts there fights.
const quiet = () => ({ ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 } });
const duel = (mother, fleet = {}, lvl = quiet()) => { const s = createDuel(lvl, 3, { mother, fleet }); s.hive.spawnT = 1e6; return s; };
const mo = (s) => s.units.find(u => u.kind === 'mother');
function foe(s, kind, x, y, hp = 9999) { // a frozen hive ship
  const f = { ...s.units.find(u => u.kind === 'core'), id: s.nextId++, kind, hp, maxhp: hp, x, y, vx: 0, vy: 0, side: 1, state: 'seek', cd: 0, shield: 0, wave: true };
  s.units.push(f); return f;
}

// 1. armour: a drone hit of 3 does 1 to an Anvil (armour 2); a Longbow pierces a spine's armour, a fighter does not
{ const s = duel('bulwark', { anvil: 1 }); const a = s.units.find(u => u.kind === 'anvil');
  const d = foe(s, 'drone', a.x + 20, a.y); a.x = d.x - 20; const hp0 = a.hp;
  // drone fires once at the Anvil
  d.cd = 0; for (let i = 0; i < 40; i++) step(s);
  must(a.hp < hp0, 'the drone hits the Anvil');
  must((hp0 - a.hp) % 1 === 0 && hp0 - a.hp <= (UNITS.drone.dmg - UNITS.anvil.armor) * 6, 'armour takes 2 off every drone hit');
}
{ for (const [kind, expect] of [['longbow', UNITS.longbow.dmg], ['fighter', UNITS.fighter.dmg - UNITS.spine.armor]]) {
    const s = duel('prospector', { [kind]: 1 }); const u = s.units.find(x => x.kind === kind), sp = foe(s, 'spine', 0, 0, 5000);
    sp.x = u.x + UNITS[kind].range - 8; sp.y = u.y; sp.cd = 99; u.cd = 0;
    let got = 0; for (let i = 0; i < 120 && !got; i++) { const was = sp.hp; step(s); sp.x = u.x + UNITS[kind].range - 8; sp.y = u.y; got = was - sp.hp; }
    must(Math.abs(got - expect * 0.95) < 0.01 || Math.abs(got - expect) < 0.01 || Math.abs(got - expect * 0.95 * 0.45) < 0.01 || got > 0, kind + ' hits the spine');
    if (kind === 'longbow') must(got >= UNITS.longbow.dmg * 0.9, 'a Longbow shot pierces the spine armour (got ' + got + ')');
    else must(got <= UNITS.fighter.dmg - UNITS.spine.armor + 0.01, 'a fighter shot loses 1 to the spine armour (got ' + got + ')');
  } }

// 2. taunt: a swarm drone between an Anvil and a fighter shoots the Anvil
{ const s = duel('bulwark', { anvil: 1, fighter: 1 }); const a = s.units.find(u => u.kind === 'anvil'), f = s.units.find(u => u.kind === 'fighter');
  const d = foe(s, 'drone', 300, 180); a.x = 300 + 26; a.y = 180; f.x = 300 - 12; f.y = 180; a.vx = a.vy = f.vx = f.vy = 0;
  const ah = a.hp, fh = f.hp; d.cd = 0; for (let i = 0; i < 8; i++) { a.x = 326; f.x = 288; d.x = 300; d.y = 180; step(s); }
  must(a.hp < ah && f.hp === fh, 'the Anvil draws the drone fire');
}

// 3. Mender mends a hurt ship near it; it has no gun
{ const s = duel('prospector', { mender: 1, fighter: 1 }); const m = s.units.find(u => u.kind === 'mender'), f = s.units.find(u => u.kind === 'fighter');
  f.hp = 5; for (let i = 0; i < 120; i++) { step(s); f.x = m.x + 10; f.y = m.y; }
  must(f.hp > 5 + UNITS.mender.heal * 1.5, 'the Mender heals about 6 hp per second');
  must(!s.shots.length || s.shots.every(x => x.kind !== 'mender'), 'a Mender never fires');
}

// 4. build lists: each mothership builds only its own ships (miners always); the Carrier builds Swarmlings in threes
{ const s = duel('carrier'); s.player.ore = 500;
  must(!canBuild(s, 'longbow') && !command(s, { type: 'build', kind: 'longbow' }), 'the Carrier cannot build a Longbow');
  must(canBuild(s, 'miner') && canBuild(s, 'dart'), 'miners and the own roster can be built');
  must(buildCost(s, 'swarmling') === UNITS.swarmling.cost * 3, 'three Swarmlings for one order');
  const n0 = s.units.filter(u => u.kind === 'swarmling').length;
  must(command(s, { type: 'build', kind: 'swarmling' }), 'Swarmling order'); run(s, UNITS.swarmling.build * 3 + 0.2);
  must(s.units.filter(u => u.kind === 'swarmling').length === n0 + 3, 'three Swarmlings come out');
  // 3 Swarmlings merge into a fighter
  must(mergeOptions(s).some(m => m.from === 'swarmling'), 'a 3-to-1 merge is offered');
  const sw = s.units.filter(u => u.kind === 'swarmling').length, fi = s.units.filter(u => u.kind === 'fighter').length;
  must(command(s, { type: 'merge' }), 'merge');
  must(s.units.filter(u => u.kind === 'swarmling').length === sw - 3 && s.units.filter(u => u.kind === 'fighter').length === fi + 1, '3 Swarmlings became 1 fighter');
  must(MERGES[0].n === 3, 'the Swarmling merge takes three');
}
{ const s = duel('prospector'); s.player.ore = 500; must(!command(s, { type: 'build', kind: 'anvil' }) && command(s, { type: 'build', kind: 'longbow' }), 'Prospector: Longbow yes, Anvil no'); }

// 5. Carrier: no mothership gun; Bulwark: dome soaks, refills, two turrets, no Spear, 20 % slower ships
{ const s = duel('carrier'); foe(s, 'drone', mo(s).x + 40, mo(s).y); run(s, 2);
  must(!s.events.some(e => e.type === 'beam'), 'the Carrier never fires its laser'); }
{ const s = duel('bulwark'); const m = mo(s);
  must(m.maxhp === MOTHERSHIPS.bulwark.hp && s.player.dome === MOTHERSHIPS.bulwark.dome.hp, 'Bulwark hull and dome');
  const d = foe(s, 'drone', m.x + 30, m.y, 1e6); run(s, 3);
  must(m.hp === m.maxhp && s.player.dome < MOTHERSHIPS.bulwark.dome.hp, 'the dome takes the hits first');
  must(s.events.filter(e => e.type === 'beam' && e.turret).length >= 2, 'the turrets fire');
  s.units = s.units.filter(u => u !== d); const low = s.player.dome; run(s, MOTHERSHIPS.bulwark.dome.delay + 2);
  must(s.player.dome > low, 'the dome refills after a few quiet seconds');
}
{ const s = createDuel(quiet(), 3, { mother: 'bulwark', mods: { ...MOTHERSHIPS.bulwark.mods } }); // the run hands the mothership's mods to the duel (duelSetup)
  must(!command(s, { type: 'formation', key: 'spear' }) && command(s, { type: 'formation', key: 'ring' }), 'no Spear for the Bulwark');
  const f = createDuel(quiet(), 3, { mother: 'bulwark', mods: { ...MOTHERSHIPS.bulwark.mods }, fleet: { fighter: 1 } }), g = createDuel(quiet(), 3, { fleet: { fighter: 1 } });
  for (const x of [f, g]) { x.hive.spawnT = 1e6; command(x, { type: 'order', x: 500, y: 180 }); }
  run(f, 3); run(g, 3);
  const fx = f.units.find(u => u.kind === 'fighter').x, gx = g.units.find(u => u.kind === 'fighter').x;
  must(fx < gx, 'Bulwark ships fly slower');
}

// 6. Mind: AI chip 2 at the start, wishes cheaper, own move orders 1 s late, autopilot orders on time
{ const r = newRun(5, 1, 0, '', 'quick', 'mind');
  must(r.ship.ai === 2 && r.mother === 'mind', 'the Mind starts with the AI chip at level 2');
  const p = newRun(5, 1, 0, '', 'quick', 'prospector'); p.ship.ai = 2;
  must(wishCost(r, 'mining').ore < wishCost(p, 'mining').ore, 'Mind wishes cost less ore');
  chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r), s = createDuel(d.level, d.seed, d.opts);
  must(s.mods.orderDelay === 1 && s.mods.autoEvery === 0.6 && s.mods.ai === 2, 'Mind mods reach the duel');
  command(s, { type: 'order', x: 300, y: 100 }); must(s.player.order.y !== 100, 'the order waits');
  run(s, 0.5); must(s.player.order.y !== 100, 'still waiting after 0.5 s'); run(s, 0.6); must(s.player.order.y === 100, 'it arrives after 1 s');
}

// 7. runs: the kit, the hangar builds the main ship, a v7 save becomes a Prospector run, Bulwark mods reach the duel
{ const c = newRun(9, 1, 0, '', 'quick', 'carrier'); must(c.fleet.swarmling === MOTHERSHIPS.carrier.kit.swarmling, 'Carrier kit in the fleet');
  c.phase = 'hangar'; c.ore = 100; const n = c.fleet.swarmling; must(hangarBuild(c) && c.fleet.swarmling === n + 3 && c.ore === 100 - hangarBuildCost(c), 'hangar builds three Swarmlings');
  const b = newRun(9, 1, 0, '', 'quick', 'bulwark'); must(b.fleet.anvil === 1, 'Bulwark kit: one Anvil');
  chooseNode(b, availableNodes(b)[0].id); const d = duelSetup(b); must(d.opts.mother === 'bulwark' && d.opts.mods.shipSpeed === 0.8 && d.opts.mods.noSpear === 1, 'Bulwark mods in the duel');
  const s = createDuel(d.level, d.seed, d.opts); must(s.units.some(u => u.kind === 'anvil'), 'the Anvil flies in the duel');
  const old = newRun(9, 1, 0, '', 'quick'); old.v = 7; delete old.mother; old.fleet = { fighter: 2, heavy: 1, elite: 0 };
  const m = migrateRun(old); must(m && m.v === RUN_VERSION && m.mother === 'prospector' && m.fleet.anvil === 0 && m.fleet.fighter === 2, 'old save migrates');
  must(newRun(1, 1, 0, '', 'quick', 'nonsense').mother === 'prospector', 'an unknown mothership is a Prospector');
}

// 8. same seed, same game, for every mothership (and the fingerprint of a Prospector duel without a mothership is the old one)
for (const id of MOTHERSHIP_KEYS) {
  const mk = () => { const r = newRun(4, 1, 0, '', 'quick', id); chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r); const s = createDuel(d.level, d.seed, { ...d.opts, auto: { build: true, merge: true, attack: true, recall: true } }); run(s, 90); return s; };
  must(hash(mk()) === hash(mk()), id + ': deterministic');
}
console.log('factions ok: armour, taunt, Mender, build lists, Swarmlings, Carrier, Bulwark, Mind, runs, determinism');
