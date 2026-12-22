# Relay Lab · LE-004, LE-016 and LE-017

Relay Lab plays maps authored in [Level-Edit](https://qsolkcb.github.io/Level-Edit/). It is an experimental host with its own level simulation, separate from the three missions. No edits to mission traces or binaries are required.

## Walk a map

Select **PhaseOne** in Level-Edit after validation passes. **Open in PhaseOne** encodes compact UTF-8 JSON as base64 in the URL fragment. The fragment can appear in browser history. To stay offline, download the .phaseone.json file and choose **Open JSON** in build/PhaseOne-Relay-Lab.html. The player accepts local files up to 100,000 bytes. No upload service is involved.

Walk with WASD and drag or use the arrow keys to turn. Touch controls appear on coarse pointers. Step on each lit pad to release the corresponding striped gates and reach E. The map is north up. The dotted line shows the checked route from spawn and stays fixed if you deviate. **Guide** hides it. **Run route** restarts and follows the proof. Escape stops replay, R returns to spawn. **Cinder** reloads the included map.

## LE-017 · The Frontline

Choose **Black Current** in Relay Lab or use [the combat launch](https://qsolkcb.github.io/PhaseOne/relay.html?combat) for a fresh campaign. Use **Resume** or `relay.html?campaign` for the last local run. Export both files before replacing the autosave. The first dock runner starts in front of you. Fire twice, reload, then move toward relay A. Visit both branches to open the Arc vault.

- Walk with WASD. Drag or use the arrows to turn. Face a visible drone until its HP appears. Click or tap the view without dragging, press F or use Fire. The most centred drone within roughly 15 degrees is selected. Walls, gates, range and hits use the shared tile rules.
- Keys 1 and 2 equip Swift S6 and Tern P4. R reloads, X pulses an adjacent target without ammunition, and period waits. The on-screen controls do the same. Each tile crossing, successful shot, pulse, reload or wait advances the encounter one turn. Looking and switching are free. Red optics signal a charged attack. Step back from a runner or move off a heavy's marked tile.
- Reach E alive. The shortest trail ignores enemies. Automatic travel and exit shortcuts are disabled. The first activation of a relay repairs up to 25 HP and adds one magazine to each reserve. Return visits retain the original unlocks and enemy states. Death or the per-visit turn limit ends play. Use Campaign to restart, or import an earlier journey.
- Use **From Level-Edit** on the same Pages origin or open a le-world/2 file and its le-journey/2 save in order. **Campaign** exports both documents. World Builder's **From PhaseOne** copies the last local run back. The apps keep separate slots. Saves restore tile-level progress and replay all actions to reconstruct both magazines, reserves, selected weapon, health and the state of each encounter.

The browser campaign adapter uses Level-Edit's deterministic turn rules on top of the existing 60 Hz C99 player. C resolves physical movement. Every X then Z tile crossing is checked against the action history. An occupied tile cancels the crossing and recentres the player on the last accepted tile. The native/Wasm parity archive covers movement and collision layouts. The headless campaign tests cover combat separately, including the full 131-turn Black Current win. Rebuild the pinned ES module with `python3 tools/relay.py` in Level-Edit and compare its build/level-edit.mjs to src/web/level-edit.mjs here. See [NOTICE.txt](../src/web/NOTICE.txt) for provenance.

## World Builder campaigns

Open [The Tidal Array](https://qsolkcb.github.io/PhaseOne/relay.html?campaign) to resume the local campaign or start the included world. The regular **Relay Lab** entry starts with Cinder and offers **Tidal Array** for a fresh run or **Resume** for the last saved campaign. The standalone `build/PhaseOne-Relay-Lab.html` includes both examples.

- Walk to E to earn the level's pass. **Campaign** shows visits, passes, outgoing connections and missing requirements. Choose any open destination at the exit. Close the panel to look around and reopen it to travel.
- **To exit** runs the rest of the current route immediately. **Auto run** follows the shortest remaining campaign route at four times normal speed. Escape stops it. Starting assistance recentres you on the recorded tile and redraws the trail. Manual detours leave the trail fixed until then.
- In Switchyard, activate A and choose Saltwater pumps or Turbine hall. Each branch brings you back to the hub with A still open. The return route takes 16 steps instead of 20. Coolant and Power together unlock Signal tower. Either order takes 125 steps along the shortest paths.
- **Restart campaign** asks before replacing the local journey. R resets single maps only.

### Moving between the editor and PhaseOne

The [LE-016 contract](https://github.com/QSOLKCB/Level-Edit/blob/a1fea04187f612260651e0f5a19c2c3e3295b6f2/WORLD.md) supports two to eight inline `plan/1` or `le/1` maps. No translation service or server storage is required.

1. In Level-Edit, verify the campaign, then export **World JSON** and optionally **Save journey**. In PhaseOne use **Open JSON** for the world first and the matching journey second. The same files work in reverse via **Campaign → World JSON** and **Save journey**. Use **Import JSON** in World Builder play mode. Files are limited to 100,000 bytes each.
2. On the same GitHub Pages origin and browser profile, **From Level-Edit** reads the editor's local save when present. This takes a copy on demand. PhaseOne never writes the editor's slot. When the browser isolates storage, use the files.
3. PhaseOne keeps one autosave per Relay Lab page path, updated on tile changes, transfers, restarts and imported journeys. Export both files before switching worlds. Browser storage may be unavailable or cleared. The world and journey documents also work individually with the existing `#le=` base64 fragment when the matching world is active for a journey.

Journeys store the canonical world revision and a list of visits with NESW moves. The verifier replays them to recover the tile, activated relays, passes, visits and completion. The last leg resumes in the C simulation at tile precision. Camera angles and sub-tile offsets are outside the format. Movement-only worlds have no combat inventory. Each journey allows 256 visits and 80,000 moves. Invalid transfers, stale saves, illegal walks, trap branches or an unreachable finale are rejected before a candidate becomes active.

### Simulation and evidence

Every departure requires all local relays. On a return visit the player uses the same grid with relay and gate cells projected to floor for C collision. The renderer keeps the original geometry and applies the carried mask. The original source and its survey are checked before deriving either route. The C99 ABI and single-level proof format are unchanged. Manual crossings follow the core's X-then-Z order. Pass and graph checks run in the pinned Level-Edit module.

After building, run `node scripts/relay-test.mjs` and `node --test tests/campaign.test.mjs tests/relay-evidence.test.mjs`. The native and Wasm evidence includes first and cleared layouts for each Tidal Array map. The browser check exercises local handoff, both file types, transfer, reload, completion and offline travel. The example world, journey and adapted ES module are pinned in [NOTICE.txt](../src/web/NOTICE.txt).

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

## LE-018 · Ember Line

Open **Ember Line** in Relay Lab or use `relay.html?ember`. The offline edition includes the same campaign. The campaign board opens with the verified agent recording. Close the board to play from spawn. Press **Campaign** to return.

1. Pick a stage. Drag **Stage turn** to see the agent's tile, health, both ammunition stores and last events. The preview leaves your active position and local save alone.
2. Choose **Take over at this turn** to replace your local journey with a playable prefix. Save your previous journey first. Turn zero is arrival. The exit turn is available for inspection only.
3. In stage two, turn one includes a switch to Swift and a shot. You should see 3 rounds loaded and 24 in reserve at campaign turn 49. Switch back to Tern, play on, then export the world and journey to continue in Level-Edit.
4. **Winning journey** downloads the original proof even after a different playthrough. An ordinary saved world and journey restore the player's progress. Reopen the expedition to access the reference run again.

### Generate a different run

In [Level-Edit](https://github.com/QSOLKCB/Level-Edit/blob/main/DESIGN.md), open **World Builder → Autonomous Architect**. Choose a budget, generate candidates and save an **Expedition JSON** file. In Relay Lab choose **Open JSON**. Use the compact expedition under 100,000 bytes. Keep the full search evidence separately.

An `le-expedition/1` wraps a combat world and a complete revision-bound journey with 2–4 stages in order. The shared Level-Edit verifier checks every action before any checkpoint is offered. The Wasm player checks each stage walk and every takeover against the grid. The existing C99 core still owns physical movement. The JavaScript adapter owns discrete combat, preview and transfers. No inference service is required.

The checked-in example comes from Ember Line seed 42, trial 2. Agent 102 wins in 155 turns with 5 HP, 15 kills and 34 shots. This is one demonstrated clear. The six simulations used for ranking give no guarantee for other tactics.

To compare the fixtures, run `python3 tools/relay.py` in the paired Level-Edit checkout. Compare its build/level-edit.mjs and examples/ember.expedition.json with src/web/ in PhaseOne. After `./scripts/build.sh`, run `node scripts/relay-test.mjs`, `node --test tests/campaign.test.mjs` and `python3 scripts/browser.py`. The parity receipt includes translated Ember Line routes and the expedition SHA-256. Campaign tests exercise every live takeover, stale worlds, incomplete journeys and illegal suffixes.
