BAŞLIK: Sinir ağım neden kaybediyordu?
GİRİŞ: Vezir’e kendi oyunlarından öğrenen bir beyin taktım. Beyin, eski el yapımı kurallara kaybetti. Suçlu, unutulan tek bir sayıydı: 2,6.
KAPAK: blog/kapaklar/02-terazi.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Geçen bölümde Vezir'in nasıl doğduğunu anlattım. Hızlıydı, perft sayıları tutuyordu, Lichess'te Stockfish seviye 8'i yenmişti. Ama güçlü botlara karşı hep aynı şey oluyordu: açılış eşit bitiyor, sonra konum yavaş yavaş, sessizce kötüleşiyordu.

Ortada tek bir büyük hata yoktu; bir sürü küçük yanlış değerlendirme vardı. Hepsi de aynı yerden geliyordu: Vezir'in bir konuma bakıp “bu iyi mi, kötü mü?” diye karar verdiği yer. Buna **değerlendirme** deniyor.

## El yapımı kurallar

O güne kadar Vezir'in değerlendirmesi el yapımıydı. Bir paşanın kafasındaki kurallar listesi gibi düşünün:

- Piyon 1 puan, at ve fil 3'ün biraz üstü, kale 5, vezir 9.
- At kenarda kötü, merkezde iyi.
- Kale açık hatta rahat eder.
- Şah oyun ortasında saklanmalı, oyun sonunda merkeze yürümeli.
- Çift piyon kötü, geçer piyon iyi. Ve daha onlarca kural.

Bu kuralların ağırlıklarını tek tek elle ayarlamadım; bilgisayara ayarlattım¹. Bir milyon konum alıyorsun, her birinin geldiği oyunun nasıl bittiğini biliyorsun. Sonra ağırlıkları öyle değiştiriyorsun ki değerlendirme “beyaz önde” dediğinde gerçekten çoğunlukla beyaz kazanmış olsun. Bu ayar hatayı biraz düşürdü.

Ama liste ne kadar uzarsa uzasın, bir yerde tıkanıyor. Satrançta “bu konum neden iyi?” sorusunun cevabı çoğu zaman tek bir kurala sığmıyor.

## Kendi oyunlarından öğrenen bir beyin

Bugün güçlü motorların neredeyse hepsi değerlendirmeyi küçük bir sinir ağıyla yapıyor. Bu ağlara **NNUE**² deniyor.

İşin sırrı hız. Bir hamlede tahtada yalnızca bir iki taş yer değiştirir. Ağın en pahalı ilk katmanı her seferinde baştan hesaplanmaz; sadece yer değiştiren taşların katkısı çıkarılıp yenisi eklenir. Bu ara hesabın tutulduğu yere **akümülatör**³ deniyor. Kısayolun doğru çalıştığını, binlerce konumda kısayolla ve baştan hesaplanan sonuçların birebir aynı çıktığını görerek doğruladım.

Vezir'in ağı küçük. Girişte tahtanın kendisi var: hangi karede hangi taş duruyor. Ortada, konuma iki tarafın gözünden ayrı ayrı bakan 256 nöronluk bir katman. Çıkışta tek bir sayı: konumun puanı.

Ağ neyi öğrenecekti? Başkasının verisini kullanmak istemedim. Vezir kendi kendine binlerce oyun oynadı. Her oyun birkaç rastgele hamleyle başladı ki oyunlar birbirinin kopyası olmasın. Bu oyunlardan milyonlarca konum çıktı; her konuma motorun o anki puanı ve oyunun sonucu yazıldı. Ağı eğiten programı da kendim yazdım.

Eğittim. Eğitimdeki hata düştü, grafikler güzeldi. Ağı motora taktım ve eski el yapımı değerlendirmeye karşı oynattım.

Kaybetti.

Farklı ayarlarla birkaç kez daha eğittim. Her seferinde kaybetti: en iyi hâlinde 70 Elo, en kötü hâlinde **142 Elo** geride.

## Kazanması gerekirken kaybediyorsa

Burada kendimle tartışmaya başladım. Bu yöntem bütün güçlü motorları ileri taşımıştı; benimki ise bir kural listesine yeniliyordu. Akla gelen her şeyi sorguladım. Ağ çok mu küçük? Veri mi az? Eğitim mi yanlış ayarlı?

Hiçbiri değildi. Cevap çok daha sıkıcıydı.

Ağı eğitirken ona bir hedef veriyorsun: “Bu konum için şu sayıyı tahmin et.” Benim hedefim iki şeyin karışımıydı: motorun o konuma verdiği puan ve oyunun gerçek sonucu. Puanı önce bir kazanma ihtimaline çeviriyor, sonra sonuçla harmanlıyordum.

