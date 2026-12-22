# Relay Lab · LE-004

Relay Lab plays maps authored in [Level-Edit](https://qsolkcb.github.io/Level-Edit/). It is an experimental host with its own level simulation, separate from the three missions. No edits to mission traces or binaries are required.

## Walk a map

Select **PhaseOne** in Level-Edit after validation passes. **Open in PhaseOne** encodes compact UTF-8 JSON as base64 in the URL fragment. The fragment can appear in browser history. To stay offline, download the .phaseone.json file and choose **Open level** in build/PhaseOne-Relay-Lab.html. The player accepts local files up to 100,000 bytes. No upload service is involved.

Walk with WASD and drag or use the arrow keys to turn. Touch controls appear on coarse pointers. Step on each lit pad to release the corresponding striped gates and reach E. The map is north up. The dotted line shows the checked route from spawn and stays fixed if you deviate. **Guide** hides it. **Run route** restarts and follows the proof. Escape stops replay, R returns to spawn. **Cinder** reloads the included map.

## Contract and checks

The example [Cinder Exchange](../src/web/cinder.phaseone.json) shows all phaseone/1 fields. The map contains 5–48 columns and 3–32 rows with a solid # perimeter. Columns increase east (+X), rows south (+Z). Tile centres are 2,000 mm apart, offset 1,000 mm from the grid origin. Spawn contains X, Z in mm and first compass direction. Room rectangles use grid coordinates and optional labels. Survey rules and plan operations stay in the editor.

- # and ~ block travel. Entering a or b sets a permanent bit and opens all matching uppercase gates. E blocks entry until all relays are lit. Winning freezes the simulation on entering E.
- The browser checks each departure in NESW order using the C collision query at 750 mm, 751 mm and the adjacent centre. The edges hex digit encodes open directions as bits 1, 2, 4 and 8. The simulation uses PhaseOne's 250 mm half-width and slides X then Z.
- Each route letter drives 40 ticks of 50 mm at 60 Hz or stops on reaching E. Events record the first activation a/b, every gate crossing A/B and final E, with dots otherwise. The host compares positions, events and exit timing before accepting a map. Invalid input leaves the previous level available.
- This verifies one supplied route. It does not prove shortest distance, all alternative paths, designer constraints, movement speed equivalence to the tile editor or visual parity across GPUs.

## Reproduce

Use the pinned tools described in the README. From the repository root run `./scripts/build.sh`, `node scripts/relay-test.mjs` and `python3 scripts/browser.py` (after the standard mission verification). CI retains the regular toolchain receipt and build log alongside relay.json, per-map input streams and both state streams. The trace prefix holds one byte each for width, height and heading (NESW indexed from zero), then row-major ASCII tiles. Each input is three little-endian signed 16-bit values for forward, strafe right and yaw change in tenths of a degree. Each snapshot including tick zero stores six unsigned LE32 values for tick, X, Z, yaw, relay mask and win flag. Map bytes are immutable during replay. No PRNG is used.

When replay fails, inspect `build/relay.json` for `ok: false`, the failure message and the runs attempted. Each native attempt records its exit code or signal and SHA-256 hashes for the trace, Wasm states, native states and stderr. The archive retains partial output in `build/relay-*-native.states` and raw diagnostics in `build/relay-*-native.stderr`. A launch failure can leave both files empty.

Cinder Exchange and The Switchback are original QSOL-IMC Level-Edit examples under Apache-2.0. Regenerate from Level-Edit revision ae0451e481b26d2487083fa48de3b2eed4b77fa5 with `bun tools/check.cjs --phaseone examples/cinder.plan.json` and `bun tools/check.cjs --phaseone examples/lock.plan.json`. Runtime geometry is generated here from the grids. The renderer reuses the vendored MIT Three.js r169.
