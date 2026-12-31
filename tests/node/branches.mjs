// Merge branches and evolutions (PER-322): a merge makes the chosen Mk II, a Mk II merges into its own Mk III, a Mk III with the recipe's
// card or part evolves (in the duel and in the hangar), the traits work (split, arc, ward, aura, spawn), the codex fills, replays stay equal.
import { createDuel, command, step, mergeOptions, hash } from '../../src/sim/duel.js';
import { LEVELS, EVOLUTIONS, BRANCH_KEYS, BRANCHES, UNITS, COMBAT_KINDS, TIER, MARK } from '../../src/sim/data.js';
import { evoMap, evolveFleet, addCodex, codexRows, foundIn, mkOf } from '../../src/sim/branch.js';
import { newRun, hangarMerge, hangarMergeOptions, setBranch, pickCard, duelSetup, finishDuel, foldFleet, cleanGhost } from '../../src/sim/run.js';

const must = (c, m) => { if (!c) throw new Error(m); };
const L1 = LEVELS[1];
const quiet = { ...L1, spines: [], hive: { ...L1.hive, firstWave: 1e6, harvesters: 0 } };
const mine = (s, k) => s.units.filter(u => u.side === 0 && u.kind === k);

// 1. Data: every branch and evolution is a full unit with a tier, a name and a sprite name; 6 evolutions, two per branch.
must(EVOLUTIONS.length >= 6, 'at least 6 evolutions');
for (const k of BRANCH_KEYS) {
  const B = BRANCHES[k];
  for (const u of [B.mk2, B.mk3, ...EVOLUTIONS.filter(E => E.from === B.mk3).map(E => E.id)]) {
    must(UNITS[u] && UNITS[u].hp > 0 && COMBAT_KINDS.includes(u) && TIER[u] > 0 && MARK[u], 'unit complete: ' + u);
  }
  must(EVOLUTIONS.filter(E => E.from === B.mk3).length === 2, 'two evolutions for ' + k);
}
must(mkOf('lancer') === 2 && mkOf('bulwark3') === 3 && mkOf('hornet') === 3 && mkOf('fighter') === 1 && mkOf('drone') === 0, 'mk levels');

