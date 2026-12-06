#!/bin/bash
# macOS (Apple Silicon) üzerinde çalışır (GitHub Actions macos runner'ı):
# Vezir + Lichess'te karşılaştığımız açık kaynak rakip motorlar + fastchess derlenir,
# Gece-Maci/ klasörüne konur. Bir motor derlenemezse diğerleri etkilenmez; ayrıntı derleme-gunlugu.txt'de.
set -u
ROOT=$(pwd)
OUT=$ROOT/Gece-Maci
W=$ROOT/_work
mkdir -p "$OUT/motorlar" "$OUT/oyunlar" "$W"
LOG=$OUT/derleme-gunlugu.txt
: > "$LOG"
: > "$OUT/motorlar.txt"
export ROOT OUT W LOG
CPU=-mcpu=apple-m1
export CPU

# Yeni oluşan ilk çalıştırılabilir dosyayı bul (işaret dosyasından yeni)
newest_exe() { find "$1" -maxdepth "${2:-2}" -type f -perm -111 -newer "$W/.isaret" ! -name '*.sh' ! -name '*.py' ! -name '*.o' ! -name '*.dylib' | head -1; }
export -f newest_exe

# motor kaydı: ad <TAB> göreli komut
kaydet() { printf '%s\t%s\n' "$1" "$2" >> "$OUT/motorlar.txt"; }
export -f kaydet

