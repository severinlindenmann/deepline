# Balance gate (PER-343)

Plays thousands of whole Deepline runs (map, 3 duels, hangars, boss) with bots on all cores, watches for bugs, and compares the numbers with a saved baseline.
No AI tokens: scripts do the work, you read a 25-line summary. Design and decision: `docs/balance/research.md`.

```
sh tools/balance.sh smoke              # about 630 runs, 15 s: run it before every release
sh tools/balance.sh plan --mode modules   # any plan of docs/balance/targets.json (here: the 10 mothership modules, PER-324), on extra power
sh tools/balance.sh full               # every persona x scenario x 40 seeds, minutes: before a big release (run in the background)
sh tools/balance.sh smoke --update-baseline   # a change moved numbers on purpose: save them (commit docs/balance/baseline.json)
sh tools/balance.sh sens [--persona smart --seeds 1-40 --pct 10 --only CURVE]   # which numbers matter (each +-10 %)
sh tools/balance.sh search [--gens 8 --pop 16]                  # evolution search for a dominant strategy
sh tools/balance.sh tune --metric winRate --band 0.30,0.40 [--knob coreHp]   # which knob puts it in the band; prints a data.js diff
sh tools/balance.sh repro smart 17 standard                         # one run in detail
sh tools/balance.sh selftest                                    # do the detectors still fire?
```
`sh tools/balance.sh` needs `uv` only; Node comes from the `nodejs-wheel-binaries` package. Options: `--cores N` (default 4, at most 4 (PER-364); runs niced 15, so the host stays responsive; use extra-power for long sweeps), `--no-cache`. Results: `tmp/balance/<mode>.json|html`
(not in git); `.balance-cache/` holds the answer for unchanged code, so a second run of the same code is instant.

## Files
| File | What |
|---|---|
| `balance.mjs` | modes, worker pool, cache, summary |
| `play.mjs` | plays one run, watches invariants, overrides of data.js numbers |
| `personas.mjs` | re-exports the game's own matrix `src/sim/personas.js` (PER-332): **the one registry**, add a persona or scenario there |
| `invariants.mjs` | rules that must always hold (duel and run): add a line when you add a rule |
| `stats.mjs` | win rate ranges, baseline compare, targets, unused content |
| `report.mjs` | one-page HTML |
| `selftest.mjs` | injects faults, checks detectors |
| `docs/balance/targets.json` | target bands, plans of smoke and full, tuning knobs |
| `docs/balance/baseline.json` | saved numbers (smoke, full) |

## What the gate says
- `BUGS` any of: nan, negative, overheal, bounds, runaway, one-mother, dup-id (state broke a rule), run-* (run broke a rule), soft-lock (nothing changes for 90 s),
  timeout (a fight over 600 s), exception, run-guard, desync (same seed, two different runs). Any new bug fails the gate.
- `VS BASELINE`: every number that moved. `!!` = over the limit (win rate 8 points and non-overlapping 95 % ranges, a fight win rate 12 points, run time 12 %).
  The sim is deterministic, so unchanged code gives identical numbers.
- `TARGETS`: bands from `docs/balance.md` as data. Off-target is a warning (the design work), not a gate failure.
- `UNUSED`: a card, part or ship nobody ever got.
