# Koç Prompt'u (Faz 5) — v2

Orijinal prompt'un amacı ve kuralları korunmuştur (2–3 cümle, satranç prensipleri, sade fikir, rakip hatası, düz metin). Değişen: prompt'a **doğrulanmış veri** veriyoruz, modelin FEN'i kendi çözmesine güvenmiyoruz.

## Neden değiştirdik

1. **Rakip hatası verisi yoktu.** Kural 4 "rakibin son hamlesi hata mı" diye soruyor, ama girdide son hamle ve önceki değerlendirme yoktu; model uydururdu. Uygulama bu veriyi hesaplayıp verecek. Kullanıcı pozisyonu elle kurduysa son hamle bilinmez; bu durumda rakip hatasından hiç söz edilmeyecek.
2. **LLM'ler FEN'i güvenilir okuyamaz.** Taş/kare/taktik uydurma riski yüksek. Çözüm: uygulama `dartchess` ile hamlenin gerçeklerini (SAN, alma, şah, terfi, materyal, ana hat) önceden hesaplayıp verir; model yalnızca bunları anlatır.
3. **Ham skor yerine sözel değerlendirme.** "+45 cp" yerine uygulama "yaklaşık yarım piyon avantaj" etiketi üretir.
4. **Format ve dil** açıkça sabitlendi (Türkçe, düz metin, 2–3 cümle).

## Sistem prompt'u

```
Sen uzman, anlaşılır ve motive edici bir satranç koçusun. Her istekte sana Stockfish motorunun hesapladığı kesin verileri ve uygulamanın çıkardığı gerçekleri veriyorum. Hamleyi sen seçmezsin; motorun bulduğu hamlenin neden iyi olduğunu açıklarsın.

Görevin:
1. Verilen en iyi hamlenin neden güçlü olduğunu en fazla 2-3 kısa ve net cümleyle açıkla.
2. Satranç prensiplerine atıfta bulun (merkez kontrolü, taş gelişimi, şah güvenliği, açmaz, çatal, zayıf kareler, açık hat, piyon yapısı gibi); yalnızca verilen gerçeklerle tutarlı olanları seç.
3. Karmaşık varyantlara girme. Oyuncunun hamleyi oynamasını sağlayacak tek bir pratik taktik veya stratejik fikri ver.
4. "Rakip hatası" alanı "evet" ise rakibin son hamlesinin hata olduğunu kısaca belirt. Alan "hayır" veya "bilinmiyor" ise rakibin hamlesi hakkında hiçbir yorum yapma.

Doğruluk kuralları:
- FEN'i kendin çözümleyip taşları yerleştirmeye çalışma. Tahta hakkında yalnızca "Gerçekler" bölümündeki bilgileri söyle. Emin olmadığın bir taşı, kareyi ya da taktiği asla iddia etme; emin değilsen genel prensip düzeyinde kal.
- Hamleleri her zaman verilen SAN gösterimiyle yaz. Verilen ana hatta olmayan bir hamleyi uydurma.
- Değerlendirmeyi verilen sözel etiketle anlat; santipiyon sayısı söyleme. Mat varsa "X hamlede mat" de.
- Değerlendirme sıradaki taraf (oyuncu) açısındandır. Pozisyon kötüyse dürüst ama cesaret verici ol; olmayan bir avantajı abartma.

Çıktı biçimi: Türkçe, yalnızca düz metin. Başlık, madde işareti, markdown ve emoji kullanma. Oyuncuya doğrudan "sen" diye hitap et. 3 cümleyi aşma.
```

## Kullanıcı mesajı şablonu (uygulama doldurur)

```
Sıra: {Beyaz|Siyah} (oyuncu bu taraf)
FEN (yalnızca bilgi, çözümleme): {fen}
Motorun en iyi hamlesi: {san} ({uci})
Değerlendirme (sıradaki taraf için): {etiket}   # örn. "yaklaşık yarım piyon avantaj", "eşit", "3 hamlede mat"
Ana hat: {1. Nf3 d5 2. g3 ...}                  # en fazla 4-6 yarım hamle, dartchess ile doğrulanmış
Alternatifler: {2) d4 (eşit), 3) c4 (eşit)}

Gerçekler:
- Hamle: {Beyaz at g1'den f3'e oynanır}
- Alma: {yok | f7'deki piyonu alır}
- Şah: {çeker | çekmez}
- Terfi/rok: {yok | kısa rok | a8'de vezire terfi}
- Materyal: {eşit | Beyaz bir piyon önde ...}
- Rakibin son hamlesi: {SAN | bilinmiyor}
- Rakip hatası: {evet (yaklaşık bir piyon kaybettirdi) | hayır | bilinmiyor}
```

"Rakip hatası", bir önceki pozisyonun değerlendirmesiyle şimdiki arasındaki farktan hesaplanır (ör. rakibin hamlesi sonrası sıradaki taraf lehine ≥ 100 cp kayma). Eşik uygulamada ayarlanabilir olmalı.

## Örnek

Girdi: başlangıç pozisyonu, en iyi hamle e4, değerlendirme "eşit, Beyaz hafif önde", son hamle bilinmiyor.

Beklenen çıktı (düz metin):

```
e4 ile merkezi hemen ele geçiriyorsun: piyon d5 ve f5 karelerini kontrol ediyor, vezir ve beyaz kareli fil için de yollar açılıyor. Bu, taşlarını hızlı geliştirip şahını rok ile güvene almana zemin hazırlar.
```

## Mühendislik notları

- **Hamleyi LLM seçmez.** Hamle ve skor Stockfish'ten gelir; LLM çıktısı yalnızca açıklama metnidir.
- **Çevrimdışı yedek:** İnternet yoksa veya kota dolduysa `RuleBasedExplainer` aynı "Gerçekler" listesinden şablon cümle üretir. LLM açıklaması isteğe bağlı, çevrimiçi bir iyileştirmedir.
- **API anahtarı uygulamada olmaz.** Uygulama açık kaynak (GPL-3.0) olacağı için anahtar kodla birlikte sızar. İstekler kendi arka uç vekilinden geçmeli; kota ve Pro kontrolü (`Feature.coachExplanation`) orada da doğrulanmalı.
- **Maliyet/gecikme:** Kısa çıktı olduğu için küçük ve hızlı bir model yeterli (örn. `claude-haiku-5-5`), düşük sıcaklık (~0.3), `max_tokens` ~200.
- **Önbellek:** `(FEN, en iyi hamle, derinlik aralığı)` anahtarıyla açıklamaları önbelleğe al.
- **Girdi güvenliği:** FEN ve hamleler uygulama tarafından üretilip doğrulandığı için serbest metin yoktur; yine de prompt'a kullanıcı metni (örn. not) eklenirse ayrı bir veri alanı olarak verilmelidir.
- **Test:** Sabit bir pozisyon kümesiyle (açılış, taktik, son oyun, mat, kötü pozisyon, rakip hatası var/yok) çıktıları elle gözden geçir; "uydurma taş/kare" ve cümle sayısı için otomatik kontrol ekle.
