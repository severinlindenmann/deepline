// Dev mode: start a run at any point (a sector, the hangar, the boss) with a ready-made fleet, so nobody has to
// play from the start to test one thing. Open it with ` (backquote) or Shift+D, or ?dev=1 in the address.
// Builds a plain run object like run.js does; the duel itself stays the normal, pure simulation.
import { newRun, pickOffer, availableNodes, chooseNode, grantWishes, emptyFleet } from '../sim/run.js';
import { evolveFleet } from '../sim/branch.js';
import { CARDS } from '../sim/data.js';

export const devPresets = {
  where: [
    { id: 's1', label: 'Sector 1', jump: 0, phase: 'duel' },
    { id: 's2', label: 'Sector 2', jump: 1, phase: 'duel' },
    { id: 's3', label: 'Sector 3', jump: 2, phase: 'duel' },
    { id: 'boss', label: 'Boss', jump: 3, phase: 'duel' },
    { id: 'map2', label: 'Map, jump 2', jump: 1, phase: 'map' },
    { id: 'hangar', label: 'Hangar after sector 1', jump: 1, phase: 'hangar' },
    { id: 'hangar3', label: 'Hangar after sector 3', jump: 3, phase: 'hangar' },
    { id: 'won', label: 'Run won screen', jump: 4, phase: 'won' },
    { id: 'lost', label: 'Run lost screen', jump: 2, phase: 'lost' },
  ],
  fleet: [
    { id: 'auto', label: 'Usual for that point' },
    { id: 'none', label: 'No ships' },
    { id: 'strong', label: 'Strong fleet' },
  ],
};

// What a decent player has at the start of each jump (0 = first duel).
const USUAL = [
  { fleet: { fighter: 0 }, crystal: 0, cards: [], ship: { laser: 0, hull: 0, field: 0 } },
  { fleet: { fighter: 2, swarmer: 2 }, crystal: 1, cards: ['plate'], ship: { laser: 0, hull: 0, field: 1 } },
  { fleet: { fighter: 2, swarmer: 2, swarmer3: 1 }, crystal: 1, cards: ['plate', 'chain'], ship: { laser: 1, hull: 0, field: 1 } },
  { fleet: { fighter: 2, swarmer: 3, swarmer3: 2 }, crystal: 2, cards: ['plate', 'chain', 'twin'], ship: { laser: 1, hull: 1, field: 1 } },
  { fleet: { fighter: 2, swarmer: 3, swarmer3: 2 }, crystal: 2, cards: ['plate', 'chain', 'twin'], ship: { laser: 1, hull: 1, field: 1 } },
];

export function devRun(whereId, fleetId = 'auto', seed = 1, mode = 'classic') {
  const w = devPresets.where.find(x => x.id === whereId) || devPresets.where[0];
  const run = newRun(seed, 1, 0, '', mode), last = run.map.length - 1;
  // on the bigger maps the presets stand for places along the route: sector 1, the middle, near the end, the boss
  const J = (j) => (mode === 'classic' ? j : j >= 4 ? last + 1 : j >= 3 ? last : j * 2), jumpTo = J(w.jump);
  for (let j = 0; j < jumpTo && j < run.map.length; j++) {
    const n = run.map[j][0];
    if (!n.boss) run.outposts.push({ id: n.id, name: n.name, trait: n.trait, col: n.col, type: 'drill' });
    run.history.push({ node: n.id, name: n.name, won: true, t: 90, lost: 1, kills: 30 });
    run.stats.duels++; run.stats.kills += 30; run.stats.time += 90; run.nodeId = n.id;
  }
  run.jump = Math.min(jumpTo, run.map.length - 1);
  const u = USUAL[Math.min(USUAL.length - 1, w.jump)];
  run.fleet = { ...u.fleet }; run.crystal = u.crystal; run.cards = [...u.cards]; run.ship = { ...u.ship }; run.ore = 120; run.salvage = 60;
  if (fleetId === 'none') run.fleet = { fighter: 0 };
  if (fleetId === 'strong') { run.fleet = { fighter: 4, lancer: 2, bulwark: 1, swarmer: 1, lancer3: 1, bulwark3: 1, swarmer3: 1 }; run.crystal = 3; run.cards = CARDS.filter(c => c.rarity !== 'legendary').slice(0, 4).map(c => c.id); run.ship = { laser: 2, hull: 2, field: 3, ai: 2 }; run.ore = 400; } // PER-322: every branch; its parts and cards evolve the Mk III
  run.fleet = { ...emptyFleet(), ...run.fleet };
  run.dev = true;
  evolveFleet(run); // a Mk III whose recipe the preset has evolves at once (PER-322)
  if (w.phase === 'hangar') { run.phase = 'hangar'; run.offer = pickOffer(run, 3); run.offerPicked = false; run.wishGiven = false; grantWishes(run); }
  else if (w.phase === 'won' || w.phase === 'lost') { run.phase = w.phase; run.jump = w.phase === 'won' ? last + 1 : jumpTo; }
  else {
    run.phase = 'map';
    if (w.phase === 'duel') { const a = availableNodes(run); chooseNode(run, (a.find(n => n.type === 'fight' || n.boss) || a[0]).id); }
  }
  return run;
}
