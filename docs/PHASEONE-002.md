# PHASEONE-002 — The Breakwater

Review candidate. Owner playthrough, merge and publication are separate decisions.

## The station

Cross a 13 m platform to re-energise the lighthouse. The centre line north of the two condenser housings gives a clear route to both relays. Keep the reticle level and watch the north-up map. Approach within 5 m for a side link. An amber receiver is open. The console responds within 1.8 m, regardless of facing. A successful run keeps the deck open for exploration, with the finish tick and pulse count fixed. Four effective pulses are enough for a clean run.

The station and legacy chamber share the fixed-point math in `src/core/fixed.h` and have separate state and host buffers inside one WASM module. `bw_layout` supplies receiver and console positions, two solid footprints, deck limit and relay range in millimetres. The sightline check treats tangencies as blocked. Aim tests use the centre line to an eye-height target with a 670 mm main or 440 mm side tolerance in each direction. Deck rails and machinery outside the play boundary are scenery. The beam and weather are visual effects.

## Replay contract

- `bw_abi()` returns 1. Call `bw_reset()` before starting. No external state or random seed enters the fixed 60 Hz simulation.
- `BWT1` followed by a little-endian unsigned 32-bit count and eight bytes per tick. The first byte has forward 1, back 2, left 4, right 8, pulse 16, use 32 and focus 64. Next come signed little-endian 16-bit yaw and pitch deltas in tenths of a degree, each limited to ±300. The final three bytes must be zero. Tick overflow and invalid input return an error before mutation. The old P1T1 flag set remains separate.
- `bw_step` increments time, applies the turn and X then Z movement, checks use and then evaluates a pulse. Firing has a 15-tick cooldown. Focus reduces straight-line speed from 80 to 40 mm per tick. Movement includes 250 mm of clearance around solid equipment.
- `bw_write` emits 64 bytes. After `BWS1`, 15 little-endian 32-bit words hold tick, X, Z, yaw, pitch, progress bits, aperture bits, aimed receiver bit, current aim reason, shots, last pulse tick, last pulse result, console proximity, finish tick and cycle tick. X, Z, yaw and pitch are signed. Remaining words are unsigned. Reasons 0–5 mean miss, too far, blocked, closed, ready/success and inactive. A successful pulse may make the same receiver inactive in the resulting snapshot.
- Progress bits are wake 1, west 2, east 4, surge 8 and beacon 16. Either side may go first. For cycle tick `t = tick % 300`, west opens when `(t+60)%300 < 180`, east when `(t+210)%300 < 180`. The main iris opens for the initial shot and for the first 150 ticks of each surge cycle.

## Reference run

[Input trace](../tests/traces/breakwater.json) · [Native tests](../tests/test_breakwater.py) · [Browser checks](../scripts/browser.py)

| Tick | Expected event | Progress |
| ---: | --- | ---: |
| 1 | Wake main turbine | 1 |
| 120 | West rejects a pulse at shutter closure | 1 |
| 240 | West reopens and accepts a pulse | 3 |
| 390 | East synchronises | 7 |
| 434 | Main iris accepts surge | 15 |
| 520 | South console lights beacon | 31 |

The reference run uses five shots. The trace hash is `f0ddd2b407e089e00fe910718ef5b46007c2fda18cbe8197b4608886593f03af`. The expected 521-snapshot SHA-256 is `32371dad7ae0e3ddf70b0a31f92ca4bd0cd23ecd911a8c4a21e6b9d2adb2f872`.

The native stress runner executes 1,000 seeded 300-tick histories twice, checking bounds, condenser exclusion, pitch, monotonic progress and every snapshot byte on replay. These histories test native reproducibility. The cross-target comparison uses the separate reference trace.

## Build and inspect

Follow the [README](../README.md) to build, verify and play. `scripts/verify.py` records parity evidence, including the first differing tick and field on mismatch. `scripts/browser.py` checks lit centre pixels on four replay frames, hashes the browser snapshots, records pointer lock or fallback on a WebDriver click, exercises pulse, movement, reset and pause on the fallback input path and checks the file-opened edition. CI stores the source-pinned simulation receipt, logs, both streams, browser results and screenshots in the evidence artifact. These checks do not measure sustained frame rate, establish cross-GPU pixel equality or substitute for physical controls and audio review.

To regenerate the turbine with Blender 4.3.2 from the repository root, use a fresh background process. The script clears its scene and writes the GLB. Standard game builds copy the checked-in GLB without invoking Blender. No Blender add-on or MCP server is required.

```sh
blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/art/tide.py
sha256sum assets/tide.glb
python3 -m unittest discover -s tests -p 'test_breakwater.py'
```

## Owner playthrough

Check entry without an accidental pulse, mouse look, focus sensitivity, movement into both housings, blocked and closed shots, east-first completion, pause while moving, reset while aiming and beacon activation. Watch the dawn transition and look northwest at the rotating lighthouse. Try sound off, lightning off, lower resolution, touch and a standard controller. Record browser, GPU, exact source SHA, package SHA-256 and any missed or stuck input. The station has no save files or persistent progression.
