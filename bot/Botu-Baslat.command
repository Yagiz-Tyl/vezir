#!/bin/bash
# Chess Vision Lichess botu — Mac'te çift tıkla. İlk seferde Lichess'e bağlanır ve hesabı BOT yapmak için onay ister.
cd "$(dirname "$0")" || exit 1
NODE=""
if command -v node >/dev/null 2>&1; then NODE="node"; fi
if [ -z "$NODE" ] && [ -x ".node/bin/node" ]; then NODE="$PWD/.node/bin/node"; fi
if [ -z "$NODE" ]; then
  # Sistem kurulumu ve şifre gerektirmeden, resmî taşınabilir Node.js'i bu klasöre indir (SHA-256 doğrulamalı).
  ARCH="$(uname -m)"; [ "$ARCH" = "x86_64" ] && ARCH="x64"
  BASE="https://nodejs.org/dist/latest-v22.x"
  echo "Node.js bulunamadı; resmî taşınabilir sürüm bu klasöre indiriliyor (yaklaşık 50 MB)…"
  SUMS="$(curl -fsSL "$BASE/SHASUMS256.txt")" || { echo "nodejs.org'a ulaşılamadı."; read -r -p "Enter'a bas."; exit 1; }
  FILE="$(printf '%s\n' "$SUMS" | awk '{print $2}' | grep -E "^node-v[0-9.]+-darwin-${ARCH}\.tar\.gz$" | head -1)"
  SUM="$(printf '%s\n' "$SUMS" | awk -v f="$FILE" '$2==f{print $1}')"
  [ -n "$FILE" ] && [ -n "$SUM" ] || { echo "Uygun Node.js dosyası bulunamadı."; read -r -p "Enter'a bas."; exit 1; }
  curl -fL --progress-bar -o ".node.tar.gz" "$BASE/$FILE" || { echo "İndirme başarısız."; read -r -p "Enter'a bas."; exit 1; }
  GOT="$(shasum -a 256 .node.tar.gz | awk '{print $1}')"
  if [ "$GOT" != "$SUM" ]; then echo "Doğrulama başarısız (SHA-256 uyuşmuyor); dosya kullanılmadı."; rm -f .node.tar.gz; read -r -p "Enter'a bas."; exit 1; fi
  echo "✔ SHA-256 doğrulandı: $FILE"
  mkdir -p .node && tar -xzf .node.tar.gz -C .node --strip-components 1 && rm -f .node.tar.gz
  NODE="$PWD/.node/bin/node"
fi
# caffeinate: bu pencere açıkken Mac uyumasın (prize takılıyken; kapak kapanırsa yine uyur)
if command -v caffeinate >/dev/null 2>&1; then caffeinate -is "$NODE" lichess-bot.mjs --setup --auto "$@"
else "$NODE" lichess-bot.mjs --setup --auto "$@"; fi
echo
read -r -p "Bot durdu. Pencereyi kapatmak için Enter'a bas."
