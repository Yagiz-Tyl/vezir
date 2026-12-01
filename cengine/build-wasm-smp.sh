#!/bin/bash
# Çok iş parçacıklı (Lazy SMP) WebAssembly derlemesi: paylaşımlı bellek (içe aktarılan), atomikler, TLS.
# Bellek sabit 160 MB (motor bellek ayırmaz); JS aynı belleği yardımcı Worker'lara verir.
set -e
cd "$(dirname "$0")"
OUT=${1:-cvengine-smp.wasm}
MEM=$((160 * 1024 * 1024))
clang --target=wasm32 -O3 -flto -msimd128 -mbulk-memory -matomics -mnontrapping-fptoint -ffreestanding -nostdlib -fno-builtin \
  -DSMP=1 -DTT_BITS=${TT_BITS:-21} $EXTRA \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--allow-undefined -Wl,-z,stack-size=2097152 \
  -Wl,--shared-memory -Wl,--import-memory -Wl,--initial-memory=$MEM -Wl,--max-memory=$MEM -Wl,--export=__stack_pointer \
  -o "$OUT" engine.c
ls -la "$OUT"
