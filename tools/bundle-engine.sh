#!/bin/bash
# kullanım: tools/bundle-engine.sh <src-klasörü> <çıktı.mjs>  — motoru tek dosyada paketler (arena 3× hızlanır)
SRC=$(realpath "$1"); OUT=$2
export NODE_PATH=/opt/npm-tools/node_modules
T=$(mktemp -d)
cat > $T/entry.ts <<EOT
export { Position } from '$SRC/chess/position.ts';
export { Searcher } from '$SRC/engine/search.ts';
export { parseUciMove, moveToUci } from '$SRC/chess/notation.ts';
export { START_FEN } from '$SRC/chess/types.ts';
EOT
"${ESBUILD:-/opt/npm-tools/node_modules/.bin/esbuild}" $T/entry.ts --bundle --platform=node --format=esm --outfile=$OUT --log-level=warning
