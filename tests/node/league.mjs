// Ghost League (PER-417): the dock rules, merges, systems, save round trip, a fight that replays to the same hash, whole bot runs.
import { newRun, leagueCmd, finishRound, fleetOf, migrateLeague, oreFor, slotCount, tierOpen, offerCount, pickGhost, runOver, autoSlot } from '../../src/sim/league.js';
import { createFight, step, command, runFight, hash, cardStats, whyLine, canOverdrive } from '../../src/sim/leaguefight.js';
import { playLeague, botGhost, botShop } from '../../src/sim/leaguebot.js';
import { LEAGUE, LSHIPS, LSYSTEMS, LMOTHER_KEYS } from '../../src/sim/data/league.js';

const must = (c, m) => { if (!c) throw new Error(m); };

// a new run: round 1, 10 ore + Prospector 1, 4 offers of tier 1, 6 empty slots, 4 hearts
const r = newRun(42, 'prospector');
must(r.round === 1 && r.ore === LEAGUE.ore + 1 && r.hearts === LEAGUE.hearts && r.wins === 0, 'fresh run');
must(r.line.length === 6 && r.line.every(s => s === null), 'six empty slots');
must(r.dock.length === offerCount(1) && r.dock.every(o => LSHIPS[o.k].tier === 1), 'tier 1 dock');
must(tierOpen(3) === 2 && tierOpen(6) === 3 && slotCount(10) === 7 && slotCount(9) === 6, 'tiers and slots by round');
must(JSON.stringify(newRun(42).dock) === JSON.stringify(r.dock), 'same seed, same dock');

// buy: 3 ore, into the first empty slot; not without ore; reroll 1; sell +1
must(leagueCmd(r, { t: 'buy', i: 0, slot: 5 }) && r.ore === 8 && r.line[5] && r.dock[0] === null, 'buy into slot 6');
must(!leagueCmd(r, { t: 'buy', i: 0 }), 'an empty offer cannot be bought');
const before = JSON.stringify(r.dock); must(leagueCmd(r, { t: 'reroll' }) && r.ore === 7 && JSON.stringify(r.dock) !== before, 'reroll costs 1 and changes the dock');
must(leagueCmd(r, { t: 'sell', slot: 5 }) && r.ore === 8 && !r.line[5], 'sell gives 1');
r.ore = 0; must(!leagueCmd(r, { t: 'buy', i: 1 }) && !leagueCmd(r, { t: 'reroll' }), 'no ore, no buy, no reroll');

// merge: 3 copies make a Mk II and offer a free system pick; Mk II + 3 more make a Mk III
const m = newRun(7);
m.ore = 99; m.dock = [{ k: 'lancer' }, { k: 'lancer' }, { k: 'lancer' }, { k: 'fighter' }];
leagueCmd(m, { t: 'buy', i: 0, slot: 2 });
must(autoSlot(m, 'lancer') === 2, 'a bought copy goes onto the same ship');
leagueCmd(m, { t: 'buy', i: 1 }); must(m.line[2].mk === 1 && m.line[2].n === 1, 'two copies stack');
leagueCmd(m, { t: 'buy', i: 2 }); must(m.line[2].mk === 2 && m.line[2].n === 0, 'three copies merge to Mk II');
must(m.pick && m.pick.length === 2 && m.pick[0] !== m.pick[1], 'a merge offers 1 of 2 systems');
must(!leagueCmd(m, { t: 'buy', i: 3 }), 'the pick waits for an answer first');
const pk = m.pick[1]; must(leagueCmd(m, { t: 'pick', i: 1 }) && m.systems.includes(pk) && !m.pick, 'free system taken');
const c1 = cardStats({ k: 'lancer', mk: 1, n: 0 }), c2 = cardStats({ k: 'lancer', mk: 2, n: 0 });
must(c2.atk === LSHIPS.lancer.atk * 2 && c2.hull === LSHIPS.lancer.hull * 2 && c1.atk === LSHIPS.lancer.atk, 'Mk II doubles the stats');
for (let i = 0; i < 3; i++) { m.dock = [{ k: 'lancer' }]; leagueCmd(m, { t: 'buy', i: 0 }); if (m.pick) leagueCmd(m, { t: 'pick', i: 0 }); }
must(m.line[2].mk === 3, 'Mk II + 3 copies = Mk III');
// moving a Mk I onto the same Mk I merges it; onto another kind swaps
const mv = newRun(8); mv.ore = 99; mv.dock = [{ k: 'dart' }, { k: 'dart' }, { k: 'bulwark' }];
leagueCmd(mv, { t: 'buy', i: 0, slot: 0 }); leagueCmd(mv, { t: 'buy', i: 2, slot: 1 }); leagueCmd(mv, { t: 'move', a: 0, b: 1 });
must(mv.line[0].k === 'bulwark' && mv.line[1].k === 'dart', 'move swaps two ships');
mv.dock = [{ k: 'dart' }]; leagueCmd(mv, { t: 'buy', i: 0, slot: 3 }); leagueCmd(mv, { t: 'move', a: 3, b: 1 });
must(!mv.line[3] && mv.line[1].n === 1, 'move onto the same ship stacks it');

