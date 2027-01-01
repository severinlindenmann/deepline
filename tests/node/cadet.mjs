// Cadet help (PER-366): a new pilot's first sectors are gentler; it fades out by tier 2, never touches the boss or a Heat run.
import { sectorLevel, CADET } from '../../src/sim/data.js';
import { newRun, duelSetup, chooseNode, availableNodes } from '../../src/sim/run.js';

const must = (c, m) => { if (!c) throw new Error(m); };
const node = (k, extra = {}) => ({ id: 'n', name: 'Test', seed: 5, trait: 'quiet', type: 'fight', k, ...extra });

const a = sectorLevel(node(0), 1, 0, false), b = sectorLevel(node(0), 1, 0, true);
must(b.hive.waveGrow < a.hive.waveGrow, 'cadet: smaller swarm growth in sector 1');
must(b.hive.firstWave > a.hive.firstWave && b.hive.waveEvery > a.hive.waveEvery, 'cadet: more time before and between swarms');
must(b.startOre === a.startOre + CADET.ore, 'cadet: more start ore');
must(b.coreHp < a.coreHp && b.hiveDmg < a.hiveDmg, 'cadet: softer core and hive damage');
must(b.cadet === 1 && !('cadet' in a), 'cadet: the level says how much help it got');
const h = sectorLevel(node(1), 2, 0, true), h0 = sectorLevel(node(1), 2, 0, false);
must(h.cadet === 0.5 && h.startOre === h0.startOre + CADET.ore / 2, 'cadet: half at tier 1');
for (const k of [2, 2.5, 3]) must(JSON.stringify(sectorLevel(node(k), 3, 0, true)) === JSON.stringify(sectorLevel(node(k), 3, 0, false)), `cadet: gone at tier ${k}`);
must(JSON.stringify(sectorLevel(node(0, { boss: true }), 7, 0, true)) === JSON.stringify(sectorLevel(node(0, { boss: true }), 7, 0, false)), 'cadet: never on the boss');

// through the run: only a cadet run at Heat 0 gets it
const r = newRun(9, 1, 0, '', 'full'); chooseNode(r, availableNodes(r)[0].id);
must(!duelSetup(r).level.cadet, 'a normal run has no cadet help');
r.cadet = true; must(duelSetup(r).level.cadet === 1, 'a cadet run gets it');
const hr = newRun(9, 1, 2, '', 'full'); hr.cadet = true; chooseNode(hr, availableNodes(hr)[0].id);
must(!duelSetup(hr).level.cadet, 'never on a Heat run');
console.log('cadet ok');
