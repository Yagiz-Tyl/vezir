#!/bin/bash
# Mac'te Vezir UCI motorunu derler (çift tıkla çalışır). Sonuç: Masaüstü/Vezir-UCI/vezir-uci
cd "$(dirname "$0")/.." || exit 1
# Mac'te /usr/bin/clang araçlar kurulu olmasa da vardır; gerçek kontrol xcode-select -p
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Derleyici yok. Açılan pencerede 'Yükle'ye bas, kurulum bitince bu dosyayı tekrar çalıştır."
  xcode-select --install
  read -r -p "Kapatmak için Enter'a bas" _; exit 1
fi
bash cengine/build-uci.sh || { read -r -p "Derleme başarısız. Enter'a bas" _; exit 1; }
mkdir -p "$HOME/Desktop/Vezir-UCI" && cp cengine/dist/vezir-uci "$HOME/Desktop/Vezir-UCI/"
printf 'uci\nisready\nquit\n' | "$HOME/Desktop/Vezir-UCI/vezir-uci" | grep -E "id name|readyok"
echo ""
echo "Hazır: Masaüstü > Vezir-UCI > vezir-uci  (Cute Chess / Banksia'ya bu dosyayı motor olarak ekle)"
read -r -p "Kapatmak için Enter'a bas" _