b_fastchess() {
  cd "$W" && git clone -q --depth 1 https://github.com/Disservin/fastchess && cd fastchess
  make -j4 >/dev/null
  cp fastchess "$OUT/fastchess"
  "$OUT/fastchess" --version || true
}
b_vezir() {
  cd "$ROOT" && MAC_CPU=$CPU bash cengine/build-uci.sh
  cp cengine/dist/vezir-uci "$OUT/motorlar/vezir"
  kaydet Vezir motorlar/vezir
}
b_patricia() {
  cd "$W" && git clone -q --depth 1 https://github.com/Adam-Kulju/Patricia && cd Patricia/engine
  ls; sed -n 1,40p makefile 2>/dev/null || sed -n 1,40p Makefile
  touch "$W/.isaret"; sleep 1
  make -j4 EXE=patricia || make -j4 EXE=patricia ARCH=$CPU || make -j4
  f=$(newest_exe . 1); echo "çıktı: $f"; [ -n "$f" ]
  cp "$f" "$OUT/motorlar/patricia"
  kaydet Patricia motorlar/patricia
}
b_radiance() {
  cd "$W/radiance" || return 1
  zig version
  touch "$W/.isaret"; sleep 1
  zig build -Doptimize=ReleaseFast || zig build --release=fast
  ls -la zig-out/bin
  f=$(newest_exe zig-out/bin 1); echo "çıktı: $f"; [ -n "$f" ]
  cp "$f" "$OUT/motorlar/radiance"
  kaydet Radiance motorlar/radiance
}
b_tofiks() {
  cd "$W" && git clone -q --depth 1 https://github.com/likeawizard/tofiks && cd tofiks
  go version
  go build -gcflags=-B -o tofiks cmd/tofiks/main.go
  cp tofiks "$OUT/motorlar/tofiks"
  kaydet Tofiks motorlar/tofiks
}
b_lynx() {
  mkdir -p "$W/lynx" && cd "$W/lynx"
  gh release list -R lynx-chess/Lynx -L 3 || true
  gh release download -R lynx-chess/Lynx -p '*osx*arm64*' --clobber
  ls -la
  for z in *.zip; do if [ -f "$z" ]; then unzip -o -q "$z"; fi; done
  for t in *.tar.gz; do if [ -f "$t" ]; then tar xzf "$t"; fi; done
  f=$(find . -type f \( -iname 'Lynx' -o -iname 'Lynx.Cli' -o -iname 'lynx*' \) ! -name '*.zip' ! -name '*.tar.gz' ! -name '*.json' ! -name '*.pdb' ! -name '*.dll' | head -1)
  echo "çıktı: $f"; [ -n "$f" ]
  mkdir -p "$OUT/motorlar/lynx" && cp -R "$(dirname "$f")"/. "$OUT/motorlar/lynx/"
  chmod +x "$OUT/motorlar/lynx/$(basename "$f")"
  kaydet Lynx "motorlar/lynx/$(basename "$f")"
}
b_eubos() {
  mkdir -p "$W/eubos" && cd "$W/eubos"
  gh release list -R cjbolt/EubosChess -L 3 || true
  gh release download -R cjbolt/EubosChess -p '*.jar' --clobber
  ls -la
  j=$(ls -S *.jar | head -1); [ -n "$j" ]
  mods=$(jdeps --multi-release 21 --ignore-missing-deps --print-module-deps "$j" 2>/dev/null || true)
  echo "modüller: $mods"
  [ -n "$mods" ] || mods=java.se
  jlink --add-modules "$mods,jdk.unsupported" --strip-debug --no-header-files --no-man-pages --output "$OUT/motorlar/eubos/jre"
  cp "$j" "$OUT/motorlar/eubos/eubos.jar"
  printf '%s\n' '#!/bin/bash' 'D="$(cd "$(dirname "$0")" && pwd)"' 'exec "$D/jre/bin/java" -Xss16m -Xmx1g -jar "$D/eubos.jar" "$@"' > "$OUT/motorlar/eubos/eubos.sh"
  chmod +x "$OUT/motorlar/eubos/eubos.sh"
  kaydet Eubos motorlar/eubos/eubos.sh
}
b_weiawaga() {
  cd "$W" && git clone -q --depth 1 --recurse-submodules https://github.com/Heiaha/Weiawaga && cd Weiawaga
  ls; cargo --version
  RUSTFLAGS="-C target-cpu=apple-m1" cargo build --release
  f=$(find target/release -maxdepth 1 -type f -perm -111 | head -1); echo "çıktı: $f"; [ -n "$f" ]
  cp "$f" "$OUT/motorlar/weiawaga"
  kaydet Weiawaga motorlar/weiawaga
}
b_pawn() {
  cd "$W" && git clone -q --depth 1 --recurse-submodules https://github.com/ruicoelhopedro/pawn && cd pawn
  ls; sed -n 1,40p Makefile 2>/dev/null || sed -n 1,40p makefile
  touch "$W/.isaret"; sleep 1
  make -j4 || make -j4 ARCH=native
  f=$(newest_exe . 2); echo "çıktı: $f"; [ -n "$f" ]
  cp "$f" "$OUT/motorlar/pawn"
  kaydet Pawn motorlar/pawn
}
b_kitap() {
  cd "$W" && curl -fsSL -o 8moves.zip https://github.com/official-stockfish/books/raw/master/8moves_v3.pgn.zip
  unzip -o -q 8moves.zip && cp 8moves_v3.pgn "$OUT/acilislar.pgn"
  grep -c '^\[Event' "$OUT/acilislar.pgn"
}
export -f b_fastchess b_vezir b_patricia b_radiance b_tofiks b_lynx b_eubos b_weiawaga b_pawn b_kitap

for b in fastchess kitap vezir patricia radiance tofiks lynx eubos weiawaga pawn; do
  echo "== $b başlıyor" | tee -a "$LOG"
  if bash -ec "b_$b" >> "$LOG" 2>&1; then echo "== $b TAMAM" | tee -a "$LOG"; else echo "== $b BAŞARISIZ" | tee -a "$LOG"; fi
done

# Tüm ikili dosyaları yerel imzayla yeniden imzala (Apple Silicon imzasız ikili çalıştırmaz)
find "$OUT" -type f -perm -111 ! -name '*.sh' ! -name '*.command' -exec codesign -s - -f {} \; 2>>"$LOG" || true
cp "$ROOT/tools/gece-maci/baslat.sh" "$ROOT/tools/gece-maci/Gece-Maci.command" "$ROOT/tools/gece-maci/OKU.txt" "$OUT/"
chmod +x "$OUT/baslat.sh" "$OUT/Gece-Maci.command"
echo "--- motorlar.txt"; cat "$OUT/motorlar.txt"
grep '^== ' "$LOG"
