#!/bin/bash
# kullanım: tools/match.sh <A-src> <B-src> <etiket> <arena-argümanları...>
A=$1; B=$2; TAG=$3; shift 3
export NODE_PATH=/opt/npm-tools/node_modules
mkdir -p /tmp/arena
for k in 0 1; do
  /opt/npm-tools/node_modules/.bin/tsx tools/arena.ts --a "$A" --b "$B" --shard $k/2 --out /tmp/arena/${TAG}_$k.json "$@" > /tmp/arena/${TAG}_$k.log 2>/dev/null &
done
wait
python3 - "$TAG" <<'PY'
import json,sys,math
tag=sys.argv[1]
a=b=d=0
for k in (0,1):
    j=json.load(open(f'/tmp/arena/{tag}_{k}.json')); a+=j['a']; b+=j['b']; d+=j['draw']
n=a+b+d; s=(b+d/2)/n if n else 0.5
elo=-400*math.log10(1/s-1) if 0<s<1 else float('inf')
err=400/math.log(10)*math.sqrt(max(s*(1-s),1e-9)/n)*1/(s*(1-s)) if 0<s<1 else 0
print(f"{tag}: B(yeni) {b}  A(eski) {a}  beraberlik {d}  | n={n}  B skoru {s:.3f}  Elo(B-A) ≈ {elo:+.0f} ± {err*1.96:.0f}")
PY
