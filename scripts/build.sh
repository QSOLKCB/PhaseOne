#!/bin/sh
# Copyright 2026 QSOL-IMC. Apache-2.0.
set -eu
cd "$(dirname "$0")/.."
CC=${CC:-cc}
WASM_CC=${WASM_CC:-clang-18}
WASM_LD=${WASM_LD:-wasm-ld-18}
mkdir -p build dist
# Never allow a previous success to masquerade as the result of a failed build.
rm -f dist/relay.wasm build/relay build/relay.json build/relay-*.bin build/relay-*.stderr build/relay-*.states build/PhaseOne-Relay-Lab.html build/PhaseOne-The-Foundry.html dist/foundry.bin build/fd-*.states build/foundry build/PhaseOne-The-Breakwater.html build/breakwater dist/breakwater.bin build/bw-*.states build/evidence.json build/native.states build/wasm.states build/phaseone-native dist/phaseone.wasm
rm -f dist/rainline.wasm dist/Rainline-Godot.zip build/PhaseOne-Rainline.html dist/rainline.json build/rainline
python3 scripts/check_toolchain.py build
WASM_LD_PATH=$(command -v "$WASM_LD")
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -o build/bw-histories src/core/breakwater.c tests/bw-histories.c
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -o build/phaseone-native src/core/phaseone.c src/native/replay.c
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -o build/breakwater src/core/breakwater.c src/native/breakwater.c
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -DFOUNDRY -o build/foundry src/core/foundry.c src/native/breakwater.c
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -o build/fd-histories src/core/foundry.c tests/fd-histories.c
"$WASM_CC" --target=wasm32 -fuse-ld="$WASM_LD_PATH" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -ffreestanding -fno-builtin -nostdlib \
  -Wl,--no-entry -Wl,--export-memory -Wl,--initial-memory=131072 -Wl,--max-memory=131072 \
  -Wl,-z,stack-size=16384 -Wl,--export=phaseone_abi_version -Wl,--export=phaseone_require_abi \
  -Wl,--export=phaseone_reset -Wl,--export=phaseone_step -Wl,--export=phaseone_state_size \
  -Wl,--export=phaseone_serialize_state -Wl,--export=phaseone_input_ptr -Wl,--export=phaseone_state_ptr \
  -Wl,--export=bw_abi,--export=bw_input,--export=bw_output,--export=bw_layout \
  -Wl,--export=bw_reset,--export=bw_step,--export=bw_write \
  -Wl,--export=fd_abi,--export=fd_input,--export=fd_output,--export=fd_layout \
  -Wl,--export=fd_reset,--export=fd_step,--export=fd_write \
  -o dist/phaseone.wasm src/core/phaseone.c src/core/breakwater.c src/core/foundry.c
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -o build/relay src/core/relay.c src/native/relay.c
"$WASM_CC" --target=wasm32 -fuse-ld="$WASM_LD_PATH" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -ffreestanding -fno-builtin -nostdlib \
  -Wl,--no-entry,--export-memory,--initial-memory=131072,--max-memory=131072,-z,stack-size=16384 \
  -Wl,--export=rl_layout,--export=rl_input,--export=rl_output,--export=rl_load \
  -Wl,--export=rl_reset,--export=rl_step,--export=rl_clear -o dist/relay.wasm src/core/relay.c
python3 scripts/rainline.py --header
"$CC" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -Ibuild src/core/rainline.c src/native/rainline.c -o build/rainline
"$WASM_CC" --target=wasm32 -fuse-ld="$WASM_LD_PATH" -std=c99 -O2 -Wall -Wextra -Werror -pedantic -ffreestanding -fno-builtin -nostdlib \
  -Wl,--no-entry,--export-memory,--initial-memory=262144,--max-memory=262144,-z,stack-size=16384 \
  -Wl,--export=rn_init,--export=rn_step,--export=rn_road,--export=rn_height,--export=rn_map,--export=rn_state,--export=rn_load,--export=rn_tile,--export=rn_legacy \
  -Ibuild -o dist/rainline.wasm src/core/rainline.c
python3 scripts/rainline.py
cp -R src/web/. dist/
cp assets/tide.glb assets/foundry.glb dist/
python3 scripts/trace_encode.py tests/traces/foundry.json dist/foundry.bin
python3 scripts/trace_encode.py tests/traces/breakwater.json dist/breakwater.bin
if [ -f LICENSE ]; then cp LICENSE dist/LICENSE; fi
python3 scripts/trace_encode.py tests/traces/phaseone-001.json dist/phaseone-001.bin
python3 scripts/offline.py
printf '%s\n' 'Built build/phaseone-native and dist/ (phaseone.wasm + static web host)'
