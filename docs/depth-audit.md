# Deepline: depth audit (PER-332, 30 Dec 2026)

Severin: "I just buy builder, then a lot of fighters, and then a win is almost guaranteed." The persona matrix confirms it.

## What was measured
`tools/dl.py personas --personas all --scenarios all --seeds 1-40` plays whole runs (map, hangar, four fights) with 31 fixed plans (`src/sim/personas.js`)
in 12 starting scenarios. A plan never adapts, so a plan that wins above 70 % everywhere is a dominant strategy. `--tweak "ECON.minerStep=8;CURVE.coreHp=[...]"` sets numbers
of `data.js` for one run (an idea measured in two minutes, nothing saved). `--out file.json` keeps every run.

## Findings (before the fix, 40 seeds)
- Dominant plan: **8 or more miners first, then only fighters**: 80 % on a normal start, 98 to 100 % with a good start, 66 % over the seven shared starts. 10 and 12 miners first are as good.
- Everything else moves the result by under 10 points. Mothership parts and formations are traps (skipping them wins 40 and 28 points more). Overdrive and miner recall are worth nothing.
- The builder plan snowballs: boss 90 s, shorter than sector 1 (95 s); 32 of 34 win the boss.
- Nest sectors are won 63 %, Quiet 97 %: one extra card is not worth 34 points.
- A won run is 4.9 min of bot time (person about 9 to 12 min); core health +40 % adds only 11 %, so length must come from more fights.

## Built
- `ECON.minerStep = 5`, `minerFree = 4` (data.js), `buildCost(s, kind)` (duel.js): every miner above four costs 5 ore more (the Extra miners card raises the free number). Builder plan 80 to 50 % on a normal start, 66 to 49 % over the shared starts; the other plans do not move.
- Heat ladder 0 to 5 (`HEAT` in data.js), handicaps (`MUTATORS`), `run.heat` / `run.mutator` (RUN_VERSION 6, v5 saves migrate), `pilot.heatMax`, title buttons, "Again, harder" on the won screen. Heat 3 turns on the hive reaction.
- Switches kept OFF for later: `ECON.upkeep`, `ECON.armor`, `ECON.adaptViolet` (the hive makes violet drones when one ship type is over half of the fleet; on from Heat 3).
- Tests: `tests/test_personas.py` (repeatable, passive and rush never win, old plan beaten by 20+ points, no plan above 70 %), `tests/test_heat.py`.

## Heat numbers (builder plan, normal start, bots do not adapt, so people land higher)
Heat 0 to 5: 50, 22, 18, 8, 0, 5 %. Autopilot with Overdrive: 35, 48, 30, 15, 10, 2 %.

## Proposals
Ranked in the document on the ticket (`deepline-depth-audit-2026-12-30.html`) and on the drafts board `per-332-depth`.
Where each belongs: run length and map PER-320, hive variety PER-319, duel decisions PER-318, merge branches PER-322, cards and relics PER-323, modules PER-324, progress and daily seed PER-325.
