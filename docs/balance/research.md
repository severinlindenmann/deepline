# Deepline balance simulation: research and decision (PER-343, 30 Dec 2026)

## Question
Severin wants a system that plays a huge number of Deepline games by script (almost no AI tokens, as much computer as possible), finds bugs and
balance problems, and re-runs quickly after every change. Python or Rust, whichever is faster. Must the sim be ported?

## Measured today (Mac Studio, 18 cores)
| How | Speed |
|---|---|
| Existing `tools/dl.py sim --run` (Playwright + headless Brave, one page, one core) | 40 whole runs in 3.1 s = 13 runs/s |
| The same sim under Node 24, plain `import` of `src/sim/*.js` (only a `src/sim/package.json` with `"type":"module"` was added) | 40 runs in 4.4 s on a cold start = 9 to 13 runs/s per core, 167,000 ticks/s, result identical to Brave (smart wins 21 of 40) |
| Node, 18 worker threads (`tools/balance`) | 620 runs in 14.8 s = about 42 runs/s wall (the Mac has 8 or 10 fast cores; the others are slower), 49 hours of game time per 15 s |
| Full suite (about 21,600 runs, first version with 22 players and 3 scenarios) | 240 s = 90 runs/s, 1,739 hours of game time |

A whole run is about 18,000 ticks of 1/60 s. One run costs about 0.1 s of one core.

## Options
| Option | Speed | Cost | Risk |
|---|---|---|---|
| **A. Run the JS sim in Node worker threads (chosen)** | 40 runs/s on this Mac, 10,000 runs in 4 min | no new language; Node comes from the `nodejs-wheel-binaries` Python package through `uv`, nothing installed on the Mac | none: it is the same code as the game, so no drift |
| B. Port the sim to Rust | 50 to 500 times faster per core (a guess; Rust is not installed here, and the port is 1,800 lines of float-exact game logic) | a Rust toolchain on the Mac, a second implementation, a golden-trace test per seed forever | the two sims drift apart; every balance change must be made twice; the live 1v1 duel must keep one source of truth |
| C. Compile the JS (QuickJS, Bun, JIT tricks) | at most 1.5 to 2 times | new runtime | not worth it: V8 is already the fast engine |

**Decision: A.** The speed gain of B is not needed. The full suite of 20,000 runs is minutes, a smoke check of 600 runs is 15 s. A second sim
would only buy seconds, and cost correctness. Revisit B only when a single full run needs more than about 10 minutes (a much bigger game).
No question to the owner was needed: no Rust toolchain was added.

## Solution (all in `tools/balance/`, one command `tools/balance.sh <mode>`)
- The players are PER-332's matrix, `src/sim/personas.js` (30+ personas: smart, spam, allMiner, idle, boost, rush, passive, phone, aiChip, relay and the ablations of
  smart; 12 scenarios: standard, rich, bulwark, veteran, heat1 to heat5, scarce, nestRoad, quietRoad). It is the only registry: a new persona or scenario added there is
  played by the gate. `playRun` got two small hooks (`opts.watch`, `opts.plan`), nothing else changed there.
- `play.mjs`: plays a whole run through `playRun`, checks the invariants every half second of game time, returns the row.
- `invariants.mjs`: every rule the sim must obey, in one file (no NaN, ore never below 0, hp in range, units in the world, one mothership, unique ids,
  run numbers sane). Plus soft-lock (nothing changes for 90 s), timeout (a fight over 600 s), exception, run-guard, desync (every 10th seed is played twice and
  must give the same result), unused content (a card, part or ship nobody ever got).
- `balance.mjs`: worker pool on all cores, modes below, cache by code hash (same code = answer at once), JSON + one-page HTML report in `tmp/balance/`.
- `docs/balance/targets.json`: the target bands as data (win rate of the smart, idle and boost player, fight lengths, boss win rate), the plans of smoke and
  full, the knobs for tuning. `docs/balance/baseline.json`: the saved numbers.

