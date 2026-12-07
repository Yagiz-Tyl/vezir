# Mac gece maçı, 7 Aralık 2026

Mac M3, fastchess gauntlet, 1+1, her motor 1 iş parçacığı, Hash 256, ponder/kitap/tablo yok, 8moves_v3 açılışları (her açılış iki renkle). 01:48–06:38, **455 oyun** (440'ı sıralamada).

## Sonuç

| Rakip | G | M | B | Puan | Elo (fastchess, rakip lehine) |
|---|---|---|---|---|---|
| Eubos | 49 | 3 | 14 | %85 | −297 ± 116 |
| Tofiks | 43 | 5 | 18 | %79 | −221 ± 74 |
| Radiance | 27 | 13 | 28 | %60 | −72 ± 59 |
| Lynx | 0 | 41 | 25 | %19 | +266 ± 74 |
| Patricia | 2 | 47 | 19 | %17 | +273 ± 85 |
| Pawn | 1 | 55 | 10 | %9 | +388 ± 131 |
| Weiawaga | 0 | 57 | 9 | %7 | +443 ± 115 |

Toplam: Vezir %39,4, havuza göre −75 ± 35 Elo. Denk rakiplere (Eubos, Tofiks, Radiance) 119G 21M 60B; güçlü dörtlüye 3G 200M 63B.

## Kayıplar nasıl geliyor (221 kayıp)

- **Oyun sonu hatası değil.** Kritik an çoğunlukla orta oyunda: orta oyun 83, açılıştan hemen sonra (ilk 20 hamle) 59, geç orta oyun 6, tek bir an olmadan yavaş kayma 73.
- **Geç fark etme:** 148 kayıpta Vezir'in "dengede" (≥ −0,5) dediği bir hamleden hemen sonra rakip −1,5'in altını görüyor. Yani rakip tehlikeyi bizden önce görüyor (arama derinliği + değerlendirme).
- **Arama derinliği:** ortalama derinlik Vezir 22,0; Patricia 30,0, Radiance 27,6, Pawn 26,5, Weiawaga 22,8, Lynx 21,2 (Tofiks 16,2, Eubos 18,3). Derinlik farkı budama eksiklerimize işaret ediyor (futility, tam SEE vb.).
- **Radiance kayıplarının 12/13'ü ilk 20 hamlede** kararlaşıyor; siyahla 8G 8M, beyazla 19G 5M. Açılış/erken orta oyun anlayışı zayıf.
- Kazanılmış oyun kaçırma nadir: yalnız 6 oyunda +2 görüp kazanamadık.
- Süre kullanımı rakiplerle eşit (1+1'de ~1,7 sn/hamle). Süreden kayıp ve çökme yok.

## Dosyalar

- `oyunlar.pgn`: 455 oyunun tamamı (değerlendirme/derinlik/süre yorumlarıyla).
- `kritik-konumlar.epd`: 148 kritik konum (Vezir'in oynadığı hamle, bizim ve rakibin değerlendirmesi). Bulmaca testi gibi "aynı hatayı tekrar yapıyor mu" testi ve Net 3/4 verisi için kullanılabilir.

## Çıkarım

1. Net 3 (daha çok veri) orta oyun değerlendirmesine doğrudan dokunuyor; ilk iş Net 3'ü bu havuza karşı da ölçmek.
2. Derinlik açığı için sıradaki arama işleri (tam SEE budaması, futility) doğru hedef.
3. Bu havuz, motor değişikliklerini dış rakiplere karşı ölçmek için iyi bir ikinci test: denk üçlü + Lynx.
