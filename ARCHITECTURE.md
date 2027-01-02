# Deepline architecture (one page; read this before opening big files)

Plain ES modules plus Canvas 2D, no build step. Print the live map of every module with its header line and exports: `python3 tools/api.py [sim|render|ui]`.

## Layers (who may import whom)
```
src/sim/      pure: no DOM, no Math.random, no clock, no Math.sin/cos (use dmath.js). imports only sim files
src/render/   reads sim state and events, draws; never changes the sim. imports sim + render
src/ui/       HTML builders and helpers for screens/overlays; imports sim, render
src/shell/    the game shell, in the order it loads: core (page helpers, renderer, sound, pilot, setMode, save),
              flow (title -> map -> duel -> hangar -> boss), events, devmode, lobby (live 1v1), panels (overlays,
              key caps, stances), input (act(), keys, touch), pause, hud. Shared state is S, cross-part calls go
              through A (shell/state.js); a part imports only state.js, core.js, sim, render and ui, so no cycles
src/main.js   entry: imports the shell parts in order, the fixed-step loop, boot, test hooks window.__dl
src/audio.js, src/kv.js   Web Audio from events; save store
```
The player acts only through `command(state, cmd)`; seed + command log replays a game (ghosts, lockstep 1v1, tests).

## Where to change what
| I want to ... | Open |
|---|---|
| change a number (cost, hp, damage, curve) | its table in `src/sim/data/`: `units.js` (ships, motherships), `combat.js` (combat, repair, formations, stances, elites, boss), `upgrades.js` (parts, field upgrades, Overdrive), `cards.js` (cards, traits), `map.js` (map, node types, events), `sectors.js` (levels, CURVE, ECON, Heat, `sectorLevel`), `ai.js` (autopilot, AI chip, live 1v1); `python3 tools/api.py data` lists every table. Code imports from `src/sim/data.js`, which re-exports them all. Then `sh tools/balance.sh smoke` |
| add or change a unit, card, trait, part, formation, mutator | its table in `src/sim/data/`; behaviour in `src/sim/duel.js` (`step`, `think`, `applyCmd`); sprite in `render/sprites.js` |
| change run flow (map, hangar, cards, save) | `src/sim/run.js` |
| change how the fleet fights or what a click does (stances) | `STANCES` in `data.js`, `src/sim/stance.js` (shared by duel.js and versus.js) |
| change what a bot or persona does | `src/sim/bot.js`, `src/sim/personas.js` |
| change drawing, effects, light | `src/render/*` (header line of each file says what it is) |
| the inventory shop (swap, sell, buy; PER-406) | `src/ui/shop.js` (HTML), `shopAct` in `src/shell/panels.js` (clicks), `css/shop.css` |
| change a screen, button, HUD, CSS | markup in `index.html` (about 25 KB plus the inline logo line), styles in `css/*.css` (see Styles below), `src/shell/hud.js` (HUD), `src/shell/flow.js` and `events.js` (screens), `src/ui/*` |
| change sound | `src/audio.js` |
| change keys or touch | `src/shell/input.js` (bindings in `src/ui/keys.js`) |
| add a test hook | `window.__dl` in `src/main.js` |
| live 1v1 | `src/sim/versus.js`, `src/ui/versus.js`, server in `publish/deepline` |
| the lean game (default start, PER-418): endless depth, 4 buttons, first minute | numbers in `src/sim/data/lean.js` (`LEAN`: boss every 3rd depth, step per depth, fleet cap, early sectors); run and level in `src/sim/lean.js`; the miners rule in `src/sim/miners.js` (only when the duel has `mods.lean`, and the sim then ignores formation, stance, autopilot, bounty, field and craft commands); bots and whole lean runs in `src/sim/leanplay.js` (`node tmp/leansim.mjs`-style sweeps); screens, button unlocks and the first-minute word in `src/shell/lean.js`; looks in `css/lean.css` (everything scoped to `body[data-lean]`). Lean is on for a plain address; `?classic=1` or any `mode=` (tests, old links) is the classic game. Balance: `python3`-free sweep = `playLean(seed, 'classic'\|'smart', maxDepth)` |
| daily run, run history, Hall of fleets, share card | `src/sim/hall.js` (rules), `src/ui/hall.js` + `src/ui/share.js` (page, card text), `src/shell/hall.js` (wiring), board `api/daily` in `publish/deepline` |

## Styles (css/, PER-347)
Six files, loaded in this order by `index.html`; a later file overrides an earlier one (the look was built in passes), so the order is the cascade:
`base.css` (variables, fonts, first layout) -> `redesign.css` (PER-299) -> `look.css` (PER-331 art direction) -> `command-bar.css` (PER-317 bar, hangar, map, end screens) -> `overlays.css` (star map, inventory, key caps, pause menu, big map) -> `planets-factions.css` (planet card, mothership choice) -> `events-bounties.css`, `cards.css`, `pilotfile.css`, `hall.css`, `branches.css` (PER-322 merge branches, codex) -> `polish.css` (PER-358 fixes from the UX pass) -> `shop.css` (PER-406 the shop in the inventory, linked last).
A rule for a new screen goes in the newest file it belongs to, or a new file linked last. `tools/bundle.py` inlines them for the one-file build. Moving or merging rules: prove it with `tools/same_look.py` (computed style of every element on 10 screens x 3 sizes must stay identical).

