# PhaseOne

**An original first-person browser game experiment: game logic first, native and web targets second.**

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Native and WebAssembly proof](https://github.com/QSOLKCB/PhaseOne/actions/workflows/ci.yml/badge.svg)](https://github.com/QSOLKCB/PhaseOne/actions/workflows/ci.yml)
![Milestone: PHASEONE-002](https://img.shields.io/badge/milestone-PHASEONE--002-orange)

> **Write the C99 simulation once. Run it natively. Compile to WebAssembly. Render using WebGL 2.**

PhaseOne is a QSOL-IMC experiment in compiling an original first-person game-oriented **C99 simulation** to both a native Linux headless runner and a browser WASM runtime. Browser presentation uses a thin, static JavaScript host and original procedural WebGL 2 graphics. It is **not** a port or reproduction of an existing proprietary game.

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

To compile from source use a C99 compiler, Python 3 and Clang/LLD 18.1.3 (see `.llvm-version`). Ubuntu 24.04 supplies `clang-18 lld-18`. Node 22.23.4 is pinned for the existing replay verifier only. There is no npm build. Blender is optional when using the committed turbine.

```sh
./scripts/build.sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
python3 scripts/verify.py
node --test tests/input-reset.test.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

The build produces the static site in `dist/`, the standalone game in `build/` and two headless native runners. Run `python3 scripts/browser.py` with a matching Chrome and ChromeDriver to check the served and standalone station. See [mission notes](docs/PHASEONE-002.md) for the recorded route, limitations and evidence format.

### PHASEONE-001 — Training chamber

The original native and WASM proof remains available at [chamber.html](http://127.0.0.1:8000/chamber.html). Its reference run has 311 ticks and 312 snapshots. The original [self-test](http://127.0.0.1:8000/?selftest=1) and the new [station diagnostic](http://127.0.0.1:8000/?station&selftest=1) write JSON to `#test-report`. Each checks its own replay contract.

## Documentation

| Document | Purpose |
| --- | --- |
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
