# Deepline art rules

- **World:** 640x360 pixels, drawn into a buffer and scaled up by whole numbers (2x at 1280x720, 3x at 1920x1080). Smaller windows scale down smoothly. Never draw at fractional positions: round x and y.
- **One palette:** every colour is named in `src/render/palette.js` (`K.fire3`, `K.hive7` ...); no hex colours anywhere else. **One sprite sheet:** `src/render/sheet.js` packs every sprite (ships, drones, rocks, hive, light dots, animation frames) into one atlas; draw only with `blit`. `uv run --with playwright python tools/dl.py sheet out.png` writes the sheet. Animations (`anim.js`): thruster (4 frames, 4 sizes, fire/cyan/hive), explosion (8 frames, 3 sizes), merge flash (6 frames), mining beam (scrolling strip + spark), repair drone.
- **Palette (old note):** `PAL` in `src/render/sprites.js` (ship steel ramp 1-6, cyan c C W, engine o y Y, gold e E, hive a b r R p P, acid g) plus the ramps in `background.js` (sky, nebula, planet) and `sprites.js` (rock, ore, hive). Add a colour only to a ramp; no one-off colours.
- **Ships are text maps:** write the top half and the centre row, facing right. The bottom half is mirrored and one step darker; a dark outline (`k`) is added. Glow characters (o y Y C W g E) also feed the light layer.
- **Sizes:** fighter 8 wide, heavy 12, elite 14, miner 9, drone 7, harvester 9, mothership 60, core 53, spine 13 (with outline).
- **Light:** additive soft dots (`glowDot`) for engines, shots, beams, crystal, the core. Keep alpha about 0.55; light is a hint, not a fog.
- **Dithering:** 4x4 Bayer for every gradient (`bayer(x, y)`), so ramps stay pixel-crisp.
- **Juice:** hit sparks, explosions with flash, smoke and a ring, screen shake by size, merge streaks and ring, floating +ore numbers, order reticle. Effects only read sim events; they never change the game.
- **No emoji** anywhere in the UI (Severin dislikes them). Use drawn icons (the HUD buttons show the ship sprites).
- **HUD:** DOM panels over the canvas, monospace, small caps labels, cyan for the player, pink for the hive, orange for ore, gold for crystal.
