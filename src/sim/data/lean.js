// The lean game (PER-418): endless depth, 4 buttons. Part of the game's numbers (src/sim/data.js re-exports every file here).
// A lean run is the normal duel and hangar with a lean ruleset: no map, modules, outposts, Heat, formations, stances, crystal or events.
//  bossEvery: the Brood Heart waits at every 3rd depth. step: how much harder (CURVE tier k) each depth is; bossK: a boss is this much above its depth.
//  coreMul: the hive core's health against the classic curve (a lean sector lasts 60 to 90 s). over: past the end of CURVE (k 4) the hive grows by these shares per tier.
//  early.fighters1: fighters at the start of depth 1; early.boss1: the first Brood Heart's core on top of bossCore (it fell in 25 s in the playtests).
//  waveGrow: share of the classic swarm growth per wave in a normal sector (a long sector snowballed past the ore income).
//  minerBack: a lost miner is built again free, in this many times its build time.
//  keep: ships the hangar holds between sectors (the weakest stay behind). miners: kept by the game (it builds a lost one again). cut: cards of systems that are not in the lean game.
export const LEAN = {
  bossEvery: 3, step: 0.27, bossK: 0.15, bossCore: 0.6, coreMul: 0.7, miners: 3, minerBack: 2, waveGrow: 0.5, keep: 10,
  over: { coreHp: 0.3, hiveHp: 0.2, hiveDmg: 0.08, waveStart: 0.6 },
  early: { depths: 1, spines: 0, core: 1, core1: 3.5, ore1: 40, fighters1: 3, boss1: 1.4, till: 8, hive: { defCap: 2, spawnEvery: 13, waveStart: 1, firstWave: 50 } },
  looks: ['quiet', 'rich'],
  cut: ['lance', 'pack', 'bastion', 'forge', 'vein', 'siege', 'autopilot'],
};
