#!/bin/bash
# C motorunu WebAssembly'ye derler (libc yok; zaman ve bilgi JS'den içe aktarılır).
set -e
cd "$(dirname "$0")"
OUT=${1:-cvengine.wasm}
clang --target=wasm32 -O3 -flto -msimd128 -mbulk-memory -mnontrapping-fptoint -ffreestanding -nostdlib -fno-builtin \
  -DTT_BITS=${TT_BITS:-21} $EXTRA \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--allow-undefined -Wl,-z,stack-size=2097152 \
  -o "$OUT" engine.c
ls -la "$OUT"
