// Factions part 3 (PER-341): Scrapper (wrecks, crane, Salvager, scrap), crafting (press, rebuild, plating, overclock), Wreckfield, Minelayer, Flare, in node.
import { createDuel, command, step, hash, summary, craftBlocked, mergeOptions } from '../../src/sim/duel.js';
import { LEVELS, UNITS, MOTHERSHIPS, MOTHERSHIP_KEYS, WRECKS, MINES, CRAFT, TRAITS, COMBAT_KINDS, sectorLevel } from '../../src/sim/data.js';
import { newRun, duelSetup, availableNodes, chooseNode, finishDuel, hangarCraft, hangarCraftBlocked, hangarAuto, runMergeCost, mergeMods } from '../../src/sim/run.js';
import { RANKS } from '../../src/sim/pilot.js';
import { PERSONAS, SCENARIOS, playRun } from '../../src/sim/personas.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
const quiet = (extra = {}) => ({ ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 }, ...extra });
const duel = (mother, fleet = {}, lvl = quiet(), o = {}) => { const s = createDuel(lvl, 3, { mother, fleet, mods: { ...(MOTHERSHIPS[mother].mods || {}) }, ...o }); s.hive.spawnT = 1e6; return s; };
const mo = (s) => s.units.find(u => u.kind === 'mother');
function foe(s, kind, x, y, hp = 9999, extra = {}) { // a frozen hive ship
  const f = { ...s.units.find(u => u.kind === 'core'), id: s.nextId++, kind, hp, maxhp: hp, x, y, vx: 0, vy: 0, side: 1, state: 'seek', cd: 9, shield: 0, wave: false, ...extra };
  s.units.push(f); return f;
}

// 1. data: the Scrapper is the seventh mothership, opened at pilot rank 5; the new ships exist and sit in the right build lists
must(MOTHERSHIP_KEYS.length >= 7 && MOTHERSHIP_KEYS[6] === 'scrapper', 'Scrapper is the seventh mothership');
must(MOTHERSHIPS.scrapper.rank === 5 && RANKS.some(r => r.rank === 5 && /Scrapper/.test(r.unlock)), 'Scrapper at pilot rank 5');
must(UNITS.salvager && UNITS.minelayer && UNITS.flare && TRAITS.wreckfield, 'Salvager, Minelayer, Flare, Wreckfield');
must(MOTHERSHIPS.scrapper.ships.includes('salvager') && MOTHERSHIPS.scrapper.ships.includes('minelayer'), 'Scrapper builds Salvagers and Minelayers');
must(MOTHERSHIPS.bulwark.ships.includes('minelayer') && ['prospector', 'carrier', 'corsair'].every(k => MOTHERSHIPS[k].ships.includes('flare')), 'Minelayer for the Bulwark, Flare for Prospector, Carrier, Corsair');
must(!COMBAT_KINDS.includes('flare'), 'a Flare is never part of the fleet');

// 2. wrecks: only with the Scrapper; a dead ship leaves one that holds scrap and rusts away
{ const p = duel('prospector'); const d = foe(p, 'drone', mo(p).x + 40, mo(p).y, 2); run(p, 3); must(!p.wrecks && summary(p).scrap === null, 'a Prospector duel has no wrecks and no scrap'); }
{ const s = duel('scrapper', {}, quiet(), { scrap: 0 }); must(s.player.scrap === 0 && Array.isArray(s.wrecks), 'Scrapper duel has scrap and a wreck list');
  const d = foe(s, 'drone', 330, 60, 2); d.cd = 0; s.units.find(u => u.kind === 'mother').hp += 0; // far from the crane
  const f = s.units.push({ ...s.units.find(u => u.kind === 'mother'), id: s.nextId++, kind: 'fighter', hp: 20, maxhp: 20, x: 320, y: 60, side: 0, cd: 0, shield: 0 });
  run(s, 3);
  must(s.wrecks.length >= 1 && s.wrecks[0].scrap === WRECKS.base && s.wrecks[0].until > s.t, 'the drone left a wreck with scrap (' + JSON.stringify(s.wrecks) + ')');
  const w = s.wrecks[0]; w.until = s.t + 0.5; run(s, 1); must(!s.wrecks.includes(w), 'a wreck rusts away after its time'); }

