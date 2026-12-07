# 7 Aralık gecesi: ikinci bakış (Mac maçı hızı, Lichess, yeni veri)

## Mac gece maçı neden "az" oyun?
- Maç 01:48'den 09:38'e kadar (TR saati) ~7 sa 50 dk sürdü, 466 oyun. Önceki notta yazan "06:38" UTC saatiydi; maç erken bitmedi.
- Saatte ~60 oyun, her saat aynı hızda; takılma ya da boşluk yok (en uzun ara 3,4 dk).
- Bir oyun ortalama 4 dk (158 yarım hamle). 1+1'de iki motor saatini tam kullanınca oyun başı en çok ~4,6 dk; 4 paralel oyunla saatte 60 tam beklenen değer. Verimsizlik yok, süre kontrolü uzun.
- 1 oyunda Tofiks 240. hamlede bağlantıyı kopardı (rakip tarafı; Vezir +3,6'daydı ama 100+ hamledir kazanamıyordu).
- Hızlandırmak için:
  1. CONC=6 (M3'te 8 çekirdek): ~%50 daha çok oyun.
  2. Hakem kararı (fastchess `-resign movecount=3 score=600 twosided=true -draw movenumber=40 movecount=8 score=10`): bu 466 oyunda ~%11 süre kazancı, yalnız 1 yanlış sonuç.
  3. Ölçüm gecesinde 10+0.1: aynı sürede ~6 kat oyun (Elo kesinliği çok artar).

## Farklı sürelerde performans (Lichess, 240 oyun)
| Süre | Oyun | Puan | Ort. rakip | Performans |
|---|---|---|---|---|
| 3+2 | 204 | %72 | 2188 | ~2350 |
| 5+x / 4+1 | 14 | %82 | 2316 | ~2580 |
| 3+0 / 3+1 | 10 | %60 | 2293 | ~2365 |
| 3+3 / 3+5 | 7 | %57 | 2501 | ~2550 |
| 1–2 dk + artış | 5 | %60 | 2194 | ~2265 |

3+2 dışındakiler 5–14 oyun, hata payı ±150–250 Elo: sonuç çıkarılamaz. Mac'te 1+1: havuza −75 ± 35.
Gerçek karşılaştırma için Mac'te aynı havuzla 10+0.1 ve 1+1 (ya da 3+2) gecesi yapılmalı.

## Dün geceki Lichess botu (6 Ara 22:23 → 7 Ara 15:35)
- 17 saat kesintisiz çalıştı, yeniden başlatma yok. 53 oyun: 36G 11B 5M, puan 2410 → 2480.
- 07:10'da Lichess tarafında 503 hatası (sunucu sorunu): bir oyun (X1MvwsuX, EloHunter_BOT) yarıda kesildi, kayda geçmedi. Bot kendini toparlayıp devam etti.
- 3 kez "Not your turn" (oyun bitmişken hamle yarışı), zararsız.
- Zamanın yalnız %45'i oyunda geçti. Gece saatte 1–4 oyun. Sebep: ±250 puan aralığında çevrimiçi uygun bot az ("uygun bot yok" 439 kez), 59 davet reddedildi, 20 davet HTTP 400 (o botlar davet kabul etmiyor). Oyundayken gelen 23 daveti "sonra" diye reddettik (aynı anda 1 oyun).
- İyileştirme: geceleri 2 oyun aynı anda (2 × 3 iş parçacığı), aralığı ±350'ye açmak, 2+1 / 5+3 davetlerini de kabul etmek (süre verisi de birikir).

## Yeni veri (veri-202612062223-0..4.bin)
- 56,7 M konum, bozuk 0, %97,8 benzersiz; oyun sonu (≤10 taş) %36.
- 6 Ara 22:23'te başlayan üretim: Windows'ta datagen 6 Ara akşamı Net 3'e geçmişti, yani bu veri Net 3 etiketli = **Net 4 verisi**.
- Eski 31,0 M (net 2 etiketli) ile toplam 87,7 M konum, 85,3 M benzersiz (%97,3), bozuk 0.

## Önemli: Mac maçı Net 2 ile oynandı
- Mac paketi repodaki `cengine/build-uci.sh` ile derleniyor; varsayılan ağ `nets/cv-nnue-2.nnue`. Net 3 yalnız Windows'ta, repoda yok.
- Yani −75 Elo Net 2'nin sonucu. Lichess botu ise 6 Ara akşamından beri Net 3 ile oynuyor (dün gece 2410 → 2480).

## Sonraki adımlar
1. Net 3'ü repoya ekle (Windows'tan, Yağız onayıyla), Mac paketini Net 3 ile yeniden derle, bu gece aynı havuzla maç: Net 3'ün dış rakiplere karşı gerçek farkı.
2. Net 4: yeni 56,7 M (net 3 etiketli) + eski veriyle eğit, SPRT Net 3'e karşı.
3. Mac gece maçı ayarları: CONC=6 + hakem kararı; ölçüm gecelerinde 10+0.1.
4. Arama: tam SEE budaması, futility (derinlik açığı 22 vs 27–30).
5. Bot: gece 2 oyun ve geniş eşleşme aralığı.
