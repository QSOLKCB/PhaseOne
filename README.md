# PhaseOne

**An original first-person browser game experiment: game logic first, native and web targets second.**

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Native and WebAssembly proof](https://github.com/QSOLKCB/PhaseOne/actions/workflows/ci.yml/badge.svg)](https://github.com/QSOLKCB/PhaseOne/actions/workflows/ci.yml)
![Milestone: PHASEONE-003](https://img.shields.io/badge/milestone-PHASEONE--003-orange)

### Play in your browser

[**The Breakwater**](https://qsolkcb.github.io/PhaseOne/) · [**The Foundry**](https://qsolkcb.github.io/PhaseOne/foundry.html) · [**Training Chamber**](https://qsolkcb.github.io/PhaseOne/chamber.html)

[**Black Current · LE-017**](https://qsolkcb.github.io/PhaseOne/relay.html?combat) · Fight through four connected maps. Health, both weapons, ammunition and defeated drones persist. Face the runner and fire twice, reload and follow the mint trail. Select **Resume** in Relay Lab to continue a saved run.

[**The Tidal Array · LE-016**](https://qsolkcb.github.io/PhaseOne/relay.html?campaign) · Play a connected World Builder campaign in first person. Take either branch, return through the unlocked Switchyard and bring the Signal tower online. **Open JSON** also accepts your own worlds and journeys.

[**Relay Lab**](https://qsolkcb.github.io/PhaseOne/relay.html) · Walk [Level-Edit](https://qsolkcb.github.io/Level-Edit/) maps and verify the checked route in the C99 simulation. [Controls and offline handoff](docs/RELAY-LAB.md)

Open any mission in a WebGL 2 browser. The menu links let you switch missions. GitHub Actions publishes the tested `dist/` folder after a successful push to `main`. Pull requests run the same browser checks under `/PhaseOne/` without publishing.

> **Write the C99 simulation once. Run it natively. Compile to WebAssembly. Render using WebGL 2.**

PhaseOne is a QSOL-IMC experiment in compiling an original first-person game-oriented **C99 simulation** to both a native Linux headless runner and a browser WASM runtime. Browser presentation uses a thin, static JavaScript host and original procedural WebGL 2 graphics. It is **not** a port or reproduction of an existing proprietary game.

## PHASEONE-003 — The Foundry

Descend into the casting works with a rivet driver. Five machines stand between you and the final pour.

**Play offline.** Extract the **phaseone-foundry-offline** artifact from a successful Actions run and open **PhaseOne-The-Foundry.html** in a WebGL 2 browser. No server, compiler or Blender installation is required. For the multi-mission build, follow the Foundry link on the station menu or open [foundry.html](http://127.0.0.1:8000/foundry.html) on the local server.

1. Hold fire on the first sentry. Move sideways when it locks a shot. The ring marks where the shot will land.
2. Take either passage from the centre. Clear the wing, avoid the glowing channels and use the console at the far wall. Each pump restores your hull and cools the driver.
3. Return through the hall and clear the opposite wing. Both pumps open the north blast door.
4. Shoot the smaller shield tender first. Bring down the Warden in short bursts and use the north console to start the pour.

Use the controls below. Hold left mouse, Space, Fire or the right trigger to sustain fire. The orange bar shows heat. At full heat the driver locks until cooled. Press **R** or **Y** on a standard controller to restart the run. Touch players can tap the result panel to retry. Combat flashes and render resolution are adjustable. See the [Foundry field notes](docs/PHASEONE-003.md) for the simulation, lighting, Blender models and verification procedure.

## PHASEONE-002 — The Breakwater

A storm has knocked out the light at Station 09. Take the pulse inductor onto the Southern Ocean platform and restart the beacon.

1. **Wake the engine.** Aim at the amber centre of the turbine and fire.
2. **Charge west and east in either order.** Get within five metres, clear the condenser housings and fire while the selected shutter is open. Amber means available, red means closed, cyan means connected.
3. **Return power to the iris.** Look north and hit the exposed centre during its open phase.
4. **Light the beacon.** Go to the green square at the south rail and use the console. The mission records time and shots. Stay to watch the storm clear or reset for another run.

The C99 mission controls movement, collisions, line of sight, timed apertures and completion at 60 ticks per second. The presentation combines a Blender Python turbine with a locally bundled Three.js r169 renderer, moving water, procedural deck markings, rain, lightning and synthesised sound. No remote game service or package installation is needed to play.

### Controls

| Action | Mouse and keyboard | Standard controller |
| --- | --- | --- |
| Enter or pause | Enter Station button / Escape | Start |
| Move and aim | WASD and mouse or arrow keys | Left and right sticks |
| Pulse | Left click or Space | Right trigger |
| Focus and slow down | Hold right click or left Shift | Left trigger |
| Use console | E | A |
| Replay | R or pause and Restart | Pause and select Restart on screen |

Touch uses the left pad to move, a drag on the view to look, and the Fire, Use and pause buttons. The same controls appear if pointer lock is unavailable. Options include sensitivity, invert Y, sound, lightning and lower resolution. Disable lightning before entering if flashes are uncomfortable.

### Run locally

Download the **phaseone-offline** artifact from a successful build, extract it and open **PhaseOne-The-Breakwater.html** in a WebGL 2 browser. The **phaseone-breakwater** artifact contains the static site including the original chamber. Serve the extracted site with `python3 -m http.server 8000 --bind 127.0.0.1` and visit [localhost](http://127.0.0.1:8000/).

To compile from source use a C99 compiler, Python 3 and Clang/LLD 18.1.3 (see `.llvm-version`). Ubuntu 24.04 supplies `clang-18 lld-18`. Node 22.23.4 is pinned for the existing replay verifier only. There is no npm build. Blender is optional with the committed GLBs.

```sh
./scripts/build.sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
python3 scripts/verify.py
node --test tests/input-reset.test.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

The build produces the static site in `dist/`, both standalone HTML games in `build/` and three headless native runners. Run `python3 scripts/browser.py` with a matching Chrome and ChromeDriver to check the served and standalone editions of both missions. See [mission notes](docs/PHASEONE-002.md) for the recorded route, limitations and evidence format.

### PHASEONE-001 — Training chamber

The original native and WASM proof remains available at [chamber.html](http://127.0.0.1:8000/chamber.html). Its reference run has 311 ticks and 312 snapshots. The original [self-test](http://127.0.0.1:8000/?selftest=1) and the new [station diagnostic](http://127.0.0.1:8000/?station&selftest=1) write JSON to `#test-report`. Each checks its own replay contract.

## Documentation

| Document | Purpose |
| --- | --- |
| [PHASEONE-003](docs/PHASEONE-003.md) | Foundry combat, equipment, routes and replay |
| [PHASEONE-002](docs/PHASEONE-002.md) | Station design, checks, ABI and controls |
| [PHASEONE-001](docs/PHASEONE-001.md) | Acceptance gates and minimal vertical slice |
| [Implementation notes](docs/IMPLEMENTATION-001.md) | Current code, local commands, ABI, reproducibility and limitations |
| [Architecture](docs/ARCHITECTURE.md) | Simulation/host split, replay contract and portability |
| [ADR-0001](docs/ADR-0001.md) | Why C99 + WASM + WebGL 2 |
| [Evidence protocol](docs/EVIDENCE.md) | Source-pinned evidence, divergence and failure handling |
| [Originality](docs/ORIGINALITY.md) | Original code/art/IP boundary and third-party provenance |
| [Roadmap](docs/ROADMAP.md) | Deliberate expansion after technical gates pass |
| [Contributor instructions](AGENTS.md) | Scope and review rules |

## Principles

**Correctness before performance. Offline-first. No heavyweight browser runtime. Original game IP. No hidden cloud services.**

Original PhaseOne code and art use Apache-2.0. Three.js and its addons retain their [MIT licence](src/web/vendor/LICENSE). See the [provenance record](docs/ORIGINALITY.md).

**Maintained by QSOL-IMC.**
