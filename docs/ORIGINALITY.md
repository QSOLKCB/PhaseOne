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
- The original PHASEONE-003 `assets/foundry.glb` contained 17,088 triangles and no external assets. Two Blender 4.3.2 background exports produced SHA-256 `e13f9a83e4bb02b34674661577fff63c5dae3ef76712c1ecf26c32475c5950f0`. Blender itself is not bundled.
- Original procedural steel panels, industrial structures, type treatments using local system fonts, molten flow, lighting, particles and Web Audio synthesis ship under Apache-2.0. The bundled Three.js r169 sources and MIT notice listed above remain unchanged.

## PHASEONE-003A · The Armoury · 18 December 2026

QSOL-IMC supplied the revised F–03 Driver (concept A7) through an isolated
Antigravity art session based on commit `658228debb04830c5028c0d7473802d77b2e61f5`.
The supplied report declares original geometry derived from the project's
equipment kit, no external assets, and distribution under Apache-2.0.
The reviewed geometry is in `build_driver()` in `scripts/art/foundry.py`.

- Return ZIP SHA-256 `f87b1422e9e0acd92b0ee6cce51ecde3dbfcefa4cafe626cbe93814bea5c859d`
- Supplied Driver fragment SHA-256 `4f7cc5cc17020e43d2e5f6de5fd8359e195979b1ee77bf66f7af67078ff71d80`
- The original 3 mm bevel setting collapsed four triangles at the instrument lip. Integration uses 1.45 mm for the Driver only. Two Blender 4.3.2 exports produced identical GLBs with SHA-256 `f7ccd318122d1e9620313bdc4efc8b56dfca40c10ce56e3ec35571574ec8f10e`.
- Driver 4,968, Tender 5,836, Runner 6,600. The total is 17,404 triangles. The Tender and Runner retained their vertex attributes, indices and materials.

## PHASEONE-003B · The Tender · 18 December 2026

QSOL-IMC supplied the armoured lifting crab through an isolated Antigravity
session using the kit from `68e00d7ce9dd36b4f09eabc8fb83496158bfe959`.
The supplied report declares original geometry, no external assets and
distribution under Apache-2.0. In `scripts/art/foundry.py`, `build_tender()`
shares the Driver's profile, section and shell helpers. The Warden uses the
same mesh with the existing in-game armour and colour changes.

- Return ZIP SHA-256 `99670bacef3ff64e1054bc6d5f1d62c3b24099926e4215dbcbcedac333c897f3`
- Supplied Tender fragment SHA-256 `2cd4c3d215efa84acdb898a7fa35bd57710158eca240c3f18252aa7dc7210dd4`
- Two Blender 4.3.2 exports matched the handoff kit export with SHA-256 `fa1712194d940a8f3c7ebc403c521cc112434afe61f61b4008babc1e905834b0`.
- Tender has 5,964 triangles and zero collapsed faces, down from 16 collapsed faces on the prior mesh. Driver and Runner retain their vertex attributes, indices and materials. Total triangle count is 17,532.

## PHASEONE-003C · The Runner · 18 December 2026

QSOL-IMC supplied the Gantry design in a source-only Antigravity handoff
based on `239d891063db61e7b71f89b9fe0e144a1eebed6b`. The report declares
original geometry for PhaseOne under Apache-2.0 with no third-party assets.
The reviewed fragment is integrated in `build_runner()` in
`scripts/art/foundry.py`. The renderer supplies the cables and molten stream.

- Return ZIP SHA-256 `d5fa5f2e1a5bf4d3dc64054afc827d980095a4fa4951c88043d2095bbe49d127`
- Supplied Runner fragment SHA-256 `817487de30ac9c1530b3370dfd08edbb0dc44110bc3d3a6b87f0593194c261e5`
- Two Blender 4.3.2 exports matched the kit export with SHA-256 `628da8cd791892a36080d37bb3d41c578c7d761b12d370420872f5ac4eb1d429`.
- The Runner uses 6,064 triangles with no collapsed faces. The Driver and Tender retain their vertex attributes, indices and materials. The three meshes total 16,996 triangles.
