# Originality, provenance, and licensing

PhaseOne is an **original QSOL-IMC FPS and a technical demonstration of native-to-browser compilation**. It is not a port or reproduction of any commercial title.

## Technical inspiration versus protected expression

It is acceptable to study public descriptions of compilation pipelines, WebAssembly, browser-host interfaces, streaming, input systems, and rendering architectures. That does **not** grant rights to reuse proprietary game source, levels, character designs, trademarks, names, dialogue, models, music, textures, voice acting, extracted data, or private implementation material.

The first demonstrator will rely on procedural geometry and original ideas, so it needs no existing game assets. Similar genres and broad mechanical patterns are not a licence to copy specific protected expression.

## Asset intake record

Before adding distributable assets, keep a machine-readable or documented record of:

- path, descriptive title, author/creator, creation method and date;
- whether authored for PhaseOne, generated, imported, or adapted;
- original source and licence/permission evidence for imported material;
- required notices/attribution, applicable restrictions, and distribution permission;
- checksum and asset revision, ideally tied to the source commit.

If origin or redistribution rights cannot be established, **do not ship the asset**. Preserve the investigation record and use an original replacement.

## Code and toolchain

Repository source code is currently licensed under **Apache-2.0**. This does not automatically grant rights to third-party materials. Keep required third-party notices and verify compatibility before incorporating outside libraries or assets. Compiler-generated glue or runtime support may carry distinct licence/notice obligations; document those in the distributable bundle.

## Release review

Before publication, check: original narrative/world/names; provenance for every shipped file; third-party notices; trademarks and project branding; secrets and telemetry; and consistency between licence text and claims. Do not imply that being playable in a browser grants the right to redistribute someone else's game.

This is a practical project policy, not a legal opinion.

## PHASEONE-002 intake · 18 December 2026

- **Tide Engine**, revision 1. QSOL-IMC / Codex, originally generated for the PhaseOne Tide Engine study and adapted for The Breakwater. `scripts/art/tide.py` creates geometry and materials in an empty Blender session. The committed `assets/tide.glb` contains 42,936 triangles and no external resources. SHA-256 `e4087ed46c1b18aff3d617cb8e2faf0636506c9e684d50a184ffb947bfc89602`. Original work distributed under the project Apache-2.0 licence.
- QSOL-IMC / Codex generated the deck, structures, induction tool, weather shaders, lights, effects, interface and sound synthesis for this mission. They ship as source under Apache-2.0. No downloaded art, textures, music or voice samples.
- **Three.js r169** by the three.js authors. Copied unchanged from [mrdoob/three.js at r169](https://github.com/mrdoob/three.js/tree/r169) into `src/web/vendor/`. The MIT terms allow use, modification and redistribution with the notice retained in `vendor/LICENSE`. The offline packer rewrites module specifiers and includes the notice inside the HTML. Blender is an authoring tool and is not redistributed.

| Upstream file | Git blob SHA |
| --- | --- |
| build/three.module.min.js | 424ef1c8e5dd8ce1ca89c8004954b17485aef269 |
| examples/jsm/loaders/GLTFLoader.js | e39cbcb9233e3158e3cc44a17b74933f481cbd7e |
| examples/jsm/utils/BufferGeometryUtils.js | cc3e4ef8ea6f15c52e7cf132b7292632f6dcad10 |
| examples/jsm/objects/Reflector.js | a175403048733a85775aee0b385ce0a712ea5219 |
| LICENSE | d33709fbf00f10b928bae20baf72a5c6da92d03a |

## PHASEONE-003 intake · 18 December 2026

- QSOL-IMC / Codex created the induction driver, armoured tender and pouring runner for this mission. The Blender Python source in `scripts/art/foundry.py` builds the meshes from primitives in an empty scene. The Warden reuses the tender with additional armour in the renderer. Original source and generated geometry are distributed under Apache-2.0.
- `assets/foundry.glb` contains 17,088 triangles and no external assets. Two Blender 4.3.2 background exports produced SHA-256 `e13f9a83e4bb02b34674661577fff63c5dae3ef76712c1ecf26c32475c5950f0`. Blender itself is not bundled.
- Original procedural steel panels, industrial structures, type treatments using local system fonts, molten flow, lighting, particles and Web Audio synthesis ship under Apache-2.0. The bundled Three.js r169 sources and MIT notice listed above remain unchanged.