Sorun o çeviri katsayısındaydı. Vezir “bir piyon öndeyim” dediğinde, gerçek oyunlarda bu yaklaşık yüzde 66 kazanma şansına denk geliyordu. Benim formülüm ise aynı konuma yüzde 56 diyordu. Aradaki farkı kapatan sayıyı aslında daha önce, ağırlıkları ayarlarken bulmuştum: **2,6**. Ama ağın hedefini hazırlarken onu kullanmayı unutmuştum.

Yani ağa biri kiloyla, öbürü okkayla tartılmış iki ağırlık verip “ikisinin ortalamasını öğren” diyordum. Ağ da elinden geleni yaptı ve ikisinin arasında, hiçbirine uymayan bir ölçü öğrendi.

Düzeltmek için o sayıyı iki yerde yerine koymak yetti. Aynı veriyle, aynı ağla, aynı eğitim programıyla sonuç şu oldu:

> 70 ile 142 Elo arasında geride kalan ağ, **115 Elo öne** geçti.

Hatayı bulduğumda yüksek sesle güldüm. Daha uzun bir maç da düzeltmeyi doğruladı. “Ağın yapısı mı yanlış?” diye uzun uzun düşündüğüm şey, unutulmuş bir katsayıydı.

Kapaktaki terazi o anı anlatıyor. Bir kefede sinir ağı, öbüründe el yapımı kurallar. Ağın kefesindeki küçük pirinç ağırlığın üstünde ne yazdığına bakın.

O günden beri bir kuralım daha var: bir şey kazanması gerekirken kaybediyorsa, önce birimlere, ölçeklere ve işaretlere bakarım. Sorun çoğu zaman havalı kısımda değil, sıkıcı tesisatta çıkıyor.

## Daha düşük hata, daha zayıf motor

Bir şey daha az kalsın beni kandırıyordu.

Sonraki denemede ağın yapısını değiştirdim: şah tahtanın sağ yarısındaysa ağ tahtayı aynalıyor ve konuma hep sol yarıdan bakıyordu. Böylece aynı bilgiyi iki kez öğrenmek zorunda kalmayacaktı. Yeni ağın eğitimde ölçülen hatası daha düşük çıktı.

Oyunlarda ise eski ağa karşı **113 Elo** kaybetti.

En olası sebep veri azlığıydı. Hatayı ölçtüğüm konumlar eğitimdeki konumlarla aynı oyunlardan geliyordu; o düşük hata bana olduğundan iyi bir tablo çizmişti. Eğitim grafiği bir ipucu verir, kararı oyunlar verir. Bu fikir de bir sonraki bölümdeki mezarlıkta yatıyor.

## İkinci ağ ve sonrası

Bundan sonrası daha az dramatik, daha keyifli. Windows bilgisayarım geceleri Vezir'i kendine karşı oynatıp veri üretmeye devam etti. İkinci ağ yaklaşık iki kat veriyle eğitildi ve birinciyi 70 Elo civarı farkla geçti. Lichess'teki bot şu an bu ağla oynuyor.

Ağın nerede zayıf olduğunu görmek için Lichess'in herkese açık bulmaca arşivinden 5.000 bulmaca seçip Vezir'e çözdürdüm. Yüzde 93'ünü çözdü. Matlarda ve çatallarda neredeyse kusursuz. Ama zugzwang⁴ konumlarında ve vezirli oyun sonlarında belirgin şekilde zayıf. Yani Vezir saldırmayı biliyor ama beklemenin en iyi hamle olduğu anları henüz tanımıyor.

Üçüncü ağın verisi şimdiden toplandı: 140 milyonu aşkın konum, üçte biri on ya da daha az taşın kaldığı oyun sonları. Eğitilecek ve her şey gibi o da önce maçla ölçülecek. Sonucu ne olursa olsun burada okuyacaksınız.

## Sırada ne var?

Bir sonraki bölüm, işe yaramayan fikirlerin mezarlığı: harika görünen ama Vezir'e hiçbir şey kazandırmayan sekiz fikir.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notlar

1. **Otomatik ayar:** Bir değerlendirmenin ağırlıklarını, gerçek oyun sonuçlarıyla en iyi uyuşacak şekilde bilgisayara ayarlatma yöntemi.
2. **NNUE:** Satranç motorlarında konum değerlendirmek için kullanılan küçük, hızlı sinir ağı. Adı İngilizce “verimli güncellenebilen sinir ağı” ifadesinin kısaltması.
3. **Akümülatör:** Sinir ağının ilk katmanının sonucunu hamleden hamleye saklayan ara hesap. Bir taş oynadığında baştan hesaplamak yerine yalnızca o taşın katkısı güncellenir.
4. **Zugzwang:** Hamle sırası sizdeyken her hamlenin konumu kötüleştirdiği durum. “Keşke pas geçebilsem” dedirten konumlar.