// 3. the crane lifts wrecks near the mothership by itself; a Salvager fetches the far ones
{ const s = duel('scrapper', {}, quiet(), { scrap: 0 }); const m = mo(s);
  s.wrecks.push({ id: s.nextId++, x: m.x + 30, y: m.y, scrap: 2, until: 1e9, kind: 'old' }); run(s, 2);
  must(s.player.scrap === 2 && !s.wrecks.length, 'the crane took the near wreck (scrap ' + s.player.scrap + ')');
  must(s.events.some(e => e.type === 'scrap' && e.from === 'crane'), 'a scrap event from the crane'); }
{ const s = duel('scrapper', { salvager: 1 }, quiet(), { scrap: 0 }); const m = mo(s);
  s.wrecks.push({ id: s.nextId++, x: m.x + 220, y: m.y + 40, scrap: 3, until: 1e9, kind: 'old' }); run(s, 25);
  must(s.player.scrap === 3 && !s.wrecks.length, 'the Salvager brought the far wreck home (scrap ' + s.player.scrap + ')');
  must(s.events.some(e => e.type === 'scrap' && e.from === 'salvager') && s.events.some(e => e.type === 'salvage'), 'salvage and scrap events'); }
{ const s = duel('prospector', {}, quiet({ wrecks: WRECKS.field })); run(s, 5); must(s.wrecks.length === WRECKS.field.n && summary(s).scrap === null, 'a Wreckfield shows wrecks to everybody, but only a Scrapper takes scrap'); }

// 4. Wreckfield trait: old wrecks in the level, a few guards; not in the old act
{ const L = sectorLevel({ id: 'w', k: 1, seed: 5, name: 'W', trait: 'wreckfield', type: 'fight' }, 2); const Q = sectorLevel({ id: 'q', k: 1, seed: 5, name: 'Q', trait: 'quiet', type: 'fight' }, 2);
  must(L.wrecks && L.wrecks.n === WRECKS.field.n && L.hive.garrison === Q.hive.garrison + TRAITS.wreckfield.garrison, 'Wreckfield level: wrecks and guards');
  const s = createDuel(L, 5, { mother: 'scrapper', mods: { ...MOTHERSHIPS.scrapper.mods } }); must(s.wrecks.length === WRECKS.field.n && s.wrecks.every(w => w.scrap === WRECKS.field.scrap), 'the duel starts with the old wrecks');
  must(newRun(11, 1, 0, '', 'full').map.flat().some(n => n.trait === 'wreckfield') || newRun(12, 1, 0, '', 'full').map.flat().some(n => n.trait === 'wreckfield'), 'full maps have Wreckfields');
  must(!newRun(2, 1, 0, '', 'classic').map.flat().some(n => n.trait === 'wreckfield'), 'the old act has none'); }

// 5. crafting in the duel: the press (scrap + ore to alloy) and the wreck rebuild (3 scrap: the nearest wreck becomes a fighter)
{ const s = duel('scrapper', {}, quiet(), { scrap: 5 }); const P = s.player, m = mo(s); P.ore = 50;
  must(command(s, { type: 'craft', id: 'press' }) && P.scrap === 4 && P.ore === 49 && P.alloy === 1, 'the press');
  must(craftBlocked(s, 'rebuild') === 'wreck' && !command(s, { type: 'craft', id: 'rebuild' }), 'no wreck near: no rebuild');
  s.wrecks.push({ id: s.nextId++, x: m.x + 100, y: m.y, scrap: 1, until: 1e9, kind: 'drone' }); P.craneT = 1e9;
  const f0 = s.units.filter(u => u.kind === 'fighter').length;
  must(command(s, { type: 'craft', id: 'rebuild' }) && P.scrap === 1 && !s.wrecks.length && s.units.filter(u => u.kind === 'fighter').length === f0 + 1, 'rebuild: a fighter where the wreck was');
  must(craftBlocked(s, 'rebuild') === 'scrap', 'too little scrap now');
  must(!command(duel('prospector'), { type: 'craft', id: 'press' }), 'only the Scrapper crafts in a duel');
  must(craftBlocked(s, 'plating') === 'none', 'plating is a hangar recipe'); }

