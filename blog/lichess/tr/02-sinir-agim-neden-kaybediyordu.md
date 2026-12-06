BAŞLIK: Sinir ağım neden kaybediyordu?
GİRİŞ: Vezir’e bir beyin taktım ve beyin, eski el yapımı hesaba 142 Elo’ya kadar kaybetti. Suçlu bir sayıydı: 2,6.
KAPAK: blog/kapaklar/02-terazi.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Geçen yazıda Vezir'in nasıl doğduğunu anlatmıştım. Hızlıydı, perft sayıları tutuyordu, Lichess'te Stockfish seviye 8'i yenmişti. Ama güçlü botlara karşı oynadığı oyunlarda hep aynı şey oluyordu: açılış eşit bitiyor, sonra konum yavaş yavaş, sessizce kötüleşiyordu.

Bir hata yoktu. Bir sürü küçük yanlış anlama vardı. Ve bu yanlış anlamaların hepsi aynı yerden geliyordu: Vezir'in konuma bakıp "bu iyi mi kötü mü?" diye karar verdiği yer. Yani **değerlendirme**.

## El yapımı bir paşa

O ana kadar Vezir'in değerlendirmesi el yapımıydı. Bunu bir paşanın kafasındaki kurallar listesi gibi düşünün:

- Piyon 100 puan, at ve fil 320 civarı, kale 500, vezir 900.
- At kenarda kötü, merkezde iyi.
- Kale açık hatta mutlu.
- Şah oyun ortasında rok yapmış olmalı, oyun sonunda merkeze yürümeli.
- Çift piyon kötü, geçer piyon iyi, ve daha onlarca kural.

Bu kuralların ağırlıklarını elle ayarlamak yerine **Texel ayarı** denen bir yöntem var. Fikri çok güzel: bir milyon konum al, her birinde oyunun sonunda kimin kazandığını bil. Sonra ağırlıkları öyle ayarla ki, değerlendirmenin "beyaz önde" dediği konumlarda gerçekten beyaz kazanmış olsun. Bir milyon konumda 83 parametre değişti ve hata 0,08230'dan 0,08148'e indi. Küçük ama dürüst bir iyileşme.

Ama kural listesi ne kadar uzun olursa olsun, bir yerde tıkanıyor. Satrançta "neden" sorusunun cevabı çoğu zaman bir kurala sığmıyor.

## Kendi oyunlarından öğrenen bir beyin

Bugün güçlü motorların neredeyse hepsi değerlendirmeyi küçük bir sinir ağıyla yapıyor. Adı **NNUE**: verimli güncellenebilir sinir ağı.

"Verimli güncellenebilir" kısmı işin sırrı. Bir hamlede tahtada yalnız bir iki taş yer değiştirir. Ağın ilk katmanını her seferinde baştan hesaplamak yerine sadece değişen taşların katkısını çıkarır, yenisini eklersin. Vezir bunu 23.077 konumda tam hesaplamayla karşılaştırdı ve her seferinde birebir aynı sonucu buldu. Bu, perft'ten sonraki ikinci kutsal sayım oldu.

Vezir'in ağı küçük:

- Her taraf için 768 giriş: 12 taş türü × 64 kare.
- Bunlar 256 nöronluk bir "akümülatöre" bağlanıyor.
- İki tarafın akümülatörü yan yana konuyor, basit bir aktivasyondan geçiyor ve tek bir sayıya iniyor: puan.

Ağırlıklar 16 bitlik tamsayılar olarak tutuluyor, tarayıcıda WebAssembly SIMD ile hesaplanıyor.

Peki bu ağ neyi öğreniyor? Başkasının verisini kullanmak istemedim. Vezir kendi kendine oynadı. Hamle başına 5000 düğüm, her oyun 8 ya da 9 rastgele açılış hamlesiyle başlıyor ki oyunlar birbirinin kopyası olmasın. Sakin konumlar ayıklandı, her biri motorun puanı ve oyunun sonucuyla etiketlendi. İlk ağ için 4,3 milyon konum. Eğiticiyi de C ile kendim yazdım.

Eğittim. Kayıp düştü. Grafikler güzeldi. Ağı motora taktım ve eski el yapımı değerlendirmeye karşı oynattım.

Kaybetti.

Farklı ayarlarla birkaç kez daha eğittim. Her seferinde kaybetti: en iyi hâlinde **−70 Elo**, en kötü hâlinde **−142 Elo**.

## Bir şey kazanması gerekiyorken kaybediyorsa

Burada biraz kendimle kavga ettiğimi itiraf etmeliyim. Dünyadaki bütün güçlü motorlar NNUE'ye geçmişti ve hepsi büyük Elo kazanmıştı. Benimki ise el yapımı kurallar listesine yeniliyordu. Akla gelen her şeyi sorguladım: ağ çok mu küçük? Veri mi az? Öğrenme hızı mı yanlış? Ağın ayna simetrisi mi lazım?

