// Golden sim trace in node (PER-347): the lockstep scenario (4 whole-run duels + 1 autopilot duel, replay from command log)
// must give the digest pinned in tests/test_lockstep.py (GOLDEN). Change GOLDEN only when the rules change on purpose.
import { readFileSync } from 'node:fs';
import { scenario } from '../lockstep.js';
const want = /GOLDEN = '([0-9a-f]+)'/.exec(readFileSync(new URL('../test_lockstep.py', import.meta.url), 'utf8'))[1];
const r = scenario();
let h = 2166136261; for (const c of r.samples.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
const got = h.toString(16).padStart(8, '0');
if (!r.replayOk) throw new Error('replay from the command log differs from the live game');
if (got !== want) throw new Error(`golden digest changed: ${got}, pinned ${want} (rules changed? then update GOLDEN on purpose)`);
console.log(`golden trace ok: ${r.count} hashes, ${r.duels} duels, digest ${got}`);
