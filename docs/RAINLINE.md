# PHASEONE-004 · Rainline

The flood is advancing downstream. Rebuild a radio chain across the Southern Range to warn the coast. Four upland sites feed Storm Crown. The last heavy guards the broadcast link.

## Play

Open [Rainline](https://qsolkcb.github.io/PhaseOne/rainline.html) after publication, or extract the **rainline** Actions artifact. Open `PhaseOne-Rainline.html` directly in a WebGL 2 browser with DecompressionStream support. The standalone HTML contains the game, shaders, models, scripts, WebAssembly and licences. No asset server is required.

For Godot on Linux with a C99 compiler (cc) on PATH, extract all of `Rainline-Godot.zip`, import `project.godot` in Godot 4.5 or newer and press F5. Click once to capture the mouse. The Pages menu links to this project as well.

Follow the road north. Power three cyan relays and clear the nine station guards on each map. Gold cases restore 25 health and one magazine per weapon. Break contact with runners, take cover from sentries and step out of heavy locks. At the lime arch, choose your next crossing.

1. Signal Inlet opens two routes.
2. Clear Copper Fen and White Ridge in either order. You need both passes to reach the Long Array.
3. Restore the Long Array, defeat the armoured heavy at Storm Crown and use the last arch to broadcast.

| Control | Action |
| --- | --- |
| WASD, Shift | Move, sprint |
| Mouse, left, right | Look, shoot, focus |
| 1–9, wheel | Equip with separate ammunition for each weapon |
| Tab, C | Field armoury, cycle paint |
| R, X | Reload, short pulse without ammunition |
| E | Use relay, collect supplies or open route selection |
| P, Esc | Toggle rain, pause |
| K, L | Save, restore |

The web version also accepts Space to fire, drag to look without pointer lock, touch controls and basic standard gamepad input during combat. Use the menu for sensitivity, invert Y, low resolution and sound. The browser automatically checkpoints at landings, supplies and relays. Continue uses local storage when available. A private or file URL can have restricted storage. Starting a new campaign replaces the checkpoint. Godot saves manually under user data and restores the exact player and drone state. Press N to restart there. The two editions keep separate saves.

## Outdoor generation

Enter a 32-bit unsigned terrain seed before starting a web campaign. [Seed 42](https://qsolkcb.github.io/PhaseOne/rainline.html?seed=42) and 21021 are examples. Each of the five sectors is **4,096 × 4,096 m** between storm edges. The mission is still on the central road. Head east from the Signal Inlet landing to find the first ford. Blue bands mark the two streams. Wading reduces movement speed by about a third. Climb past the spruce line for a view back to the valley. Use the edge arrow on the minimap to get home.

Orange dots are six optional squads of three per sector. Four defend riverbanks and two hold high passes. These 18 enemies fight and save like the nine red station guards. Only the red guards and the three relays lock the exit. Crossing a tile boundary never resets an encounter. Beyond the outposts the ranges are quiet.

The C99 generator mixes the seed with the site index. An integer noise field bends the channels. Warped ridges rise above their floodplains and blend into the reserved station corridor. A jittered 8 m lattice distributes groves and rock according to altitude and cover. The simulation queries nearby lattice cells directly even when no renderer is attached. Water is a shallow surface at −6 m with animated ripples. There is no fluid solver or swimming.

Both renderers refill the distant edge one tile at a time during movement. They keep a 7 × 7 window of 128 m tiles centred on the player. Each tile has 32 × 32 quads at 4 m spacing, split along u + v = 1 for both movement and rendering. One extra ring of heights on each side keeps the gradients continuous. The 2,572-word little-endian packet contains 35 × 35 heights in cm, 33 pairs of stream centres, a prop count, then 256 padded records of kind, x, z, y and scale percent. Requesting a tile leaves the gameplay snapshot untouched. Mist hides the outer edge of the window. The central 512 m bake remains the station and road reference.

## Build and verify

From the repository root with the existing toolchain pins and a C99 compiler, run

```sh
./scripts/build.sh
node scripts/rainline-test.mjs
python3 scripts/browser.py
```

To bake a separate Godot project with a different seed, run the following in a fresh working directory rooted at a checkout. This does not require a Wasm compiler.

```sh
python3 scripts/rainline.py --header
cc -std=c99 -O2 -Ibuild src/core/rainline.c src/native/rainline.c -o build/rainline
python3 scripts/rainline.py --seed 42
```

The baker writes the Godot project and browser data in dist. Rerun the full build for the reference distribution. The browser core is C99 compiled to Wasm. Each launch of the Godot desktop project compiles the bundled C99 source with cc in the Godot user directory and starts it as a local process. This requires permission to execute there. The GDScript adapter exchanges fixed input packets and canonical state snapshots over standard I/O. The same core owns collision, combat, enemy decisions and progression in both editions. Cameras, input, audio, save containers and rendering differ. The Godot host currently targets extracted Linux projects. The Godot seed is fixed when baking.

To exercise the reference Godot project, extract the ZIP, copy `tests/rainline-tour.gd` into its root and run `godot --headless --fixed-fps 60 --script rainline-tour.gd` there. Append `-- reverse` for White Ridge first. The tour moves, aims, fires, recovers supplies and activates the network using player inputs. It saves and reloads at each landing. A successful run prints RAINLINE CLEAR.

### C99 replay contract v2

The host selects an unsigned 32-bit seed at reset. Each 60 Hz tick accepts eight little-endian signed 16-bit integers. The first two are horizontal movement X/Z, then aim X/Y/Z, scaled by 10,000. Then come flags (1 fire, 2 reload, 4 pulse, 8 use, 16 sprint), weapon and exit. Weapon and exit are one-based with zero for no change. Hash mixing wraps unsigned 32-bit values. Positions use integer centimetres, and division truncates toward zero.

Each 888-byte snapshot holds 222 signed little-endian 32-bit words, serialised explicitly. See `src/core/rainline.h` for field order. The first 15 words cover clock, player, progression and feedback. Nine magazines and nine reserves precede 27 records of seven words for drones. Both hosts accept legacy 384-byte saves and populate the new squads on load. The terrain surrounding old saves will change. Site maps are derived from seed and site. Camera direction, cosmetics, audio and the DOM are outside the simulation. Save validation is for local data integrity.

The replay check samples 1,000 layouts, compares native and Wasm site bytes on five seeds, checks streamed tiles, legacy saves, wading and high-pass combat, then compares every recorded tick for four campaigns across both branches. Inputs, state streams, diagnostics and SHA-256 receipts go to build. The Chrome check exercises the Pages path and standalone file, loadout selection, fire and checkpoint restore. Automated completion is distinct from owner playtesting and difficulty review.

## Sources and licence

- Original PhaseOne campaign, story, terrain generator, procedural spruce mesh, browser presentation, audio synthesis and simulation © QSOL-IMC, Apache-2.0.
- [Level-Edit LE-022](https://github.com/QSOLKCB/Level-Edit/tree/846be8f420d2a3b78f202224595b42fc796b49ee), Apache-2.0. The original Level-Edit field art, including the Antigravity handoff, is baked in `rainline/landscape.bin`. The Godot edition adapts its range and armoury. The authored World Builder document is `rainline/rainline.world.json`. Re-export it with that checkout's CLI using `world rainline/rainline.world.json --format rainline --seed 21021 --asset`. The decoded packet in main.tscn is `rainline/campaign.json`. The baker checks the document revision, links and roster.
- [Weapon Model Foundry](https://github.com/QSOLKCB/WEAPON-MODEL-FOUNDRY/tree/4b53549ec576ed1c095efe66a33c7982f807aa0e), Apache-2.0. LE-022's compact Foundry payload contains nine original Blender weapon families, 40 assemblies, five classic finishes per family and ten indexed WMF-003A designs. These are static exterior game models. The hosts supply the camera, recoil and gameplay.
- [VANILLAJS](https://github.com/QSOLKCB/VANILLAJS/tree/b0aac97725e16e6797a2ff85a87ab716f3684cbd), Apache-2.0. The local math and terrain modules include the original Ski-Shooter adaptation credit.
- Three.js r169, MIT, bundled with the repository. See src/web/vendor/LICENSE and src/web/NOTICE.txt.

## PHASEONE-004A · Range patrol

An orange crossbar means the gate is locked. Approach it to see the missing objectives. An edge marker on the minimap points towards the next objective when you travel off the road. At Signal Inlet, for example, taking out all nine guards still leaves the gate locked until all three cyan transmitters are online. Walk through the green opening or press E nearby. Storm Crown broadcasts immediately when the open gate activates.

A generated image of three original mountain patrol robots provided the design reference. The new models are built by hand in Python from joint-local polygon rings in millimetres. The build packs the geometry, pivots and parent links into the field data for Three.js and Godot. The Runner has hooked arms and a running gait, the Sentry carries a radio aerial and the Heavy raises twin cannons to fire. The head and leg animations are cosmetic. C99 uses a single foot-to-helmet hit volume per unit and keeps existing checkpoints readable.

To export all three meshes as editable glTF files and inspect the lineup, use Blender 4.3.2 from the repository root.

```sh
blender -b --factory-startup --python-exit-code 1 --python scripts/rainline_blender.py
```

The exporter checks triangle counts after reimport and writes the GLBs and Blender scene to build/units. Each robot has twelve rigid parts with joint origins. The game animates the joints at runtime. Blender is optional for regular game builds.

Four original Sound-generated gun reports are mapped across the nine weapon slots at individual playback rates. Empty magazines use a shared mechanical click once per fresh trigger press. The browser's Sound option mutes these with the existing rain and feedback. The game embeds trimmed mono signed 16-bit little-endian PCM at 24 kHz from rainline/sfx. No runtime generator or network request is required. The source concept and audio were generated for QSOL-IMC with OpenAI image generation and Sound. The original geometry, adaptations and included effects are supplied under Apache-2.0.
