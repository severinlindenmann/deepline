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
| Full suite (about 20,000 runs, 22 players, 3 scenarios) | a few minutes (see the report) |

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
- `personas.mjs`: who plays. 12 player types plus one "always takes card X" player per card (smart, with AI chip, boost, idle, passive, rush,
  no parts, hull first, no merging, first node only, worst cards, a parametrised bot) and 3 scenarios (rank 1, rank 3, veteran). One registry:
  PER-332's wider persona matrix is added here, not built twice.
- `play.mjs`: plays a whole run (map, 3 duels, hangars, boss), checks the invariants every half second of game time, returns a small record.
- `invariants.mjs`: every rule the sim must obey, in one file (no NaN, ore never below 0, hp in range, units in the world, one mothership, unique ids,
  run numbers sane). Plus soft-lock (nothing changes for 90 s), timeout (a fight over 600 s), exception, run-guard, desync (every 10th seed is played twice and
  must give the same result), unused content (a card, part or ship nobody ever got).
- `balance.mjs`: worker pool on all cores, modes below, cache by code hash (same code = answer at once), JSON + one-page HTML report in `tmp/balance/`.
- `docs/balance/targets.json`: the target bands as data (win rate of the smart, idle and boost player, fight lengths, boss win rate), the plans of smoke and
  full, the knobs for tuning. `docs/balance/baseline.json`: the saved numbers.

| Mode | What | Time |
|---|---|---|
| `smoke` | about 600 runs, every player type, 3 scenarios; the gate every ticket runs before release | 15 s |
| `full` | about 20,000 runs (22 players x 3 scenarios x 300 seeds); overnight or before a release | minutes |
| `compare` | the same, shows every number that moved against the baseline, fails over a limit | 15 s |
| `sens` | change every number of the game by +-10 %, one at a time, same seeds: which numbers matter, which change nothing | about 1 min |
| `search` | an evolution strategy tries to break the game: it searches the bot's 12 knobs plus the hangar policy (which parts, which card first) for the best plan, tests it on seeds it never saw, says if a dominant strategy exists | about 2 min |
| `tune --metric winRate --band 0.30,0.40` | for each knob, bisects the scale that puts a metric into its band and prints a suggested diff of `data.js` (a human applies it) | about 2 min |
| `repro <player> <seed> [scenario]` | replays one run in detail, to look at a bug | 1 s |
| `selftest` | injects faults (NaN, negative ore, a second mothership, an unwinnable game, a crash) and checks the detectors fire | 3 s |

How a change is judged: the sim is deterministic, so the same code gives the same numbers exactly. Any difference to the baseline is a real effect of the
change. A number is "over the limit" when the win rate moved 8 points or more and the 95 % ranges do not overlap, a fight win rate 12 points,
a won-run time 12 %, or any bug count went up. A deliberate change: run `tools/balance.sh smoke --update-baseline` and commit the baseline.

## Machine learning: decided against, for now
A small local model (a policy network trained with stable-baselines3 or imitation) would need an environment wrapper around the JS sim (a bridge or a port),
a Python ML stack, and training hours; it finds exploits a search over 12 knobs plus the hangar policy does not. The evolution search is the
cheapest first step and runs in the same process. If `search` finds nothing but players still find tricks, the next step is MCTS for fights (in JS, same
process), not a neural network. Reconsider when the game has so many decisions per fight that knob vectors cannot express a plan.

## Tokens
Everything runs as a script. An agent reads only the 25-line terminal summary (or the one-page report). The rule is in the `deepline-dev` skill and in the
done-when of every Deepline ticket: run `tools/balance.sh smoke`, paste its GATE line and what moved.