// systems: buy from round 3 for 4 ore, up to 5 slots; eco systems change the ore
const s = newRun(9); for (let i = 0; i < 2; i++) finishRound(s, { phase: 'won' });
must(s.round === 3 && s.sysOffer && LSYSTEMS[s.sysOffer], 'a system is offered from round 3');
s.ore = 10; const so = s.sysOffer; must(leagueCmd(s, { t: 'sys' }) && s.systems[0] === so && s.ore === 6, 'system bought for 4 ore');
s.systems = ['refinery']; const o1 = oreFor(s); s.systems = []; must(o1 === oreFor(s) + 1, 'refinery +1 ore');
s.line[0] = { k: 'miner', mk: 2, n: 0 }; must(oreFor(s) === LEAGUE.ore + 1 + 2, 'a Mk II Miner gives 2 ore');

// freeze keeps the offers for the next round
const fz = newRun(10); const keep = JSON.stringify(fz.dock); leagueCmd(fz, { t: 'freeze' }); finishRound(fz, { phase: 'lost' });
must(JSON.stringify(fz.dock.slice(0, 4)) === keep && !fz.frozen && fz.hearts === 3, 'freeze keeps the dock; a loss costs a heart');

// the run ends at 10 wins (crown) or 0 hearts; a draw costs nothing
const w = newRun(11); finishRound(w, { phase: 'draw' }); must(w.hearts === 4 && w.wins === 0 && w.round === 2, 'draw costs nothing');
for (let i = 0; i < 10; i++) finishRound(w, { phase: 'won' }); must(w.phase === 'won' && runOver(w), 'crown at 10 wins');
const l = newRun(12); for (let i = 0; i < 4; i++) finishRound(l, { phase: 'lost' }); must(l.phase === 'lost' && l.round === 4, 'out at 0 hearts');
must(!leagueCmd(l, { t: 'reroll' }), 'a finished run takes no commands');

// save round trip: JSON out and back gives the same run; a broken save is refused
const sv = newRun(13); botShop(sv, 'smart'); const back = migrateLeague(JSON.parse(JSON.stringify(sv)));
must(JSON.stringify(back) === JSON.stringify(sv), 'save round trip');
must(migrateLeague({ v: 99 }) === null && migrateLeague(null) === null, 'old or broken saves are refused');

// the fight: deterministic, ends, the Overdrive is one tap once
const a = newRun(21); botShop(a, 'smart'); const g = botGhost(1, 0, 5);
const f1 = runFight(fleetOf(a), g.fleet, 3, 'auto'), f2 = runFight(fleetOf(a), g.fleet, 3, 'auto');
must(f1.phase !== 'play' && hash(f1) === hash(f2), 'same fleets, same fight');
const f3 = createFight(fleetOf(a), g.fleet, 3); must(!canOverdrive(f3) && !command(f3, { type: 'od', side: 0 }), 'no Overdrive in the first 2 s');
for (let i = 0; i < 60; i++) step(f3, [false, true]);
must(command(f3, { type: 'od', side: 0 }) && !command(f3, { type: 'od', side: 0 }), 'Overdrive not twice in a row');
for (let i = 0; i < 130 && f3.phase === 'play'; i++) step(f3, [false, true]);
must(f3.phase !== 'play' || canOverdrive(f3), 'Overdrive recharges after 6 s');
const od = runFight(fleetOf(a), g.fleet, 3, f3.log[0].tick), od2 = runFight(fleetOf(a), g.fleet, 3, f3.log[0].tick);
must(hash(od) === hash(od2), 'a fight with the Overdrive tick replays the same');
must(/^(Won|Lost|Draw)/.test(whyLine(f1)), 'result line: ' + whyLine(f1));
// Overdrive focus: every shot of yours goes at the ship you picked (past the front), and it replays with the target
const fo = createFight({ mother: 'prospector', line: [{ k: 'fighter', mk: 2, n: 0 }, { k: 'dart', mk: 2, n: 0 }], systems: [] }, { mother: 'prospector', line: [{ k: 'bulwark', mk: 2, n: 0 }, { k: 'warden', mk: 1, n: 0 }, { k: 'longbow', mk: 1, n: 0 }], systems: [] }, 4);
for (let i = 0; i < 50; i++) step(fo, [false, false]);
fo.events.length = 0; const backId = fo.sides[1].line[2].id;
must(command(fo, { type: 'od', side: 0, target: backId }) && fo.sides[0].od.focus === backId, 'Overdrive aims at the picked ship');
for (let i = 0; i < 20; i++) step(fo, [false, false]);
const mine = fo.events.filter(e => e.type === 'shot' && e.side === 0);
must(mine.length > 0 && mine.every(e => e.to === backId || !fo.sides[1].line.some(u => u.id === backId)), 'all your shots go at the focused ship (past the taunt)');
const rf = (t) => runFight({ mother: 'prospector', line: [{ k: 'fighter', mk: 2, n: 0 }], systems: [] }, { mother: 'prospector', line: [{ k: 'bulwark', mk: 1, n: 0 }, { k: 'longbow', mk: 1, n: 0 }], systems: [] }, 4, 60, t);
must(hash(rf(0)) === hash(rf(0)), 'focused fights replay');
// an empty line loses at once
must(runFight({ mother: 'prospector', line: [], systems: [] }, g.fleet, 1).phase === 'lost', 'empty line loses');
// specials do what they say: a Swarmer splits, a Taunt is shot first, mines hit everything
const sp = createFight({ mother: 'prospector', line: [{ k: 'swarmer', mk: 1, n: 0 }], systems: [] }, { mother: 'prospector', line: [{ k: 'anvil', mk: 2, n: 0 }], systems: [] }, 1);
let split = false; while (sp.phase === 'play') { step(sp); if (sp.events.some(e => e.type === 'spawn')) split = true; sp.events.length = 0; }
must(split, 'a Swarmer splits when it dies');
const mi = createFight({ mother: 'prospector', line: [{ k: 'minelayer', mk: 1, n: 0 }], systems: [] }, { mother: 'prospector', line: [{ k: 'fighter', mk: 1, n: 0 }, { k: 'dart', mk: 1, n: 0 }], systems: [] }, 1);
must(mi.sides[1].line.every(u => u.hp < u.maxhp), 'mines hit every enemy at the start');

