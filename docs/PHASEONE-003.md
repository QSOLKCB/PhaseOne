# PHASEONE-003 — The Foundry

## Play

Open `build/PhaseOne-The-Foundry.html` directly or serve `dist/` and visit `/foundry.html`. Chrome with WebGL 2 is the automated browser target. The two previous missions remain available from the static station page. Both standalone editions embed the common WASM, the required ES modules, one GLB, one trace and licence notices.

Move with WASD and look with the mouse or arrow keys. Fire with left mouse or Space, focus with right mouse or left Shift, and use a console with E. Press Escape to pause and R to restart. Standard controllers use the sticks, right and left triggers, A, Start and Y. Touch and pointer-lock fallback use a movement pad, drag look, Fire, Use and pause. Sensitivity, inverted pitch, sound, combat flashes and resolution are available in Options.

The north-up map marks machines in red, channels in orange and consoles in amber or cyan. The hub connects the two pump rooms and the gated casting room. Walk to within 2.2 m of a console to operate it. The first use of each pump repairs the hull and cools the driver. The blast door opens over 60 simulation ticks. The Warden can reach the doorway, so use the full width of the passage to dodge. The Warden's shield and weapon interlock depend on the smaller unit. Destroy both and operate the casting console at the far north wall.

## Combat contract

- The native runner and browser share `src/core/foundry.c`. Movement, collision, ray tests, attack timing, heat and progression use integer calculations at 60 Hz. No simulation random source is required.
- The 18 m driver fires at most once per ten ticks. Each shot adds 210 heat. Cooling removes nine per tick. Reaching 1,000 locks fire until heat falls to 200 or below.
- Machines travel on rails. A shot locks a ground position for 60 ticks, or 48 for the Warden. Step out of the marked radius (1.17 m or 1.65 m) or break line of sight. An impact costs 16 or 26 hull. Molten metal costs 12. Damage grants a 27-tick grace interval. Death and completion freeze the simulation until reset.
- The C layout supplies blocking rectangles, molten pools, stations and rails to the adapter. Aiming checks lateral and vertical tolerance at the core and line of sight to its centre. The decorative mesh and individual limbs have no collision. Interactions are proximity based.

## Rendering and equipment

The Three.js renderer batches structural parts, generates plate textures locally, shades flowing slag and animates sparks. A travelling spot casts a 1024-square filtered shadow map. A separate pass reconstructs the visible ray from scene depth and integrates light in the dusty air in 18 samples. Scattering approximates the light cone and a hot region near a pour. It terminates at scene depth and does not compute multiple scattering. The driver renders after this pass. Lower resolution reduces the scene and post-processing pixel count.

Rebuild the optional equipment with Blender 4.3.2 from the repository root.

```sh
blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/art/foundry.py
sha256sum assets/foundry.glb
```

See [provenance](ORIGINALITY.md). The normal build uses the checked-in GLB.

## Replay and evidence

Follow the [build commands](../README.md#run-locally). The FDT1 trace starts with the four-byte magic and little-endian u32 record count. Each eight-byte record contains a flags byte (forward, back, left, right, fire, use, focus from bit zero), signed little-endian 16-bit yaw and pitch deltas in tenths of a degree and three zero bytes. Bit seven is reserved. Angle deltas are limited to ±300.

FDS1 snapshots contain the four-byte magic, followed by 21 little-endian 32-bit words in the order below. Positions are signed millimetres, angles are signed tenths of a degree, and the remaining fields are unsigned.

```
tick x z yaw pitch hp pumps heat jammed shots fired result event_tick
hurt finished gate damage hit_id station aim molten
```

Five records of six words each follow at byte 88. Each holds x, z, hull, charge ticks remaining, locked x and locked z. The order is hall, west, east, escort and Warden. A snapshot is 208 bytes. The reference trace includes the initial state.

| Tick | Expected event |
| ---: | --- |
| 21 | Hall sentry down |
| 368 | West pump online |
| 943 | Both pumps online |
| 1,003 | North door clear |
| 1,338 | Shield tender down |
| 1,413 | Sidestep avoids the Warden’s first shot |
| 1,523 | Warden down |
| 1,695 | Pour started after 28 shots |

`tests/test_foundry.py` also clears east first and checks denial, collision, damage, dodge, shield, heat, malformed records and terminal states. `tests/fd-histories.c` repeats 1,000 seeded input streams of 300 ticks each. The stress generator uses the unsigned 32-bit recurrence `seed = 1664525 * seed + 1013904223`.

`scripts/verify.py` records native and WASM hashes in `build/evidence.json`. `scripts/browser.py` compares browser replay hashes over HTTP and file URLs, samples rendered frames, exercises live input and writes `build/foundry-browser.json` with captures. The complete scripted route is a simulation playback, separate from the short interactive test. Browser automation does not certify hardware frame rates, physical controllers, touchscreen comfort or audio quality. Record the reviewed commit and HTML SHA-256 alongside any owner playthrough.