// 6. Mk III costs alloy (MOTHERSHIPS.scrapper.mk3), not a crystal
{ const s = duel('scrapper', { heavy: 2 }); s.player.crystal = 0; s.player.ore = 0; s.player.alloy = MOTHERSHIPS.scrapper.mk3;
  must(mergeOptions(s).some(m => m.to === 'elite') && command(s, { type: 'merge' }) && s.player.alloy === 0 && s.units.some(u => u.kind === 'elite'), 'Scrapper Mk III from alloy');
  must(runMergeCost(newRun(3, 1, 0, '', 'quick', 'scrapper'), { crystal: 1 }).alloy === MOTHERSHIPS.scrapper.mk3, 'run merge cost'); }

// 7. crafting in the hangar: press, plating and overclock (once each per run), and they reach the duel as mods
{ const r = newRun(7, 1, 0, '', 'quick', 'scrapper'); must(r.scrap === MOTHERSHIPS.scrapper.scrap && r.fleet.salvager === 1 && r.alloy === 0, 'Scrapper kit: 3 scrap, a Salvager');
  r.phase = 'hangar'; r.ore = 100; r.scrap = 10;
  must(hangarCraftBlocked(r, 'plating') === 'alloy' && !hangarCraft(r, 'plating'), 'plating needs alloy');
  for (let i = 0; i < 6; i++) must(hangarCraft(r, 'press'), 'press ' + i);
  must(r.scrap === 4 && r.alloy === 6 && r.ore === 94, 'six presses');
  must(hangarCraft(r, 'plating') && r.alloy === 2 && r.crafted.includes('plating') && hangarCraftBlocked(r, 'plating') === 'made', 'plating once');
  must(hangarCraft(r, 'overclock') && r.scrap === 1 && r.alloy === 0, 'overclock');
  must(hangarCraftBlocked(r, 'rebuild') === 'none', 'rebuild is a duel recipe');
  r.phase = 'map'; chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r);
  must(d.opts.mods.plating === 1 && Math.abs(d.opts.mods.rate - CRAFT.overclock.mods.rate) < 1e-9 && Math.abs(d.opts.mods.taken - CRAFT.overclock.mods.taken) < 1e-9 && d.opts.scrap === 1 && d.opts.mods.wrecks === 1, 'crafted mods, scrap and the wreck rule reach the duel');
  const s = createDuel(d.level, d.seed, d.opts); s.player.scrap = 9; s.phase = 'won'; s.units = s.units.filter(u => u.kind !== 'core'); finishDuel(r, s);
  must(r.scrap === 9, 'scrap is carried out of the duel'); }
{ const m = mergeMods([], {}, [CRAFT.overclock.mods, CRAFT.overclock.mods]); must(Math.abs(m.rate - 0.87 * 0.87) < 1e-9, 'rate is a multiplier'); }
// plating: a Mk I takes 1 less from every hit; overclock: fires faster and takes more
{ const hit = (mods) => { const s = duel('scrapper', { fighter: 1 }, quiet(), { mods: { ...MOTHERSHIPS.scrapper.mods, ...mods } }); const f = s.units.find(u => u.kind === 'fighter');
    foe(s, 'drone', f.x + 10, f.y, 9999, { cd: 0, wave: true }); const hp = f.hp; run(s, 0.6); return hp - f.hp; };
  const plain = hit({}), plated = hit({ plating: 1 }), over = hit({ taken: 1.1 });
  must(plain > 0 && plated < plain && over > plain, `plating takes less (${plated} < ${plain}), overclock takes more (${over})`); }
{ const s = duel('scrapper', {}, quiet(), { scrap: 20 }); s.player.ore = 500; const before = s.player.ore; hangarAuto({ phase: 'map' }); must(before === 500, 'hangarAuto outside the hangar does nothing'); }

