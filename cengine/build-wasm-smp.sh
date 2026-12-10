#!/bin/bash
# Çok iş parçacıklı (Lazy SMP) WebAssembly derlemesi: paylaşımlı bellek (içe aktarılan), atomikler, TLS.
# Bellek sabit (motor bellek ayırmaz); JS aynı belleği yardımcı Worker'lara verir.
# Varsayılan TT 2^25 giriş × 16 bayt = 512 MB (tek iş parçacıklı sürümde 32 MB); bellek TT + 128 MB.
set -e
cd "$(dirname "$0")"
OUT=${1:-cvengine-smp.wasm}
TT_BITS=${TT_BITS:-25}
MEM=$(( (16 << TT_BITS) + 128 * 1024 * 1024 ))
clang --target=wasm32 -O3 -flto -msimd128 -mbulk-memory -matomics -mnontrapping-fptoint -ffreestanding -nostdlib -fno-builtin \
  -DSMP=1 -DSMP_TD_MAX=${SMP_TD_MAX:-12} -DTT_BITS=$TT_BITS $EXTRA \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--allow-undefined -Wl,-z,stack-size=2097152 \
  -Wl,--shared-memory -Wl,--import-memory -Wl,--initial-memory=$MEM -Wl,--max-memory=$MEM -Wl,--export=__stack_pointer \
  -o "$OUT" engine.c
ls -la "$OUT"