// 2. A merge order makes the chosen branch; a branch merge order picks that branch and keeps it as the choice.
{
  const s = createDuel(quiet, 3, { fleet: { fighter: 6 }, branch: 'lancer' });
  must(command(s, { type: 'merge' }) && mine(s, 'lancer').length === 1, 'merge makes the chosen Lancer');
  must(command(s, { type: 'merge', branch: 'bulwark' }) && mine(s, 'bulwark').length === 1 && s.player.branch === 'bulwark', 'merge with a branch makes a Bulwark and keeps it');
  must(command(s, { type: 'merge' }) && mine(s, 'bulwark').length === 2, 'the next plain merge makes a Bulwark too');
  must(!command(s, { type: 'merge', branch: 'turbo' }), 'unknown branch does nothing');
  must(command(s, { type: 'branch', branch: 'swarmer' }) && !command(s, { type: 'branch', branch: 'swarmer' }), 'branch command, same again does nothing');
  must(mergeOptions(s).every(m => !m.branch || m.branch === 'swarmer'), 'only the chosen branch in the options');
}
// 3. Two Mk II of a branch and a crystal make its Mk III; with the recipe in the run it evolves at once (event and stats).
{
  const s = createDuel(quiet, 3, { fleet: { lancer: 2 }, crystal: 1, evo: { lancer3: 'arclancer' } });
  must(command(s, { type: 'merge' }), 'Mk III merge');
  must(mine(s, 'arclancer').length === 1 && s.player.stats.evolved[0] === 'arclancer' && s.events.some(e => e.type === 'evolve' && e.kind === 'arclancer'), 'evolves in the duel');
  const t = createDuel(quiet, 3, { fleet: { bulwark: 2 }, crystal: 1 });
  must(command(t, { type: 'merge' }) && mine(t, 'bulwark3').length === 1 && !t.player.stats.evolved, 'no recipe: plain Bulwark III');
  const u = createDuel(quiet, 3, { fleet: { swarmer3: 1 }, evo: { swarmer3: 'hornet' } });
  must(mine(u, 'hornet').length === 1 && !mine(u, 'swarmer3').length, 'a Mk III in the fleet starts the duel evolved');
}
// 4. Recipes: card or part, the first that fits; evolveFleet moves the run's Mk III and records the find.
{
  must(evoMap(['chain'], {}).lancer3 === 'arclancer' && evoMap([], { laser: 1 }).lancer3 === 'raillancer', 'lancer recipes');
  must(evoMap(['hull'], {}).bulwark3 === 'warden' && evoMap([], { hull: 1 }).bulwark3 === 'warden' && evoMap([], { field: 2 }).bulwark3 === 'citadel' && !evoMap([], { field: 1 }).bulwark3, 'bulwark recipes');
  must(evoMap(['twin'], {}).swarmer3 === 'matron' && evoMap(['plate'], {}).swarmer3 === 'hornet', 'swarmer recipes');
  const run = newRun(5, 1, 0, '', 'full'); run.phase = 'hangar'; run.fleet.swarmer3 = 2; run.cards = ['plate'];
  must(evolveFleet(run)[0] === 'hornet' && run.fleet.hornet === 2 && run.fleet.swarmer3 === 0 && run.found.includes('hornet'), 'hangar evolution');
  const p = { codex: { 'ship:dart': 1 } }; must(addCodex(p, run.found).length === 1 && addCodex(p, run.found).length === 0 && p.codex['ship:hornet'] === 1 && p.codex['ship:dart'] === 1, 'codex adds once, keeps the rest');
  must(foundIn(p.codex).join() === 'hornet', 'found evolutions from the codex');
  const rows = codexRows(foundIn(p.codex)); must(rows.length === EVOLUTIONS.length && rows.filter(r => r.got).length === 1 && rows.find(r => !r.got).name === '?', 'codex rows hide missing names');
}
// 5. Hangar: merge into a chosen branch, a card completes a recipe, the duel gets branch and recipes, the result comes back.
{
  const run = newRun(7, 1, 0, '', 'full'); run.phase = 'hangar'; run.fleet.fighter = 4; run.offer = ['chain', 'hull', 'twin']; run.offerPicked = false;
  must(hangarMerge(run, 'lancer') && run.fleet.lancer === 1 && run.branch === 'lancer', 'hangar branch merge');
  must(setBranch(run, 'swarmer') && hangarMergeOptions(run).some(m => m.to === 'swarmer'), 'set branch');
  run.fleet.lancer = 2; run.crystal = 1;
  must(hangarMerge(run) && run.fleet.lancer3 === 1, 'hangar Mk III');
  must(pickCard(run, 0) && run.fleet.arclancer === 1 && run.fleet.lancer3 === 0, 'card completes the recipe in the hangar');
  run.phase = 'map'; run.nodeId = run.map[0][0].id; run.phase = 'duel';
  const d = duelSetup(run); must(d.opts.branch === 'swarmer' && d.opts.evo.lancer3 === 'arclancer', 'duel setup carries branch and recipes');
}
// 6. Traits: a Swarmer splits into Swarmlings, an Arc Lancer shot jumps 4 times, a Warden wards, a Citadel mends, a Matron builds temp ships.
{
  const s = createDuel(quiet, 3, { fleet: { swarmer: 1 } });
  const sw = mine(s, 'swarmer')[0]; sw.hp = -1; sw.dead = true; step(s);
  must(mine(s, 'swarmling').length === UNITS.swarmer.split.n, 'swarmer splits into swarmlings');
  const a = createDuel(quiet, 3, { fleet: { arclancer: 1 } }), mo = a.units.find(u => u.kind === 'mother'), al = mine(a, 'arclancer')[0];
  al.x = mo.x + 60; al.y = mo.y;
  const core = a.units.find(u => u.kind === 'core');
  for (let i = 0; i < 5; i++) a.units.push({ ...core, id: a.nextId++, kind: 'drone', hp: 500, maxhp: 500, x: al.x + 40 + i * 20, y: al.y, vx: 0, vy: 0, wave: false });
  let chains = 0; for (let i = 0; i < 240 && !chains; i++) { step(a); chains = a.events.filter(e => e.type === 'chain' && e.arc).length; a.events.length = 0; for (const u of a.units) if (u.kind === 'drone') { u.vx = u.vy = 0; } }
  must(chains >= UNITS.arclancer.arc, 'arc shot jumps on to more enemies: ' + chains);
  const w = createDuel(quiet, 3, { fleet: { warden: 1, fighter: 1 } }); must(w.wards, 'a warden marks the duel');
  const b = createDuel(quiet, 3, { fleet: { citadel: 1, fighter: 1 } }), f = mine(b, 'fighter')[0], bs = mine(b, 'citadel')[0];
  f.x = bs.x + 10; f.y = bs.y; f.hp = 5; for (let i = 0; i < 60; i++) { step(b); f.x = bs.x + 10; f.y = bs.y; }
  must(f.hp > 5, 'citadel mends a ship close to it');
  const br = createDuel(quiet, 3, { fleet: { matron: 1 } }); for (let i = 0; i < 60 * 40; i++) step(br);
  const spawned = br.units.filter(u => u.temp);
  must(spawned.length >= 1 && spawned.length <= UNITS.matron.spawn.cap, 'matron builds temp ships up to its cap: ' + spawned.length);
  must(!mergeOptions(br).some(m => m.from === 'fighter') || mine(br, 'fighter').filter(u => !u.temp).length >= 2, 'temp ships never merge');
}
// 7. The run keeps no temp ships; ghosts fold branch ships into Mk I/II/III.
{
  const run = newRun(9, 1, 0, '', 'full'); run.nodeId = run.map[0][0].id; run.phase = 'duel'; run.fleet.matron = 1;
  const d = duelSetup(run), s = createDuel(d.level, d.seed, d.opts);
  for (let i = 0; i < 60 * 40; i++) step(s);
  const temps = s.units.filter(u => u.temp).length; s.phase = 'won';
  finishDuel(run, s);
  must(temps >= 1 && run.fleet.fighter === s.units.filter(u => u.kind === 'fighter' && !u.temp).length, 'temp ships stay behind');
  const f = foldFleet({ fighter: 2, lancer: 1, bulwark: 2, swarmer3: 1, hornet: 1, dart: 4 });
  must(f.fighter === 2 && f.heavy === 3 && f.elite === 2, 'fold fleet');
  must(cleanGhost({ name: 'x', fleet: { lancer: 2 } }).fleet.heavy === 2, 'ghost of a branch fleet');
}
// 8. Determinism: same seed and commands give the same hash with branches and evolutions.
{
  const play = () => { const s = createDuel(LEVELS[1], 11, { fleet: { fighter: 6, swarmer3: 1 }, crystal: 2, evo: { lancer3: 'raillancer', swarmer3: 'matron' } });
    for (let i = 0; i < 60 * 60; i++) { if (i === 60) command(s, { type: 'merge', branch: 'lancer' }); if (i === 120) command(s, { type: 'merge', branch: 'lancer' }); if (i === 200) command(s, { type: 'merge' }); if (i === 300) command(s, { type: 'branch', branch: 'bulwark' }); step(s); }
    return hash(s); };
  must(play() === play(), 'same game, same hash');
}
console.log('branches ok');