## Tests and gates (cheapest first)
0. `sh tools/lint.sh` : Biome with bug-catching rules only (undeclared names, unused imports, unreachable code, duplicate keys; no style, no formatter), under a second. `--fix` removes unused imports. Installs pinned Biome into `tmp/tools` once.
All of them in one command: `sh tools/check.sh [browsers]`. Size and token numbers: `python3 tools/health.py`.
1. `sh tools/balance.sh smoke` : about 630 whole runs on all cores, 15 s (0.2 s if nothing changed); required after any change in `src/sim/`.
2. `uv run --with playwright python tools/dl.py e2e [-k name]` : browser tests in headless Brave; use `-k` while working, whole suite before the PR.
3. `sh tools/nodetest.sh` : node tests of the sim, no browser (`tests/node/*.mjs`), parallel, 2.5 s. `rules.mjs` checks the project rules (sim pure, layers, no shell cycles). `golden.mjs` replays 4 whole-run duels + 1 autopilot duel and checks the digest pinned as `GOLDEN` in `tests/test_lockstep.py`; it must stay equal in every refactor (change it only when the rules change on purpose).
4. Whole browser suite: `uv run --with playwright python tools/dl.py e2e --jobs 4` runs it in 4 parallel browsers, shards balanced by the test times of the last run (`tmp/e2e-times.json`): about 50 s instead of about 180 s one after the other (125 tests, 31 Dec, busy machine).

## Limits for workers and browsers (PER-360)
BATTLEBOX also runs orch and other helpers, so no Deepline job may use the whole machine. **Never start workers or browsers by hand: always through `tools/limit.sh <profile> -- <command>`** (`tools/limit.py`). `dl.browser()` refuses to start outside it (`DL_ALLOW_UNLIMITED=1` only for a person at the keyboard).
| Profile | Used by | Workers | Brave | Total RAM / per process | Time | Slot |
|---|---|---|---|---|---|---|
| `test` | `tools/nodetest.sh` | cores/4, at most 4 | 0 | 6 GB / 2 GB | 10 min | no |
| `smoke` | `balance.sh smoke`, `repro` | cores/4, at most 4 | 0 | 6 GB / 4 GB | 40 min | yes |
| `full` | `balance.sh full/compare/sens/search/tune` | cores/2, at most 4 | 0 | 10 GB / 6 GB | 4 h | yes |
| `e2e` | `tools/e2e.sh`, `check.sh`, QA suite | 2 | max 2 | 6 GB / 1.5 GB | 30 min | yes |
| `browser` | one-off `dl.py shot`, playtest, gifs ... | 1 | 1 | 4 GB / 1.5 GB | 30 min | yes |
| `extra` | `balance.sh full/search/tune/sens` | 4 on the Mac | 0 | (on the Mac) | 4 h | no, when a Mac is on |
| `extra-test` | `tools/nodetest.sh` | 4 on the Mac | 0 | (on the Mac) | 10 min | no |
| `extra-smoke` | `balance.sh smoke --extra` | 4 on the Mac | 0 | (on the Mac) | 40 min | no |
| `extra-e2e` | `tools/e2e-matrix.sh` | 2 shards per engine on the Macs | 0 here | (on the Mac) | 30 min | no |
| `extra-qa` | QA scripts that run on Linux browsers | 4 on the Mac | 0 here | (on the Mac) | 30 min | no |
- Every job runs niced (`nice 15`, and `taskpolicy -b` background QoS for full, `taskpolicy -c utility` for the rest: background QoS keeps a job on the efficiency cores only, which made a smoke gate take more than 16 minutes), in its own process group. A watchdog samples the process tree every second and kills a process over its RSS cap, the whole job over the total cap, the process-count cap or the time. The group is killed on exit, Ctrl-C and SIGTERM, so no python or Brave stays behind. Peak procs, RSS, CPU and Brave count print as a `LIMIT ...` line (also in `/Volumes/Scratch/Personal/deepline-locks/stats.jsonl`): put it on the ticket.
- **Extra power (PER-360, PER-377):** the owner's two spare MacBooks (Linux VMs) take the heavy work so this host stays light. `tools/limit.py` decides (`route()`, tested in `tools/test_limit.py`):
  - **Always a Mac when one answers:** `e2e` (the whole browser suite: `tools/e2e.sh`, `check.sh`) as `DL_REMOTE_SHARDS` (4) shards at once, Playwright's own Linux Chromium, merged into one summary; `extra` (balance full/search/tune/sens), `extra-test` (sim tests), and when asked `extra-smoke` (`sh tools/balance.sh smoke --extra`) and `extra-qa`.
  - **A Mac when this host is busy:** `smoke` goes remote by itself when the load average per core is over `DL_REMOTE_LOAD` (0.5) or the heavy slot is taken; a quiet host runs it here.
  - **Always here:** `browser` (real Brave/Chrome, `dl.py shot`, playtest, gifs), `measure`, `--update-baseline`, `compare`, `repro`, `--local`, `EXTRA_POWER=off`, and tests marked `local_only` (`test_same_hash_in_two_browsers`, `test_two_browsers_play_one_live_duel_to_the_end`: they need Brave + WebKit on the Mac and the publish app; skipped on a Mac).
  - **Fallback:** no Mac answers (or `extra-power` is missing): the local profile with its slot, at once, never waiting for a Mac.
  - **Both Macs:** each shard is its own `extra-power run`; extra-power puts a run on the least busy Mac (a waiting run counts as load) and a Mac takes one job per 2 CPUs and 4 GB, so shards spread over both and wait in line when full.
  - **QA matrix:** `sh tools/qa.sh --remote [quick|full]` runs the QA scenarios on the Macs in Playwright's Linux Chromium, Firefox and WebKit (`extra-qa`); real Brave/Chrome QA (`qa.sh` without `--remote`) stays here. `sh tools/e2e-matrix.sh [chromium,firefox,webkit]` runs the whole suite once per engine on the Macs (`DL_ENGINE`, Playwright 1.64.1 pinned in `DL_REMOTE_PLAYWRIGHT`; the Macs have these browsers installed, never `playwright install` there). `dl.browser()` uses Brave only when it exists (macOS), else Playwright's own build, so tests must not depend on Brave fonts, GPU or audio.
    - A Mac may switch off mid-run: a shard that dies without its summary runs again (twice), and the Macs are shared with other workspaces, so a matrix can wait in line (its timeout is 90 min, `DL_MATRIX_TIMEOUT`). Both Macs have Firefox since MGMT-318; `DL_FIREFOX_SKIP=<mac>` can leave one out. Tests may set `<test>.skip_engines = ('webkit',)`. Known engine differences (31 Dec): WebKit/Firefox text is 2 px wider in the bottom bar; Firefox logs `Navigated away from page` in test_factions2; one WebKit flare test in test_factions3 fails.
  - A green run on a Mac is a hint, not merge evidence (extra-power rule): say "ran on extra power" on the ticket. Only the VM gets a snapshot of the git tree (no secrets, no `.git`).
