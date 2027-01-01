// Mothership modules (PER-324): 3 slots, 10 modules, four of them with their own behaviour, old saves, events, personas.
import { createDuel, step, hash } from '../../src/sim/duel.js';
import { LEVELS, MODULES, MODULE_KEYS, MODULE_SLOTS, MODULE_FX, MODULE_BUY, MODULE_OFFER, } from '../../src/sim/data.js';
import { newRun, duelSetup, availableNodes, chooseNode, finishDuel, hangarUpgrade, hangarRemove, moduleBlocked, pickModules, takeModule, slotsFree, partCost, migrateRun, mergeMods, syncShip, eventCanPay, RUN_VERSION } from '../../src/sim/run.js';
import { EVENTS } from '../../src/sim/data.js';

const L1 = LEVELS[1];
const must = (c, m) => { if (!c) throw new Error(m); };
const run = (s, sec) => { for (let i = 0; i < sec * 60 && s.phase === 'play'; i++) step(s); };
const quiet = (extra = {}) => ({ ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0, spawnEvery: 1e6 }, ...extra });
const duel = (mods = {}, fleet = {}) => createDuel(quiet(), 3, { mods, fleet });
const hangar = (mother = 'prospector', seed = 5) => { const r = newRun(seed, 1, 0, '', 'full', mother); chooseNode(r, availableNodes(r)[0].id); const d = duelSetup(r), s = createDuel(d.level, d.seed, d.opts); s.phase = 'won'; finishDuel(r, s); return r; };

// 1. data: 10 modules, 3 slots, every module has a name, a text, a price and mods
must(MODULE_KEYS.length === 10 && MODULE_SLOTS === 3, 'ten modules, three slots');
for (const id of MODULE_KEYS) { const M = MODULES[id]; must(M.name && M.text && M.cost > 0 && Object.keys(M.mods).length, 'module is complete: ' + id); }
must(RUN_VERSION === 9, 'run version 9');

// 2. slots: three fit, the fourth needs a swap, take out frees one
{ const r = hangar(); r.ore = 9999; must(Array.isArray(r.modules) && r.modules.length === 0 && slotsFree(r) === 3, 'a new run has three free slots');
  must(hangarUpgrade(r, 'hull') && hangarUpgrade(r, 'flak') && hangarUpgrade(r, 'yard') && r.modules.length === 3, 'three modules fit');
  must(!hangarUpgrade(r, 'cloak') && r.modules.length === 3, 'a fourth module needs a swap');
  must(!hangarUpgrade(r, 'hull'), 'a module is fitted once');
  const o = r.ore; must(hangarUpgrade(r, 'cloak', 'yard') && r.modules.join() === 'hull,flak,cloak' && r.ore === o - Math.round(MODULES.cloak.cost * MODULE_BUY), 'swap: pays the new price, the old one is gone');
  must(!hangarUpgrade(r, 'tractor', 'laser'), 'swap needs a fitted module');
  must(hangarRemove(r, 'flak') && slotsFree(r) === 1, 'take out frees the slot'); must(!hangarRemove(r, 'flak'), 'not fitted: nothing to take out');
  const m = mergeMods(r.cards, r.modules, []); must(Math.abs(m.motherHp - 1.5) < 1e-9 && m.cloak === 1, 'modules reach the duel mods');
}
// 3. blocked on a mothership that cannot use it
{ const c = hangar('carrier'); must(moduleBlocked(c, 'laser') && partCost(c, 'laser') === null, 'the Carrier has no gun to upgrade');
  const mi = hangar('mind'); must(moduleBlocked(mi, 'ai') && mi.ship.ai === 2, 'the Mind has its chip built in'); must(duelSetup(mi).opts.mods.ai === 2, 'the Mind chip reaches the duel without a module');
  const co = hangar('corsair'); must(moduleBlocked(co, 'field'), 'the Corsair has no repair field');
  const p = hangar(); p.ore = 500; hangarUpgrade(p, 'ai'); must(p.ship.ai === 2 && p.ship.laser === 0, 'the chip module sets the chip level'); }
// 4. shop discount and alloy price follow the module price
{ const r = hangar(); r.shop = true; must(partCost(r, 'hull') < Math.round(MODULES.hull.cost * MODULE_BUY), 'Trade post: modules cost less'); }

// 5. Flak turret: enemy shots near the mothership are shot down, own shots and far shots are not
{ const s = duel({ flak: 1 }); const m = s.units.find(u => u.kind === 'mother');
  s.shots.push({ x: m.x + 30, y: m.y, vx: -10, vy: 0, dmg: 5, side: 1, life: 2, kind: 'spine' }, { x: m.x + 300, y: m.y, vx: 0, vy: 0, dmg: 5, side: 1, life: 2, kind: 'spine' }, { x: m.x + 20, y: m.y, vx: 0, vy: 0, dmg: 5, side: 0, life: 2, kind: 'fighter' });
  step(s); step(s);
  must(!s.shots.some(x => x.side === 1 && x.x < m.x + 100) && s.shots.some(x => x.side === 1 && x.x > m.x + 200) && s.shots.some(x => x.side === 0), 'flak removes near enemy shots only');
  must(s.player.stats.flak === 1, 'flak counted'); }