| Mode | What | Time |
|---|---|---|
| `smoke` | about 630 runs: 12 player types on the standard start plus 3 on 6 harder or different starts; the gate every ticket runs before release | 15 s |
| `full` | every persona x every scenario x 40 seeds (about 15,000 runs); before a release or after a big change | a few minutes |
| `compare` | the same, shows every number that moved against the baseline, fails over a limit | 15 s |
| `sens` | change every number of the game by +-10 %, one at a time, same seeds: which numbers matter, which change nothing | about 1 min |
| `search` | an evolution strategy tries to break the game: it searches a whole plan (miners, attack power, reaction time, formations, Overdrive, recall, which parts, AI chip, which sector) for the best plan, tests it on seeds it never saw, says if a dominant strategy exists | about 2 min |
| `tune --metric winRate --band 0.30,0.40` | for each knob, bisects the scale that puts a metric into its band and prints a suggested diff of `data.js` (a human applies it) | about 2 min |
| `repro <player> <seed> [scenario]` | replays one run in detail, to look at a bug | 1 s |
| `selftest` | injects faults (NaN, negative ore, a second mothership, an unwinnable game, a crash) and checks the detectors fire | 3 s |

How a change is judged: the sim is deterministic, so the same code gives the same numbers exactly. Any difference to the baseline is a real effect of the
change. A number is "over the limit" when the win rate moved 8 points or more and the 95 % ranges do not overlap, a fight win rate 12 points,
a won-run time 12 %, or any bug count went up. A deliberate change: run `tools/balance.sh smoke --update-baseline` and commit the baseline.

## What the first runs found (30 Dec 2026, main with PER-332 and PER-316; numbers in `docs/balance/baseline.json`)
Design leads for the other Deepline tickets (PER-332, PER-338). Nothing in the game was changed for them here. Bugs: none in 14,880 runs (full) and 630 (smoke).
- **A dominant strategy exists.** `search` (6 generations, held-out seeds): a plan that reacts every 0.23 s instead of 0.5 s, builds 6 miners, attacks at power 24 (not 16) and uses no formations, no Ring and no Overdrive, buying only the laser part, wins **81 %** against **21 %** for the smart plan (+60 points). So formations and Overdrive cost more than they give, and patience plus quick reactions beat the hints.
- `slow` (decides every 3 s) wins 52 % against smart's 20 %: reacting less often is better, which means the smart plan's constant orders are harmful.
- Buying mothership parts is a trap: `no-parts` wins 60 % (51 % over all 12 starts, the best persona overall) against smart's 20 %. The AI chip is a trap too: `aiChip` 20 %, the boss lost half the time.
- `idle` (autopilot only, zero clicks) wins 95 % on a rich start and 78 % with a veteran fleet, but 8 % on the standard start: watching must not win, so the rich and veteran starts are too easy.
- Steepness: smart wins 0 % at heat 3 and above (the boss is never beaten), 5 % when every sector is a Nest, 5 % scarce. Heat 1 is already 2 % for the autopilot.
- Fight lengths are about 110 to 125 s each, and the boss (114 s) is not longer than sector 3 (target: rising to 180 to 240 s).
- `miners-16` loses sector 1 every time; `careful` (waits for power 40) takes 300 s in sector 1.
- Cards `glass`, `iron`, `quick` are never held in these runs (rank unlocked, not offered at rank 1): shown by the UNUSED line.

## Machine learning: decided against, for now
A small local model (a policy network trained with stable-baselines3 or imitation) would need an environment wrapper around the JS sim (a bridge or a port),
a Python ML stack, and training hours; it finds exploits a search over 12 knobs plus the hangar policy does not. The evolution search is the
cheapest first step and runs in the same process. If `search` finds nothing but players still find tricks, the next step is MCTS for fights (in JS, same
process), not a neural network. Reconsider when the game has so many decisions per fight that knob vectors cannot express a plan.

## Tokens
Everything runs as a script. An agent reads only the 25-line terminal summary (or the one-page report). The rule is in the `deepline-dev` skill and in the
done-when of every Deepline ticket: run `tools/balance.sh smoke`, paste its GATE line and what moved.