- Local host rule: at most 1 heavy job (the slot) and 2 Brave browsers; use the default scripts (`e2e.sh`, `balance.sh`, `nodetest.sh`, `check.sh`, `e2e-matrix.sh`), never raw playwright or node on the host.
- Host-wide: ONE heavy job at a time across all tickets (Management, PER-364; `DL_SLOTS`, fcntl locks in `/Volumes/Scratch/Personal/deepline-locks`; a dead job frees its slot by itself). A job without a free slot waits and says who holds one. Inside a limited job a nested `limit.sh` takes no second slot and keeps the outer caps.
- `tools/reap.sh` (runs at the start of every limited job; `--dry` only lists) kills Deepline orphans older than 30 minutes: headless Brave with the mock-keychain flag, python/node processes of a Deepline checkout whose parent is gone. Nothing else.
- Balance workers are threads in one node process (each thread runs many games), so its per-process cap is the large one. Balance workers come from `DL_WORKERS` (without it 2), `check.sh` and `e2e.sh` run at most 2 browser shards; a shard test that drives its own browser (lockstep, versus) may briefly add one each, so the job stops only above 4. `python3 tools/test_limit.py` tests the limiter (part of `check.sh`).

## Habits that keep tickets cheap
- Numbers: `python3 tools/magic_numbers.py [file]` lists numbers in sim code that are not in `src/sim/data/` (410 on 31 Dec 2026). When your ticket changes such a line, move its number into a data table (golden trace and balance baseline must stay identical); never move them all at once.
- Read `tools/api.py` output and this page first; open only the file you change.
- Do not read `index.html` or a css file whole: `grep -n` the id or class in `index.html css/`, then read that range.
- Shell code rules (PER-347): a module variable that another part writes lives in `S` (`S.mode`, `S.run`); a function another part calls is registered with `Object.assign(A, { ... })` at the end of its file and called as `A.name()`. Never import one shell part from another (only `state.js` and `core.js`): `tools/bundle.py` cannot bundle import cycles.
- One name per `export const` line reads best; the bundle handles `export const a = 1, b = 2` too.
- Several tickets run at once: keep edits to `index.html` and one shell part small and local; new code goes in a new module when it is more than about 40 lines.
- New files: aim for under 400 lines, one header comment line saying what the file is.
