// Proves the bug detectors and the baseline compare really fire: injects faults and expects them to be found (PER-343).
import { createDuel } from '../../src/sim/duel.js';
import { newRun } from '../../src/sim/run.js';
import { DUEL_INVARIANTS, RUN_INVARIANTS } from './invariants.mjs';
import { runJob } from './play.mjs';
import { compare } from './stats.mjs';
import assert from 'node:assert/strict';

const fresh = () => createDuel(1, 5);
const hit = (id, s) => DUEL_INVARIANTS.find(i => i.id === id).check(s);
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

ok('clean state passes every invariant', () => { const s = fresh(); for (const i of DUEL_INVARIANTS) assert.equal(i.check(s), '', i.id); const r = newRun(1); for (const i of RUN_INVARIANTS) assert.equal(i.check(r), '', i.id); });
ok('NaN position found', () => { const s = fresh(); s.units[2].x = NaN; assert.ok(hit('nan', s)); });
ok('infinite ore found', () => { const s = fresh(); s.player.ore = Infinity; assert.ok(hit('nan', s)); });
ok('negative ore found', () => { const s = fresh(); s.player.ore = -5; assert.ok(hit('negative', s)); });
ok('hp above max found', () => { const s = fresh(); s.units[0].hp = s.units[0].maxhp + 5; assert.ok(hit('overheal', s)); });
ok('unit outside the world found', () => { const s = fresh(); s.units[3].x = 9999; assert.ok(hit('bounds', s)); });
ok('second mothership found', () => { const s = fresh(); s.units.push({ ...s.units.find(u => u.kind === 'mother'), id: 9999 }); assert.ok(hit('one-mother', s)); });
ok('duplicate id found', () => { const s = fresh(); s.units[1].id = s.units[0].id; assert.ok(hit('dup-id', s)); });
ok('a map node nobody leads to is found', () => { const r = newRun(1); r.map[2][0].links = []; r.map[1].forEach(n => { n.links = n.links.filter(l => l !== r.map[2][1].id); }); assert.ok(RUN_INVARIANTS.find(i => i.id === 'run-map').check(r)); });
ok('negative fleet in a run found', () => { const r = newRun(1); r.fleet.heavy = -1; assert.ok(RUN_INVARIANTS.find(i => i.id === 'run-nan').check(r)); });
ok('same seed gives the same run (no desync)', () => { const a = runJob({ persona: 'smart', seed: 3, twice: true }); assert.ok(!a.flags.some(f => f.code === 'desync'), JSON.stringify(a.flags)); });
ok('an unwinnable game is reported as stall or timeout', () => { const r = runJob({ persona: 'smart', seed: 3, over: [['CURVE.coreHp.0', 1e6], ['UNITS.mother.dmg', 1e-6], ['UNITS.fighter.dmg', 1e-6], ['UNITS.drone.dmg', 1e-6], ['UNITS.spine.dmg', 1e-6]], max: 400 }); assert.ok(r.flags.some(f => f.code === 'soft-lock' || f.code === 'timeout'), JSON.stringify(r.flags)); });
ok('a crash is caught and reported, not lost', () => { const r = runJob({ persona: 'no-such-persona', seed: 1 }); assert.ok(r.flags.some(f => f.code === 'exception')); });
ok('compare flags a big move and a new bug, not a tiny one', () => {
  const mk = (rate, bugs = []) => ({ agg: { 'smart/base': { winRate: rate, ci: [rate - 0.05, rate + 0.05], meanWinTime: 300, fights: [] } }, bugs });
  assert.equal(compare(mk(0.5), mk(0.5)).moved.length, 0);
  assert.equal(compare(mk(0.5), mk(0.51)).bad.length, 0);
  assert.equal(compare(mk(0.5), mk(0.7)).bad.length, 1);
  assert.equal(compare(mk(0.5), mk(0.5, [{ code: 'nan', count: 1 }])).bad.length, 1);
});
console.log(`selftest: ${n} checks passed`);
