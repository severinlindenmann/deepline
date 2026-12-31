// Daily run, history and share card (PER-326): same seed per day, first try counts, entries keep fleet, cards and route, no emoji.
import { dailySeed, dailyMother, dailyRules, dailyCounts, hallEntry, bestEntry, addEntry, isDay } from '../../src/sim/hall.js';
import { shareText, sectorBlocks } from '../../src/ui/share.js';
import { newRun, chooseNode, availableNodes } from '../../src/sim/run.js';
import { MOTHERSHIPS, HALL } from '../../src/sim/data.js';

const must = (c, m) => { if (!c) throw new Error(m); };

// one seed per day, the same every time, different days differ, seed in range; the day's mothership needs no rank
must(dailySeed('2026-12-31') === dailySeed('2026-12-31'), 'same day, same seed');
const seeds = new Set(Array.from({ length: 60 }, (_, i) => dailySeed(`2027-01-${String(i % 28 + 1).padStart(2, '0')}-${i}`)));
must(seeds.size > 55, 'days give different seeds');
must(dailySeed('2026-12-31') !== dailySeed('2027-01-01'), 'next day, new seed');
for (let i = 1; i <= 28; i++) { const d = `2027-02-${String(i).padStart(2, '0')}`, s = dailySeed(d); must(s >= 0 && s < HALL.seedMod && Number.isInteger(s), `seed in range ${s}`); must(!(MOTHERSHIPS[dailyMother(d)].rank > 1), 'daily mothership is open from the start'); }
must(isDay('2026-12-31') && !isDay('31.12.2026') && !isDay(''), 'day format');
const R = dailyRules('2026-12-31');
must(R.heat === 0 && R.mutator === '' && R.rank === 1 && R.lab === null && R.mode === 'full', 'fair daily rules');
// two browsers build the same map from the day
const a = newRun(R.seed, R.rank, R.heat, R.mutator, R.mode, R.mother, R.lab), b = newRun(R.seed, 1, 0, '', 'full', R.mother, null);
must(JSON.stringify(a.map) === JSON.stringify(b.map), 'same daily map in every browser');
// first try counts
must(dailyCounts(null, '2026-12-31') && dailyCounts({ day: '2026-12-30' }, '2026-12-31'), 'first try of the day counts');
must(!dailyCounts({ day: '2026-12-31' }, '2026-12-31'), 'second try is practice');

// history entry: fleet, cards and route
const run = newRun(4711, 1, 0, '', 'full', 'prospector', null);
chooseNode(run, availableNodes(run)[0].id);
run.daily = { day: '2026-12-31', counts: true };
run.history = [{ name: 'Vela', won: true, t: 101.4 }, { name: 'Orin', won: true, t: 140.6 }, { name: 'Kessa', won: false, t: 90 }];
run.jump = 2; run.phase = 'lost'; run.stats = { duels: 2, kills: 51, lost: 9, merged: 3, time: 332.4, ore: 900 };
run.fleet = { ...run.fleet, fighter: 3, heavy: 2, elite: 0 }; run.cards = ['plate', 'chain']; run.relics = [];
const e = hallEntry(run, '2026-12-31 20:15');
must(e.daily === '2026-12-31' && e.counts && !e.won && e.sectors === 2 && e.total === run.map.length && e.time === 332, `entry ${JSON.stringify(e)}`);
must(JSON.stringify(e.fleet) === '{"fighter":3,"heavy":2}', `fleet without empty kinds ${JSON.stringify(e.fleet)}`);
must(e.cards.join() === 'plate,chain' && e.route.length === 3 && e.route[2].name === 'Kessa' && !e.route[2].won, 'cards and route');
run.cards.push('lens'); must(e.cards.length === 2, 'entry is a copy');

// share card: exact text, no emoji, no html
const text = shareText(e);
const want = ['DEEPLINE daily 2026-12-31', '\u25A0\u25A0\u25A3\u25A1\u25A1\u25A1\u25A1  2/7 sectors', 'Lost at sector 3 of 7', 'Time 5:32  Kills 51  Ships lost 9', 'Fleet 3 Fighter, 2 Mk II', 'Mothership Prospector'];
must(e.total === 7, `full map has 7 columns, got ${e.total}`);
must(text === want.join('\n'), `share card:\n${text}`);
must(!/\p{Extended_Pictographic}/u.test(text) && !/[\uFE0F\u200D]/.test(text), 'no emoji in the share card');
must(!/[<>&]/.test(text), 'plain text');
const won = { ...e, won: true, jump: 7, sectors: 7, counts: false, route: Array.from({ length: 7 }, () => ({ name: 'x', won: true, t: 1 })), fleet: {} };
must(sectorBlocks(won) === '\u25A0'.repeat(7), 'all won');
const tw = shareText(won);
must(tw.startsWith('DEEPLINE daily 2026-12-31 (practice)') && tw.includes('Hive heart destroyed') && tw.includes('Fleet none left'), tw);
must(shareText({ ...e, daily: undefined }).startsWith('DEEPLINE run 4711'), 'normal run head');

// best fleet: won first, then sectors, then fleet size, then time; empty fleets never count
const L = [{ ...e, sectors: 1 }, e, { ...e, fleet: {} , won: true, sectors: 5 }, { ...e, time: 300 }];
must(bestEntry(L) === L[3], 'best = more sectors, then shorter time; empty fleet skipped');
must(bestEntry([]) === null, 'no runs, no best');
let list = []; for (let i = 0; i < HALL.keep + 5; i++) list = addEntry(list, { i });
must(list.length === HALL.keep && list[0].i === 5, 'history keeps the newest');
console.log('hall ok');
