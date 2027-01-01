// Mothership modules (PER-324): 3 slots, 10 modules, fitted in the hangar for ore. Part of the game's numbers (src/sim/data.js re-exports every file here).
// A module is fitted once (no levels), one per slot; a full ship swaps one out (the old one is gone, no refund).
//  mods: duel modifiers (same keys as cards). ship: the legacy part level it stands for (run.ship), read by evolutions and the AI wish code.
//  fx: what the duel does with it (flak, cloak, tractor and refine are new behaviour, see MODULE_FX).

export const MODULE_SLOTS = 3;
// PER-410 B: modules are finds now (an elite sector or an event offers 2, pick 1, fitted free); buying one with ore costs this much more.
export const MODULE_BUY = 1.4;
export const MODULE_OFFER = 2;

export const MODULES = {
  laser:   { name: 'Heavy laser',      text: 'Mothership laser hits 80 % harder and reaches further.', cost: 40, mods: { motherDmg: 1.8, motherRange: 24 }, ship: { laser: 2 }, kind: 'gun' },
  hull:    { name: 'Hull plating',     text: 'Mothership hull +50 %.', cost: 30, mods: { motherHp: 1.5 }, ship: { hull: 2 }, kind: 'hull' },
  ai:      { name: 'AI chip',          text: 'Mines and aims by itself, defends, times Overdrive, hints merges, asks for wishes.', cost: 55, mods: { ai: 2 }, ship: { ai: 2 }, kind: 'brain' },
  field:   { name: 'Repair drones',    text: 'Bigger repair field, always a little on, and two drones mend the worst-hit ship.', cost: 45, mods: { repair: 3 }, ship: { field: 3 }, kind: 'repair' },
  flak:    { name: 'Flak turret',      text: 'Shoots down enemy shots (spines, mortars, Longbows) that fly at the mothership.', cost: 35, mods: { flak: 1 }, kind: 'defence' },
  cloak:   { name: 'Cloak',            text: 'Once per fight, when the hull falls below half, nothing can hurt the mothership for 6 seconds.', cost: 60, mods: { cloak: 1 }, kind: 'defence' },
  tractor: { name: 'Tractor beam',     text: 'Every 6 seconds it drags the toughest enemy near the mothership in and holds it 2 seconds for the laser.', cost: 45, mods: { tractor: 1 }, kind: 'gun' },
  refinery:{ name: 'Ore refinery',     text: 'Every load a miner hands in pays 15 % more and charges Overdrive a little.', cost: 45, mods: { refine: 0.15 }, kind: 'economy' },
  yard:    { name: 'Fast yard',        text: 'New ships build 30 % faster.', cost: 30, mods: { fastBuild: 0.7 }, kind: 'economy' },
  capacitor:{ name: 'Overdrive capacitor', text: 'Overdrive charges 50 % faster and lasts 30 % longer.', cost: 40, mods: { odRate: 1.5, odTime: 1.3 }, kind: 'brain' },
};
export const MODULE_KEYS = Object.keys(MODULES);

// Numbers of the new behaviours. flak: every `every` s it removes up to `n` enemy shots within `range` px of the mothership.
// cloak: at hull below `at` of its maximum, for `time` s. tractor: every `every` s the strongest enemy within `range` (not the core, spines or the boss) is pulled
// `pull` px to the mothership and held `hold` s. refine: Overdrive charge per load handed in.
export const MODULE_FX = {
  flak: { range: 90, every: 0.3, n: 3 },
  cloak: { at: 0.5, time: 6 },
  tractor: { range: 150, every: 6, hold: 2, pull: 0.7 },
  refine: { od: 3 },
};
