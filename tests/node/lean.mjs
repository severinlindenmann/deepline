// The lean game (PER-418): endless depth, a boss every 3rd depth, the 4-button ruleset, a capped fleet, cut cards, save round trip.
import { LEAN } from '../../src/sim/data.js';
import { newLeanRun, leanDuelSetup, finishLean, leanNext, leanK, isBossDepth, fleetSize } from '../../src/sim/lean.js';
import { playLean } from '../../src/sim/leanplay.js';
import { createDuel, command, step } from '../../src/sim/duel.js';
import { migrateRun, pickCard, suggestCard, currentNode, canTake } from '../../src/sim/run.js';
import { CARDS } from '../../src/sim/data.js';

const must = (c, m) => { if (!c) throw new Error(m); };
const run = newLeanRun(5, 1, 'prospector', null, true);
must(run.lean && run.phase === 'duel' && currentNode(run).id === 'd1', 'a lean run starts in the first fight, no map screen');
// boss every 3rd depth, and the difficulty climbs
must([1, 2, 3, 4, 5, 6, 9].map(isBossDepth).join() === 'false,false,true,false,false,true,true', 'a boss every 3rd depth');
for (let d = 2; d <= 30; d++) must(leanK(d) > leanK(d - 1) || isBossDepth(d - 1), `depth ${d} is not easier than depth ${d - 1}`);
// the ruleset: no formations, stances, autopilot, bounty, field upgrades; miners come by themselves
const d = leanDuelSetup(run), s = createDuel(d.level, d.seed, d.opts);
must(s.mods.lean === 1 && s.mods.ai >= 1, 'the duel has the lean ruleset and the miners flee by themselves');
for (const c of [{ type: 'formation', key: 'ring' }, { type: 'stance', key: 'defensive' }, { type: 'auto', key: 'all', on: true }, { type: 'bounty' }, { type: 'field', id: 'x' }]) must(!command(s, c), `lean ignores ${c.type}`);
must(command(s, { type: 'build', kind: 'fighter' }) && command(s, { type: 'order', x: 400, y: 180 }), 'fighter and the tap still work');
must(s.units.filter(u => u.kind === 'miner').length === LEAN.miners, 'the lean duel starts with the lean miners');
must(!d.level.mortars.length && !d.level.convoy && d.level.field.crystals === 0 && d.level.start.crystal === 0, 'no mortars, convoys or crystal in lean');
// the game builds a lost miner again
for (const u of s.units) if (u.kind === 'miner') u.hp = 0; s.units = s.units.filter(u => u.hp > 0);
s.player.ore = 200; for (let i = 0; i < 300; i++) step(s);
must(s.units.filter(u => u.kind === 'miner').length + s.player.queue.filter(q => q.kind === 'miner').length >= LEAN.miners, 'lost miners are built again by the game');
// a won sector goes to the cards, a won boss does not end the run
const r2 = newLeanRun(7, 1, 'prospector', null, true);
for (let depth = 1; depth <= 3; depth++) {
  const dd = leanDuelSetup(r2), ss = createDuel(dd.level, dd.seed, dd.opts);
  must(!!dd.level.boss === (depth === 3), `depth ${depth} boss flag`);
  ss.phase = 'won'; ss.player.ore = 5000; finishLean(r2, ss);
  must(r2.phase === 'hangar' && r2.offer.length === 3, `depth ${depth} cleared: 3 cards, even after a boss (${r2.phase})`);
  must(fleetSize(r2) <= LEAN.keep, `the hangar holds at most ${LEAN.keep} ships (${fleetSize(r2)})`);
  must(!r2.offer.some(id => LEAN.cut.includes(id)), 'no cut card is offered');
  pickCard(r2, suggestCard(r2)); must(leanNext(r2) && r2.phase === 'duel' && currentNode(r2).col === depth + 1, 'the next depth starts after the card');
}
must(CARDS.filter(c => !canTake(r2, c)).some(c => c.id === 'forge'), 'a cut card cannot be taken in lean, but is still in the classic pool');
// lost: the run ends, the score is the depth
const r3 = newLeanRun(9, 1, 'prospector', null, false), l3 = leanDuelSetup(r3), s3 = createDuel(l3.level, l3.seed, l3.opts); s3.phase = 'lost'; finishLean(r3, s3);
must(r3.phase === 'lost', 'a lost sector ends the dive');
// the save round trip keeps a lean run lean
const back = migrateRun(JSON.parse(JSON.stringify(r2)));
must(back && back.lean === 1 && back.map.length === r2.map.length, 'a lean run survives the save');
// deterministic: the same seed plays the same dive twice
const a = playLean(3, 'classic', 4), b = playLean(3, 'classic', 4);
must(JSON.stringify(a) === JSON.stringify(b), 'the same seed and the same plays give the same dive');
must(a.depth >= 2, `a good player gets past depth 1 (${a.depth})`);
console.log('lean ok: boss every 3rd depth, 4-button ruleset, fleet cap, cut cards, save, deterministic');
