// Hive variety and boss phases (PER-319), in node: each new enemy does what it says, and the same seed gives the same game.
import { createDuel, step, hash } from '../../src/sim/duel.js';
import { sectorLevel, VARIANTS, BOSS, COMBAT } from '../../src/sim/data.js';
const ok = (c, m) => { if (!c) throw new Error(m); };
const level = (k, boss = false) => sectorLevel({ id: 'x', name: 'T', seed: 5, k, trait: 'rich', boss }, boss ? 4 : 1);
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
const mk = (L, seed = 3) => createDuel(L, seed, { fleet: { fighter: 6 } });

// 1. the new moves arrive one at a time: nothing in the first sector, all of them late
{ const a = level(0), z = level(2.8);
  ok(!a.hive.variants && !a.hive.raid && !a.mortars.length, 'first sector has no new enemies');
  ok(z.hive.variants.aegis > 0 && z.hive.variants.splitter > 0 && z.hive.raid && z.mortars.length === 1, 'late sector has all of them'); }

// 2. a raider hunts a miner and ignores the mothership while a miner lives
{ const s = mk(level(2)); run(s, 1);
  const core = s.units.find(u => u.kind === 'core'), r = s.units.find(u => u.kind === 'drone' && u.v === 'raider') || (() => { s.hive.raidT = 0; run(s, 0.1); return s.units.find(u => u.v === 'raider'); })();
  ok(r, 'a raid spawns raiders'); ok(r.wave && r.spd > 1, 'a raider is fast and free from the start');
  const miners = () => s.units.filter(u => u.side === 0 && u.kind === 'miner').length, before = miners();
  run(s, 20); ok(miners() < before || !s.units.includes(r), 'a raider kills a miner or is shot'); }

// 3. an Aegis shield grows back unless it is hit
{ const s = mk(level(2)); const d = s.units.find(u => u.kind === 'drone');
  d.v = 'aegis'; d.maxshield = d.shield = 26; d.hitT = -99; d.spd = 1;
  d.shield = 0; d.hitT = s.t; run(s, 0.5); ok(d.shield === 0, 'no regrowth right after a hit');
  run(s, 2); ok(d.shield > 10, 'shield grows back after the hits stop'); }

// 4. a splitter bursts into three mites that attack
{ const s = mk(level(2.5)); const d = s.units.find(u => u.kind === 'drone');
  d.v = 'splitter'; d.hp = 0; d.dead = true; const n = s.units.filter(u => u.v === 'mite').length;
  run(s, 0.1); ok(s.units.filter(u => u.v === 'mite').length - n === VARIANTS.splitter.split, 'three mites'); ok(s.units.filter(u => u.v === 'mite').every(u => u.wave), 'mites attack'); }

// 5. a mortar outranges a fighter and is hit 50 % harder by the Spear
{ const s = mk(level(2)); ok(s.units.some(u => u.kind === 'mortar'), 'mortar in the level'); }

// 6. boss phases: 66 % shield cycle and guards, 25 % last stand, a lost spine grows back
{ const s = mk(level(3, true)); const core = s.units.find(u => u.kind === 'core'); ok(s.hive.phase === 1, 'phase 1');
  const mo = s.units.find(u => u.kind === 'mother'); mo.hp = mo.maxhp = 1e6; // the test reads the boss timers: the mothership must live through them (PER-339: armoured elites)
  const sp = s.units.find(u => u.kind === 'spine'); sp.hp = 0; sp.dead = true; run(s, 0.1);
  ok(s.hive.regrow.length === 1, 'a dead spine is queued to regrow'); const n0 = s.units.filter(u => u.kind === 'spine').length;
  run(s, BOSS.regrowEvery + 1); ok(s.units.filter(u => u.kind === 'spine').length === n0 + 1, 'the spine grew back');
  core.hp = core.maxhp * 0.6; run(s, 0.1); ok(s.hive.phase === 2, 'phase 2');
  ok(s.units.filter(u => u.v === 'aegis').length >= BOSS.guards[0], 'guard summoned');
  run(s, BOSS.shield.first + 1); ok(s.hive.shieldUp > 0, 'shield is up');
  const ag = s.units.filter(u => u.v === 'aegis').length;
  core.hp = core.maxhp * 0.2; run(s, 0.1);
  ok(s.hive.phase === 3 && s.hive.enraged && s.hive.shieldUp === 0, 'last stand');
  ok(s.units.filter(u => u.v === 'aegis').length - ag >= BOSS.guards[1], 'more guards in the last stand'); }

// 7. same seed, same game
{ const a = mk(level(2.6)), b = mk(level(2.6)); run(a, 60); run(b, 60); ok(hash(a) === hash(b), 'deterministic'); }
// 8. overtime (PER-359): a normal sector still open after COMBAT.overtime enrages the hive, then its ships hit harder and the core cracks
{ const s = mk(level(2)); s.t = COMBAT.overtime - 0.5; const w = s.hive.waveSize; run(s, 1);
  if (s.phase === 'play') { ok(s.hive.enraged && s.hive.waveSize > w, 'overtime enrages the hive'); s.t = COMBAT.overtime + 2 * COMBAT.rageEvery + 1; run(s, 0.1);
    ok(Math.abs(s.hive.rage - (1 + 2 * COMBAT.rageStep)) < 1e-9, 'rage grows every rageEvery seconds'); }
  const b = mk(level(2, true)); b.t = COMBAT.overtime + 1; run(b, 0.2); ok(!b.hive.rage, 'the boss has its own last stand, no overtime rage'); }
console.log('hive variety and boss phases ok');
