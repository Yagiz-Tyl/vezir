#!/bin/bash
# Windows paketi: bot + gece testi + motor adayları → /tmp/out/vezir-windows.zip
#   tools/make-windows-package.sh <ağ.nnue> <aday-dizini>
set -e
cd "$(dirname "$0")/.."
NET=$1; CAND=$2
OUT=/tmp/out/windows; rm -rf "$OUT"; mkdir -p "$OUT/motorlar"
export NODE_PATH=/opt/npm-tools/node_modules
cengine/build.sh "$NET" >/dev/null
/opt/npm-tools/node_modules/.bin/esbuild bot/lichess-bot.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/lichess-bot.mjs --log-level=warning
/opt/npm-tools/node_modules/.bin/esbuild tools/gece-test.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/windows/gece-test.mjs --log-level=warning
# Veri üretici her zaman el yapımı değerlendirmeyle (ağsız modül) ya da VERI_NET ile verilen ağla
cengine/build.sh $VERI_NET >/dev/null
/opt/npm-tools/node_modules/.bin/esbuild tools/veri-uret.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/windows/veri-uret.mjs --log-level=warning
cengine/build.sh "$NET" >/dev/null
/opt/npm-tools/node_modules/.bin/esbuild tools/kayip-analiz.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/windows/kayip-analiz.mjs --log-level=warning
/opt/npm-tools/node_modules/.bin/esbuild tools/bulmaca-test.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/windows/bulmaca-test.mjs --log-level=warning
/opt/npm-tools/node_modules/.bin/esbuild tools/analiz-topla.ts --bundle --platform=node --format=esm --target=node18 --outfile=bot/windows/analiz-topla.mjs --log-level=warning
cp bot/lichess-bot.mjs bot/windows/gece-test.mjs bot/windows/veri-uret.mjs bot/windows/kayip-analiz.mjs bot/windows/bulmaca-test.mjs bot/windows/analiz-topla.mjs bot/windows/baslat.ps1 bot/windows/*.bat bot/windows/kuyruk.json "$OUT/"
cp bot/windows/BENIOKU.txt "$OUT/" 2>/dev/null || true
[ -n "$CAND" ] && cp "$CAND"/*.mjs "$OUT/motorlar/"
# Kaynak kod (GPL): bir sonraki oturum motoru buradan derleyip ağ eğitebilsin
python3 - "$OUT/kaynak-kod.zip" <<'PY2'
import zipfile, os, sys
root = '.'
z = zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED)
for top in ['src', 'cengine', 'bot', 'tools', 'tests', 'scripts', 'public', 'package.json', 'README.md', 'tsconfig.json', 'LICENSE']:
    if os.path.isfile(top): z.write(top, os.path.join('vezir', top)); continue
    for r, d, fs in os.walk(top):
        d[:] = [x for x in d if x not in ('node_modules', 'windows')]
        for f in fs:
            if f.endswith(('.bin', '.wasm', '.exe')) or f.startswith(('.test', '.lichess-token')) or f in ('uci-net.h', 'vezir-uci'): continue
            p = os.path.join(r, f); z.write(p, os.path.join('vezir', p))
z.close()
PY2
cd "$OUT" && rm -f ../vezir-windows.zip && python3 - <<'PY'
import zipfile, os
z = zipfile.ZipFile('../vezir-windows.zip', 'w', zipfile.ZIP_DEFLATED)
for root, dirs, files in os.walk('.'):
    for f in files:
        p = os.path.join(root, f); z.write(p, os.path.join('Chess Bot', os.path.relpath(p, '.')))
z.close()
PY
ls -la /tmp/out/vezir-windows.zip