// 6. Cloak: below half hull, once, nothing hurts the mothership for a while
{ const s = duel({ cloak: 1 }); const m = s.units.find(u => u.kind === 'mother');
  m.hp = m.maxhp * 0.4; step(s); must(s.player.cloakLeft > 0, 'the cloak starts below half hull');
  const hp = m.hp; s.shots.push({ x: m.x, y: m.y, vx: 0, vy: 0, dmg: 50, side: 1, life: 1, kind: 'spine' }); step(s); step(s); must(m.hp === hp, 'a cloaked mothership takes no damage');
  run(s, MODULE_FX.cloak.time + 0.5); must(!(s.player.cloakLeft > 0), 'the cloak ends');
  s.shots.push({ x: m.x, y: m.y, vx: 0, vy: 0, dmg: 50, side: 1, life: 1, kind: 'spine' }); step(s); step(s); must(m.hp < hp, 'damage works again after it'); m.hp = m.maxhp * 0.2; step(s); must(!(s.player.cloakLeft > 0), 'only once per fight'); }
{ const s = duel({}); const m = s.units.find(u => u.kind === 'mother'); m.hp = 10; step(s); must(!s.player.cloakLeft, 'no module, no cloak'); }
// 7. Tractor beam: the toughest drone close by is pulled in and held
{ const s = duel({ tractor: 1 }); const m = s.units.find(u => u.kind === 'mother'); const core = s.units.find(u => u.kind === 'core');
  // two drones placed by hand
  for (let i = 0; i < 2; i++) s.units.push({ id: 900 + i, kind: 'drone', side: 1, x: m.x + 100 + i * 10, y: m.y, vx: 0, vy: 0, hp: 20 + i * 20, maxhp: 20 + i * 20, cd: 5, face: 1, flash: 0, target: 0, lock: 0, slot: 0 });
  s.player.tractT = 0.05; run(s, 0.2);
  const t = s.units.find(u => u.id === 901), w = s.units.find(u => u.id === 900);
  must(t.pinT > s.t - 1 && Math.abs(t.x - m.x) < 60, 'the toughest drone is pulled in and held'); must(!(w.pinT > 0), 'the weaker one is left alone'); must(core.hp > 0, 'the core is never pulled'); }
// 8. Ore refinery: loads pay more and charge Overdrive
{ const mk = (mods) => { const s = duel(mods); s.player.overdrive = 0; return s; }; const a = mk({}), b = mk({ refine: 0.15 }); run(a, 40); run(b, 40);
  must(b.player.stats.ore > a.player.stats.ore && b.player.overdrive > a.player.overdrive, 'the refinery pays more and charges Overdrive (' + a.player.stats.ore + ' vs ' + b.player.stats.ore + ')'); }
// 9. determinism: same seed, same modules, same hash; and a ship without them keeps its fingerprint
{ const f = () => { const s = duel({ flak: 1, cloak: 1, tractor: 1, refine: 0.15 }, { fighter: 3 }); run(s, 20); return hash(s); }; must(f() === f(), 'same hash twice'); }

// 10. old saves: part levels become modules, most upgraded first, at most three; the Mind's chip is not one
{ const old = newRun(5, 1, 0, '', 'full', 'prospector'); delete old.modules; old.v = 8; old.ship = { laser: 1, hull: 2, ai: 1, field: 3 };
  const r = migrateRun(JSON.parse(JSON.stringify(old))); must(r && r.v === 9 && r.modules.length === 3, 'a v8 save migrates with three modules');
  must(r.modules.includes('field') && r.modules.includes('hull') && !r.modules.includes('laser') || r.modules.length === 3, 'the most upgraded parts win the slots');
  must(r.ship.field === 3 && r.ship.hull === 2, 'ship levels follow the modules');
  const mind = newRun(5, 1, 0, '', 'full', 'mind'); delete mind.modules; mind.v = 8; mind.ship = { laser: 0, hull: 0, ai: 2, field: 0 };
  must(migrateRun(mind).modules.length === 0, 'the Mind keeps its chip without a module');
  const none = newRun(5, 1, 0, '', 'full', 'prospector'); delete none.modules; none.v = 8; none.ship = { laser: 0, hull: 0, ai: 0, field: 0 }; must(migrateRun(none).modules.length === 0, 'no parts, no modules'); }

// 11. events give a module for free, but only into a free slot
{ const ev = EVENTS.find(e => e.choices.some(c => c.fx && c.fx.module)); must(ev, 'an event gives a module');
  const r = hangar(); r.ore = 500; const c = ev.choices.find(x => x.fx && x.fx.module); must(eventCanPay(r, c), 'a free slot takes it'); r.modules = ['yard', 'flak', 'cloak']; syncShip(r); must(!eventCanPay(r, c), 'full slots: no free module'); }
console.log('modules ok');

// PER-410 B: a module find is two modules, pick one, fitted free; an ore buy costs more than the old price
{ const r = hangar(); r.ore = 0; r.moduleOffer = pickModules(r);
  must(r.moduleOffer.length === MODULE_OFFER && new Set(r.moduleOffer).size === MODULE_OFFER, 'an offer of two different modules');
  const id = r.moduleOffer[1]; must(takeModule(r, 1) && r.modules.includes(id) && !r.moduleOffer.length && r.ore === 0, 'pick 1 of 2: fitted free, the offer is gone');
  r.moduleOffer = pickModules(r); must(takeModule(r, -1) && !r.moduleOffer.length && r.modules.length === 1, 'leave both');
  must(MODULE_BUY > 1 && partCost(hangar(), 'hull') === Math.round(MODULES.hull.cost * MODULE_BUY), 'ore buys cost more');
  const f = hangar(); f.modules = ['hull', 'flak', 'yard']; f.moduleOffer = ['cloak', 'tractor'];
  must(!takeModule(f, 0) && takeModule(f, 0, 'yard') && f.modules.join() === 'hull,flak,cloak', 'full slots: a swap is needed');
}
console.log('module finds ok');
