#!/bin/bash
# Vezir gece maçı (gauntlet): Vezir, motorlar.txt'deki her rakiple sırayla, renk değiştirerek oynar.
# Oyunlar: oyunlar/gece-<tarih>.pgn   Ekran özeti: oyunlar/gece-<tarih>.txt
# Ayarlar (isteğe bağlı, ortam değişkeni):  TC=60+1  CONC=4  SAAT=9  ROUNDS=1000
#   örnek: TC=180+2 SAAT=6 ./baslat.sh
#   TEST=1 ./baslat.sh  -> motorları dener, her rakiple 2 kısa oyun oynar ve çıkar
cd "$(dirname "$0")" || exit 1
xattr -dr com.apple.quarantine . 2>/dev/null

TC=${TC:-60+1}
CONC=${CONC:-4}
SAAT=${SAAT:-9}
ROUNDS=${ROUNDS:-1000}
HASH=${HASH:-256}
if [ -n "${TEST:-}" ]; then TC=2+0.05; ROUNDS=1; SAAT=1; fi

mkdir -p oyunlar
AN=$(date +%Y%m%d-%H%M)
PGN=oyunlar/gece-$AN.pgn
OZET=oyunlar/gece-$AN.txt

# motor UCI'ye cevap veriyor mu? (macOS'ta timeout komutu yok)
uci_ok() {
  out=$( { printf 'uci\n'; sleep 4; printf 'quit\n'; } | "$1" 2>/dev/null )
  case "$out" in *uciok*) return 0;; *) return 1;; esac
}

ARGS=""
n=0
echo "Motorlar deneniyor..."
while IFS="$(printf '\t')" read -r ad komut; do
  [ -z "$ad" ] && continue
  if [ -x "$komut" ] && uci_ok "./$komut"; then
    echo "  $ad: hazır"
    ARGS="$ARGS -engine cmd=./$komut name=$ad"
    n=$((n+1))
  else
    echo "  $ad: ÇALIŞMADI, maçta yok"
  fi
done < motorlar.txt

if [ $n -lt 2 ] || ! echo "$ARGS" | grep -q "name=Vezir"; then
  echo "Yeterli motor yok (Vezir + en az 1 rakip gerekli). Durdu."; exit 1
fi

echo
echo "Gece maçı: $((n-1)) rakip, süre $TC, aynı anda $CONC oyun, en çok $SAAT saat."
echo "Oyunlar: $PGN"
echo "Durdurmak için bu pencerede Ctrl+C (oynanan oyunlar kayıtlı kalır)."
echo "Mac uyumasın: kapak açık ve şarjda kalsın."
echo

caffeinate -dimsu -w $$ &
( sleep $((SAAT*3600)); pkill -INT -x fastchess ) >/dev/null 2>&1 &
ZAMAN=$!
# shellcheck disable=SC2086
./fastchess $ARGS \
  -tournament gauntlet -seeds 1 \
  -each proto=uci tc=$TC option.Hash=$HASH option.Threads=1 timemargin=200 \
  -openings file=acilislar.pgn format=pgn order=random \
  -rounds $ROUNDS -games 2 -repeat -concurrency $CONC -recover \
  -ratinginterval 20 -scoreinterval 20 \
  -pgnout file=$PGN \
  -log file=oyunlar/fastchess-$AN.log level=warn 2>&1 | grep --line-buffered -vE '^(Info|Position|Moves|Warning);' | tee $OZET
kill $ZAMAN 2>/dev/null
echo
echo "Bitti. Oyunlar: $(pwd)/$PGN"
