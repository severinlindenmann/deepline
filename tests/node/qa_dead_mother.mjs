// PER-357 (QA bug B2): with a Scrapper, the HUD asks craftBlocked() every frame; when the mothership is already dead (duel lost) and wrecks lie around, nearWreck() read m.x of undefined and the page threw.
import { createDuel, step, craftBlocked } from '../../src/sim/duel.js';
const must = (c, m) => { if (!c) throw new Error(m); };
const s = createDuel(1, 7, { mother: 'scrapper' });
s.wrecks = s.wrecks || [];
s.wrecks.push({ id: 9999, x: 100, y: 100, scrap: 1, until: 1e9, kind: 'drone' });
s.player.scrap = 10; s.player.ore = 1000;
s.units = s.units.filter(u => u.kind !== 'mother');
let r;
try { r = craftBlocked(s, 'rebuild'); } catch (e) { must(false, 'craftBlocked threw without a mothership: ' + e.message); }
must(r === 'wreck', `no mothership means no wreck in reach, got ${JSON.stringify(r)}`);
try { step(s); } catch (e) { must(false, 'step threw without a mothership: ' + e.message); }
console.log('ok');
