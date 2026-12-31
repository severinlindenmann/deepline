// Research, data cores and paints (PER-325). Part of the game's numbers (src/sim/data.js re-exports every file here).
// Data cores buy OPTIONS: an item with `lab: <cores>` (in cards.js, map.js) is left out of the pool until the pilot buys it, never raw power.
// A run copies the pilot's bought items into run.lab; a run without run.lab (tests, old saves, bots) has everything open.

// Cores a run brings: per won sector, per kept bounty and for winning; `heat` raises every payment by `heat` each step (rounded).
export const CORES = { sector: 1, elite: 2, boss: 3, win: 3, bounty: 1, lost: 0, perHeat: 0.2 };
export const coreFactor = (heat) => 1 + CORES.perHeat * (heat | 0);

// Ship paints: the outline colour of your fleet. `rank` is the pilot rank that opens it.
export const PAINTS = [
  { id: '',      name: 'Cyan',   color: '#16506a', rank: 1 },
  { id: 'ember', name: 'Ember',  color: '#9a3b14', rank: 7 },
  { id: 'gold',  name: 'Gold',   color: '#8a6a12', rank: 10 },
];