// ghosts: same round first, never twice; bot ghosts are labelled as bots
const gr = newRun(30); const pool = [{ id: 'x', round: 1, wins: 0, fleet: g.fleet, name: 'Old you', who: 'you' }, { id: 'y', round: 2, wins: 0, fleet: g.fleet, name: 'b', who: 'you' }];
must(pickGhost(gr, pool).id === 'x', 'same round ghost'); gr.met.push('x'); must(pickGhost(gr, pool) === null, 'never the same ghost twice');
must(/\(bot\)$/.test(g.name) && g.who === 'bot', 'bot ghosts say they are bots');
must(JSON.stringify(botGhost(5, 3, 9)) === JSON.stringify(botGhost(5, 3, 9)), 'bot ghosts are deterministic');

// whole runs end, every mothership can play
for (const mo of LMOTHER_KEYS) { const { run } = playLeague(77, 'smart', mo); must(runOver(run) && run.round >= 4 && run.round <= 13, `${mo} run ends in 4 to 13 rounds (${run.round})`); }
console.log('league ok: dock, merges, systems, freeze, save, fight replay, specials, ghosts, whole runs');

// full systems: a merge still offers a pick, and taking it needs the system that goes
{
  const r = newRun(99, 'prospector'); r.systems = ['gunnery', 'plating', 'refinery', 'spotter', 'bounty']; r.pick = ['hive', 'ram'];
  must(!leagueCmd(r, { t: 'pick', i: 0 }), 'full: a pick without drop is refused');
  must(leagueCmd(r, { t: 'pick', i: 0, drop: 1 }) && r.systems.length === 5 && r.systems.includes('hive') && !r.systems.includes('plating') && !r.pick, 'full: the pick swaps the chosen system out');
}

// a fight where your side's Overdrive runs by the rule (Skip) replays from its log tap for tap
{
  const A = { mother: 'prospector', line: [{ k: 'fighter', mk: 2, n: 0 }, { k: 'swarmer', mk: 1, n: 0 }, { k: 'longbow', mk: 1, n: 0 }], systems: ['capacitor'] };
  const B = { mother: 'prospector', line: [{ k: 'bulwark', mk: 2, n: 0 }, { k: 'mender', mk: 1, n: 0 }, { k: 'lancer', mk: 1, n: 0 }], systems: [] };
  const f = createFight(A, B, 21); for (let i = 0; i < 60; i++) step(f, [false, true]);
  command(f, { type: 'od', side: 0, target: f.sides[1].line[1].id });
  while (f.phase === 'play') step(f, [true, true]);
  const mine = f.log.filter(x => x.side === 0);
  must(mine.length >= 2, 'Skip fires your Overdrive again by the rule: ' + mine.length);
  must(hash(runFight(A, B, 21, mine)) === hash(f), 'a skipped fight replays from its log');
}
