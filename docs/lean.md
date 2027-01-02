# The lean game (PER-418)

Severin picked these parts on the drafts board `per-417-lean` (2 Jan 2027); this is the default start of the live link. The classic game is behind `?classic=1`.

## What is in it
The duel against the hive, a tap that sends the whole fleet, building fighters, merging two into one (Lancer, Bulwark or Swarmer), Overdrive, the Brood Heart boss, three motherships (Prospector, Bulwark, Carrier).
Four buttons: **Fighter, Merge, Overdrive, Recall** (Recall = the fleet flies home). Miners are automatic: the game keeps 3 at work, builds a lost one again, and they flee a swarm by themselves (AI chip level 1).

## Run shape: endless depth
A sector is a depth. Depth is the score; you dive until you fall. The Brood Heart waits at every 3rd depth. After a sector: the fleet is merged and topped up by the game, then one screen with 3 cards, and the next depth starts. The best depth is saved.
The fleet is capped at `LEAN.keep` ships between sectors (the weakest stay behind), so it grows by merging and cards, not by counting. Past the end of the curve (k 4) the hive keeps growing (`LEAN.over`).

## First minute
A plain address opens in a fight, no title, no ship choice. One pulsing word (TAP THE HIVE), then one button at a time: Fighter (3 s), Merge (two fighters), Overdrive (first swarm), Recall (15 s later). Saved in `deepline.lean.tut`; a returning player has all four from the start. The first dives have Cadet help (`best depth < 3`). On a phone held upright the hive is off screen: a tap at the right edge sends the fleet at it.

## How it is built (nothing deleted)
A lean run is a normal run (`run.lean = 1`) whose map grows one node per depth; the duel, cards and hangar code are the classic ones. `mods.lean` in the duel turns systems off: the sim ignores formation, stance, autopilot, bounty, field and craft commands and builds the miners (`src/sim/miners.js`). The level has no crystal (no Mk III), no mortars, convoys or wrecks. Cards of cut systems are not offered (`LEAN.cut`). So the classic balance gate and the golden replay stay identical.

## Balance
`playLean(seed, bot, maxDepth, mother)` in `src/sim/leanplay.js` plays a whole dive (bots: `classic` = the normal smartBot, `smart` = a lean-only bot, `tap`). 31 Dec-style sweeps: 16 seeds, `classic` bot, 1 Jan: median depth about 11, sectors 35 to 250 s (bosses longest); the lean `smart` bot median 4 to 5; a first-run player on real touch won depth 1 in 88 s. Sector length past depth 6 is longer than the 60 to 90 s target for a weak bot: a later ticket can tune `LEAN.step` / `coreMul` with real play.
Later, one at a time (Severin's list): daily run, ghost fleets, live 1v1, autopilot.
