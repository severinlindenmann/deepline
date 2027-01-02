// The lean run (PER-418): endless depth. Pure: plain data in, plain data out. A lean run is a normal run (run.lean = 1) whose map grows
// by one sector per depth; the duel, the hangar cards and the save are the normal ones, the ruleset is LEAN (data/lean.js, miners.js).
import { makeRng } from './rng.js';
import { LEAN, SECTOR_NAMES, BOSS_NAME, TIER, COMBAT_KINDS, sectorLevel } from './data.js';
import { newRun, chooseNode, duelSetup, finishDuel, currentNode, hangarMerge, hangarBuild, leaveHangar } from './run.js';

export const isBossDepth = (d) => d % LEAN.bossEvery === 0;
export const leanDepth = (run) => (run && run.lean ? run.jump + 1 : 0); // the depth you are in (or about to enter)
// Difficulty tier of a depth: a steady climb, a boss a little above its depth (CURVE has 5 rows, k 4 is its end).
export const leanK = (d) => +((d - 1) * LEAN.step + (isBossDepth(d) ? LEAN.bossK : 0)).toFixed(3);
export function leanNode(run, d) {
  const boss = isBossDepth(d), r = makeRng(run.seed * 977 + d * 31);
  return { id: `d${d}`, col: d, idx: 0, name: boss ? BOSS_NAME : SECTOR_NAMES[(run.seed + d * 7) % SECTOR_NAMES.length], trait: boss ? null : d === 1 ? 'quiet' : r.pick(LEAN.looks),
    type: boss ? 'boss' : 'fight', ...(boss ? { boss: true } : {}), k: leanK(d), seed: run.seed * 101 + d * 17, links: [] };
}
export function newLeanRun(seed, rank = 1, mother = 'prospector', lab = null, cadet = false) {
  const run = newRun(seed, rank, 0, '', 'classic', mother, lab);
  run.lean = 1; run.ghost = null; run.autoLock = false; run.branchAsked = true; run.cadet = !!cadet; run.map = [[leanNode(run, 1)]];
  chooseNode(run, 'd1');
  return run;
}
// The level of one lean sector: the normal sector of that tier, with the lean numbers on top. Past the end of the curve the hive keeps growing.
export function leanLevel(run, node) {
  const L = sectorLevel(node, node.col, 0, !!run.cadet, false), over = Math.max(0, node.k - 4), O = LEAN.over;
  const E = LEAN.early, warm = node.col === 1 ? E.core1 : node.col >= 2 && !node.boss ? 1 + E.core * Math.max(0, (E.till - node.col) / (E.till - 2)) : 1; // early depths: a sector is a fight, not a walk over
  L.coreHp = Math.round(L.coreHp * LEAN.coreMul * warm * (node.boss ? LEAN.bossCore * (node.col === LEAN.bossEvery ? LEAN.early.boss1 : 1) : 1) * (1 + O.coreHp * over));
  L.hiveHp = +(L.hiveHp * (1 + O.hiveHp * over)).toFixed(2); L.hiveDmg = +(L.hiveDmg * (1 + O.hiveDmg * over)).toFixed(2);
  L.hive = { ...L.hive, waveStart: L.hive.waveStart + Math.round(O.waveStart * over), ...(node.boss ? {} : { waveGrow: +(1 + (L.hive.waveGrow - 1) * LEAN.waveGrow).toFixed(3) }) }; // swarms grow slower than your income (round 3)
  if (node.col <= LEAN.early.depths) { L.hive = { ...L.hive, ...LEAN.early.hive }; L.spines = L.spines.slice(0, LEAN.early.spines); } // the first sector teaches: a small guard, no spines
  L.start = { ...L.start, miners: LEAN.miners, crystal: 0, ...(node.col === 1 ? { ore: (L.start.ore || 0) + LEAN.early.ore1, fighters: (L.start.fighters || 0) + LEAN.early.fighters1 } : {}) }; L.field = { ...L.field, crystals: 0 }; // no crystal: no Mk III
  delete L.convoy; delete L.wrecks; L.mortars = []; // no convoys, wrecks or mortars (a mortar wants Spear)
  L.k = node.k; L.subtitle = node.boss ? `Depth ${node.col} · the Brood Heart` : `Depth ${node.col}`;
  return L;
}
export function leanDuelSetup(run) {
  const d = duelSetup(run), n = currentNode(run);
  d.level = leanLevel(run, n);
  d.opts.ghost = null; d.opts.bounty = ''; d.opts.auto = {}; d.opts.formation = 'wall';
  d.opts.mods = { ...d.opts.mods, lean: 1, ai: Math.max(1, d.opts.mods.ai || 0), outFlow: 0 };
  return d;
}
// Take a finished duel into the run. A won Brood Heart does not end the dive. The fleet is merged and topped up for the ore you have left.
export function finishLean(run, s) {
  const n = currentNode(run), boss = !!n.boss, won = s.phase === 'won';
  if (boss && won) n.boss = false; // finishDuel ends a run at a won boss
  finishDuel(run, s);
  if (boss) n.boss = true;
  run.outposts = []; run.depthDone = Math.max(run.depthDone || 0, won ? n.col : n.col - 1);
  if (won) { run.map.push([leanNode(run, n.col + 1)]); leanAuto(run); }
  return run;
}
// The fleet is kept in shape for you: merge what can be merged, then build with the ore that is left.
export const fleetSize = (run) => COMBAT_KINDS.reduce((a, k) => a + (run.fleet[k] || 0), 0);
// The hangar holds LEAN.keep ships: past that the weakest are left behind, so a bigger fleet comes from merging, not from counting.
function trim(run) {
  while (fleetSize(run) > LEAN.keep) { const k = COMBAT_KINDS.filter(x => run.fleet[x] > 0).sort((a, b) => TIER[a] - TIER[b])[0]; run.fleet[k]--; }
}
export function leanAuto(run) {
  let n = 0;
  trim(run);
  while (n++ < 40 && hangarMerge(run));
  while (n++ < 80 && fleetSize(run) < LEAN.keep && hangarBuild(run));
  trim(run);
}
// After the card: the next depth starts.
export function leanNext(run) {
  if (!leaveHangar(run)) return false;
  return chooseNode(run, `d${run.jump + 1}`);
}
