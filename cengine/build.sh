#!/bin/bash
# C motorunu derler ve tek dosyalık JS modülü üretir: cengine/dist/cv-engine.mjs (varsa NNUE ağıyla birlikte).
#   cengine/build.sh [ag.nnue]
set -e
NETARG=${1:+$(realpath "$1")}
cd "$(dirname "$0")"
./build-wasm.sh dist/cvengine.wasm >/dev/null
if [ -n "$NETARG" ]; then node make-module.mjs dist/cvengine.wasm "$NETARG" dist/cv-engine.mjs; else node make-module.mjs dist/cvengine.wasm dist/cv-engine.mjs; fi
