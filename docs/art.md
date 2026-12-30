# Deepline art rules

- **World:** 640x360 pixels, drawn into a buffer and scaled up by whole numbers (2x at 1280x720, 3x at 1920x1080). Smaller windows scale down smoothly. Never draw at fractional positions: round x and y.
- **One palette:** every colour is named in `src/render/palette.js` (`K.fire3`, `K.hive7` ...); no hex colours anywhere else. **One sprite sheet:** `src/render/sheet.js` packs every sprite (ships, drones, rocks, hive, light dots, animation frames) into one atlas; draw only with `blit`. `uv run --with playwright python tools/dl.py sheet out.png` writes the sheet. Animations (`anim.js`): thruster (4 frames, 4 sizes, fire/cyan/hive), explosion (8 frames, 3 sizes), merge flash (6 frames), mining beam (scrolling strip + spark), repair drone.
- **Palette (old note):** `PAL` in `src/render/sprites.js` (ship steel ramp 1-6, cyan c C W, engine o y Y, gold e E, hive a b r R p P, acid g) plus the ramps in `background.js` (sky, nebula, planet) and `sprites.js` (rock, ore, hive). Add a colour only to a ramp; no one-off colours.
- **Ships are text maps:** write the top half and the centre row, facing right. The bottom half is mirrored and one step darker; a dark outline (`k`) is added. Glow characters (o y Y C W g E) also feed the light layer.
- **Sizes (PER-315):** Mk I 17 wide, Mk II 21, Mk III 28, miner 15, drone 15, brute 22, harvester 9, mothership 60, core 67 (with tendrils), Brood Heart 83 (act boss, drawn bigger, hit size unchanged), spine 14. One shape per level: Mk I a dart, Mk II twin engines, Mk III swept gold wings; miner squat with an ore pod and two claws.
- **Colour roles (PER-315):** cyan = the player (engines, trails, hull stripe, outline on the shadow side); Overdrive turns engines and trails white-gold; orange only for ore (rocks, the miner's pod, counters); hive = pink with acid-green eyes. Rocks and the nebula stay calm (soft clouds, few ore specks) so the fleet is seen first.
- **Tools:** `uv run --with playwright python tools/sprite_zoom.py out.png 8` draws every ship and hive sprite big for a look.
- **Light:** additive soft dots (`glowDot`) for engines, shots, beams, crystal, the core. Keep alpha about 0.55; light is a hint, not a fog.
- **Dithering:** 4x4 Bayer for every gradient (`bayer(x, y)`), so ramps stay pixel-crisp.
- **Juice:** hit sparks, explosions with flash, smoke and a ring, screen shake by size, merge streaks and ring, floating +ore numbers, order reticle. Effects only read sim events; they never change the game.
- **No emoji** anywhere in the UI (Severin dislikes them). Use drawn icons (the HUD buttons show the ship sprites).
- **HUD:** DOM panels over the canvas, monospace, small caps labels, cyan for the player, pink for the hive, orange for ore, gold for crystal.

## UI look (PER-331, 30 Dec 2026)

The screens around the pixel world follow one art bible (full text on ticket PER-331, `deepline-art-bible-2026-12-30.md`).
Later UI tickets (PER-315, PER-317) build on it.

- **Pixel art only for the world** (ships, rocks, planets, card art). Type and panels are smooth.
- **Fonts:** Chakra Petch SemiBold for headings and numbers, Barlow Medium/SemiBold for text (OFL, in `assets/fonts/`,
  inlined by `tools/bundle.py`). No upper-case letter spacing.
- **Palette:** ink #0b0a14, plum #1b1530, plum edge #3a2a52, dust #8a74a0, parchment #d9c8a0, cream #fff3d0, steel #8d9bb4,
  ore #ffb347. Accents: gold #ffd84a (best action, chosen) and hive pink #ff5a8a (hive, danger). Cyan #5ef0f0 means your ships.
- **Plate:** one panel shape everywhere: 2 px edge, 45 degree cuts top-left and bottom-right, flat 6 px drop shadow.
- **Buttons:** one gold filled primary button per screen. Other actions are dark chips with the words written out
  ("Build 25 ore"); the key sits in its own small box at the right and never covers words.
- **Duel HUD:** mission plate top-left (sector, objective, mothership hull), hive bar top centre, ore/crystal/time top right;
  bottom bar of five groups: Fighters, Miners, Overdrive, Formation (shape previews), Autopilot. The phone shows the same
  groups in the same order, without key letters.
- **Map:** a star chart: planets per sector kind (rich gold ring, quiet teal, nest pink spikes, boss), dashed routes, gold
  routes from your fleet to the sectors you can pick, details on hover.
- **Never:** emoji, glow on text, upper-case spaced labels, more than one gold button, key letters on top of a label,
  colours outside the palette.

## Key hints (PER-345, 31 Dec 2026)
- One list of keys: `src/ui/keys.js`. The key handler in `main.js`, the key caps on buttons (`<kbd data-kbd="id">`, filled by `fillCaps()`) and the help overlay (`H` or `?`, built by `helpHtml()`) all read it. Never write a key letter by hand in HTML or a text.
- A new key: add a line to `KEYS`, use `is(id, k)` in the handler and `data-kbd="id"` (or `cap(id)`) in the button. `tests/test_keys.py` fails when a cap and its binding differ or two keys clash.
- Caps are one style: a small plate (`kbd`, Chakra Petch 12 px, plum 2 on the button) at the right of the label, never on top of words.
- Touch devices (`pointer: coarse`, until a real key is pressed) get `body.touch`, which hides all caps and the Keys buttons.
- Rebinding: `__dl.rebind(id, key)` stores `deepline.keys`; caps and help follow. There is no rebind screen yet.