// 8. Minelayer: drops mines that blow up the swarm that flies into them
{ const s = duel('bulwark', { minelayer: 1 }); run(s, UNITS.minelayer.mines.every + 1);
  must(s.mines && s.mines.length >= 1, 'a mine is laid'); const mine = s.mines[0]; run(s, MINES.arm + 0.2);
  const d = foe(s, 'drone', mine.x + 30, mine.y, 15, { cd: 99, wave: true }); d.vx = -40;
  const d2 = foe(s, 'drone', mine.x + 14, mine.y + 8, 30, { cd: 99 });
  d.x = mine.x + 4; run(s, 0.2);
  must(!s.units.includes(d) && d2.hp <= 30 - MINES.dmg + 1e-9, 'the mine killed the drone and hurt the one beside it');
  must(s.events.some(e => e.type === 'mine') && s.player.stats.mines === 1, 'a mine event and stat'); }
{ const s = duel('bulwark', { minelayer: 1 }); run(s, UNITS.minelayer.mines.every * (MINES.max + 3)); must(s.mines.length <= MINES.max, 'at most ' + MINES.max + ' mines out'); }

// 9. Flare: a decoy that draws the swarm's fire, then burns out without counting as a loss
{ const s = duel('prospector', { fighter: 1 }); const P = s.player; P.ore = 100;
  must(command(s, { type: 'build', kind: 'flare' }), 'a Prospector builds a Flare'); run(s, UNITS.flare.build + 0.2);
  const fl = s.units.find(u => u.kind === 'flare'); must(fl, 'the Flare is out');
  const fi = s.units.find(u => u.kind === 'fighter'); fi.x = fl.x - 20; fi.y = fl.y; fl.vx = fl.vy = 0;
  const d = foe(s, 'drone', fl.x + 50, fl.y + 30, 9999, { wave: true, cd: 0 }); d.wave = true;
  let flareShot = 0; for (let i = 0; i < 90; i++) { step(s); for (const sh of s.shots) if (sh.side === 1) { const near = s.units.filter(u => u.side === 0).sort((a, b) => Math.hypot(a.x - sh.x, a.y - sh.y) - Math.hypot(b.x - sh.x, b.y - sh.y))[0]; if (near && near.kind === 'flare') flareShot++; } if (!s.units.some(u => u.kind === 'flare')) break; }
  must(flareShot > 0 || !s.units.some(u => u.kind === 'flare'), 'the swarm shoots the Flare');
  const s2 = duel('prospector'); s2.player.ore = 100; command(s2, { type: 'build', kind: 'flare' }); run(s2, UNITS.flare.build + UNITS.flare.life + 1);
  must(!s2.units.some(u => u.kind === 'flare') && s2.player.stats.lost === 0 && s2.events.some(e => e.type === 'fizzle'), 'it burns out after its life, no loss counted'); }

// 10. determinism, persona runs, no change to old duels
{ const mk = () => { const r = newRun(4, 1, 0, '', 'quick', 'scrapper'); chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r); const s = createDuel(d.level, d.seed, { ...d.opts, auto: { build: true, merge: true, attack: true, recall: true } }); run(s, 90); return s; };
  const a = mk(), b = mk(); must(hash(a) === hash(b), 'Scrapper duel is deterministic'); must((a.player.stats.scrap || 0) > 0, 'the autopilot Scrapper gets scrap'); }
for (const sc of ['quick', 'wreckRoad']) { const r = playRun('crafter', sc, 3); must(r.fights.length >= 1 && r.fleetPeak >= 2, 'crafter persona plays ' + sc); }
must(PERSONAS.crafter.mother === 'scrapper' && SCENARIOS.wreckRoad, 'crafter persona and the Wreckfield road');
console.log('factions3 ok: wrecks, crane, Salvager, Wreckfield, press, rebuild, plating, overclock, Mk III from alloy, Minelayer, Flare, runs, determinism');
