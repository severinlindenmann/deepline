// Research, Heat 6 to 10, ranks, codex and pilot migration (PER-325).
import { CARDS, RELICS, EVENTS, HEAT, sectorLevel } from '../../src/sim/data.js';
import { newRun, pickOffer, pickRelics, canTake } from '../../src/sim/run.js';
import { RANKS, newPilot, migratePilot, rankOf, coresFor, buyLab, seeCodex, paintOpen, addXp, heatAvailable, heatWon } from '../../src/sim/pilot.js';
const must = (c, m) => { if (!c) throw new Error(m); };

// 10 ranks, xp rising, every one says what it unlocks; Heat has 11 steps (0 to 10), each text is plain and unique
must(RANKS.length === 10 && RANKS.every((r, i) => r.rank === i + 1 && (i === 0 || r.xp > RANKS[i - 1].xp) && r.unlock), '10 ranks with unlocks');
must(HEAT.length === 11 && new Set(HEAT.map(h => h.text)).size === 11, 'Heat 0 to 10');
for (let h = 1; h <= 10; h++) { const f = (x) => JSON.stringify(sectorLevel({ k: 2, type: 'fight', trait: 'quiet' }, 3, x)); must(f(h).replace(/"heat":\d+/, '') !== f(h - 1).replace(/"heat":\d+/, ''), `Heat ${h} changes the sector`); }

// the lab: a locked card never shows without its purchase, and the pool is never empty on the first run
const lab = CARDS.filter(c => c.lab), labRel = RELICS.filter(r => r.lab), labEv = EVENTS.filter(e => e.lab);
must(lab.length >= 5 && labRel.length >= 3 && labEv.length >= 3, 'lab holds cards, relics and events');
const fresh = newRun(7, 1, 0, '', 'full', 'prospector', []), open = CARDS.filter(c => canTake(fresh, c));
must(open.length >= 20 && open.every(c => !c.lab), `first run pool has ${open.length} cards and none locked`);
for (let j = 0; j < 12; j++) { fresh.jump = j; for (const id of pickOffer(fresh, 3, j % 2 === 1)) must(!CARDS.find(c => c.id === id).lab, 'no locked card in an offer'); for (const id of pickRelics(fresh)) must(!RELICS.find(r => r.id === id).lab, 'no locked relic'); }
const bought = newRun(7, 1, 0, '', 'full', 'prospector', ['card:' + lab[0].id]);
must(canTake(bought, lab[0]) && !canTake(bought, lab[1]), 'a bought card opens, the others stay closed');
must(CARDS.every(c => canTake(newRun(7), c) || c.special || (c.rank || 1) > 1), 'no run.lab means everything open (tests, old saves)');
// rank cards need the rank
must(!canTake(newRun(7, 5), CARDS.find(c => c.id === 'siege')) && canTake(newRun(7, 6), CARDS.find(c => c.id === 'siege')), 'Siege optics needs rank 6');

// cores: Heat pays more, a sector always pays at least 1
const r0 = { heat: 0 }, r10 = { heat: 10 };
must(coresFor(r0, 'sector', { type: 'fight' }) === 1 && coresFor(r0, 'sector', { boss: true }) === 3 && coresFor(r0, 'win') === 3, 'cores at Heat 0');
must(coresFor(r10, 'win') === 9 && coresFor(r10, 'sector', { type: 'elite' }) === 6, `Heat 10 pays 3 times: ${coresFor(r10, 'win')}`);
const p = newPilot(); p.cores = 5;
must(!buyLab(p, 'card:lance', 6) && buyLab(p, 'card:lance', 3) && p.cores === 2 && !buyLab(p, 'card:lance', 3), 'buy once, only with enough cores');

// codex
must(seeCodex(p, ['ship:dart', 'ship:dart', 'card:chain']).length === 2 && seeCodex(p, ['ship:dart']).length === 0, 'codex notes only new ids');

// the pilot save of the old build (v1, no cores) migrates and keeps its xp and heat
const old = migratePilot({ v: 1, xp: 130, runs: 4, wins: 1, heatMax: 2 });
must(old.v === 2 && old.xp === 130 && old.heatMax === 2 && old.cores === 0 && Array.isArray(old.lab) && old.paint === '' && rankOf(old.xp).rank === 3, 'v1 pilot migrates');
must(migratePilot({ v: 2, xp: 5, cores: 4, lab: ['card:x', 3], codex: { a: 1 }, paint: 'ember' }).lab.length === 1, 'bad lab entries dropped');
must(migratePilot(null).v === 2 && migratePilot({ v: 9 }).xp === 0, 'unknown save starts fresh');

// ranks and paints; Heat opens one step after each win, up to 10
const q = newPilot(); addXp(q, 2000);
must(rankOf(q.xp).rank === 10 && paintOpen(q, 'gold') && paintOpen(q, '') && !paintOpen(newPilot(), 'ember'), 'paints open with rank');
q.wins = 1; let n = 0; while (heatWon(q, { heat: q.heatMax }, HEAT.length)) n++;
must(q.heatMax === 10 && n === 10 && heatAvailable(q, HEAT.length) === 10, 'Heat opens one step per win up to 10');
console.log('lab ok');