Cevap bunların hiçbiri değildi. Cevap çok daha sıkıcıydı.

Ağı eğitirken ona bir hedef veriyorsun: "bu konum için şu sayıyı tahmin et." Benim hedefim iki şeyin karışımıydı:

```
hedef = λ · sigmoid(motor_puanı / 400) + (1 − λ) · oyun_sonucu
```

Motorun puanı ile oyunun sonucunu harmanlıyordum. Kâğıt üstünde makul. Sorun şu: el yapımı değerlendirmemin puanları, `sigmoid(puan / 400)` dediğim ölçekte değildi. Texel ayarı yaparken bu ölçek katsayısını zaten bulmuştum. Adı K'ydı ve değeri **2,6** idi. Yani doğru dönüşüm `sigmoid(2,6 · puan / 400)` olmalıydı.

Ben ise ağa, iki farklı terazide tartılmış iki ağırlığı toplayıp "bunu öğren" diyordum. Bir kefede kilo, öbür kefede okka. Ağ da elinden geleni yapıp ikisinin arasında bir yerde, hiçbirine benzemeyen bir dünya öğreniyordu.

Düzeltmesi tek satırdı. Hedefi tutarlı yaptım, çıkarımda da ölçeği buna göre ayarladım (400 / 2,6 ≈ 154). Aynı veri, aynı ağ, aynı eğitici:

> −142 Elo'dan **+115 ± 55 Elo**'ya.

Daha uzun süreli bir gece testi de doğruladı: 210 oyunda **+105,7 ± 39,1**. Bulduğumda yüksek sesle güldüm. "Ağ mimarisi mi yanlış?" diye kafa yorduğum şey, bir ölçek katsayısıydı.

Bundan çıkardığım ders, bundan sonraki bütün işlerimin kuralı oldu: **bir şey kesin kazanması gerekirken kaybediyorsa, önce birimleri, ölçekleri ve işaretleri kontrol et.** Sorun neredeyse hiçbir zaman havalı kısımda değil. Hep sıkıcı boru hattında.

## Daha düşük kayıp, daha zayıf motor

Bir ders daha vardı, o da az kalsın beni kandırıyordu.

Bir sonraki denemede ağa ayna simetrisi ekledim. Fikir şu: tahtayı sağdan sola çevirince satranç değişmez (rok hariç, ama o ayrı hikâye), o zaman ağ bunu baştan bilsin. Yeni ağ doğrulama verisinde **daha düşük kayıp** verdi. Yani kâğıt üzerinde daha iyiydi.

Oyunlarda düz ağa karşı **−113 ± 47 Elo** kaybetti.

O veri miktarında ağ ezberlemeye kaymıştı. Kayıp grafiği bir ipucudur, karar değil. Kararı her zaman oyunlar verir. Bu fikir de bir sonraki yazının konusu olan mezarlıkta yatıyor.

## İkinci ağ ve sonrası

Bundan sonrası daha az dramatik ama daha keyifli. Windows bilgisayarım geceleri Vezir'i kendine karşı oynatıp veri üretmeye devam etti. İkinci ağ 8,02 milyon konumla eğitildi, doğrulama kaybı 0,01414'ten 0,00826'ya indi ve birinci ağa karşı ardışık testte (SPRT) 317 oyunda **+68 ± 29 Elo** ile kabul edildi. Lichess'teki bot şu an bu ağla oynuyor.

Ağın nerede zayıf olduğunu görmek için Lichess'in açık bulmaca veritabanından 5000 bulmaca seçtim ve her birinde Vezir'e 100 bin düğüm verdim. İkinci ağ yüzde 93,5'ini çözdü. Matlarda ve çatallarda neredeyse kusursuz. Ama zugzwang'da yüzde 76, vezir oyun sonlarında yüzde 78 civarı. Yani Vezir saldırmayı biliyor ama sabretmeyi, "hiçbir şey yapmamanın en iyi hamle olduğu" anları bilmiyor. Bir paşaya yakışır bir kusur.

Bu yüzden üçüncü ağın verisi şimdiden toplandı: 143 milyondan fazla konum, üçte birinden fazlası on ya da daha az taşlı oyun sonu konumu. Net 3 eğitilecek ve her şey gibi o da önce maçla ölçülecek. Kazanırsa göreceksiniz. Kaybederse de göreceksiniz, çünkü:

## Sırada ne var?

Bir sonraki yazı bu blogun en sevdiğim yazısı olacak: işe yaramayan fikirlerin mezarlığı. Kâğıt üstünde harika duran, güçlü motorlarda Elo kazandıran, bende ise ya sıfır ya eksi çıkan teknikler. Mezar taşlarının üstünde sarıklarla.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
