BAŞLIK: Tutmayan fikirler mezarlığı
GİRİŞ: Güçlü motorlarda Elo kazandıran, bende ise sıfır ya da eksi çıkan fikirler. Her birine bir mezar taşı, her taşa bir sarık.
KAPAK: blog/kapaklar/03-mezarlik.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Satranç programcılığının sosyal medyada pek anlatılmayan bir yüzü var. Bir fikir okursun. Fikir güzeldir, mantıklıdır, adı havalıdır, Chess Programming Wiki'de sayfası vardır ve dünyanın en güçlü motorlarının hepsinde kullanılıyordur. Akşam oturup yazarsın. Gece boyunca bilgisayarın binlerce oyun oynar. Sabah kalkıp sonuca bakarsın:

**+0,4 ± 7,1 Elo.**

Yani hiçbir şey. İstatistik dilinde "belki biraz iyi, belki biraz kötü, büyük ihtimalle aynı". Bütün bir gece, bir paşanın uykusuz divanı, ve sonuç sıfır.

Bu yazı o fikirlerin hatırasına. Mezarlığı gezmeden önce, onları neyin öldürdüğünü anlatmam lazım.

## Cellat: SPRT

Bir değişikliğin motoru güçlendirip güçlendirmediğini anlamanın tek dürüst yolu, yeni sürümü eskisine karşı çok sayıda oyun oynatmak. Ama kaç oyun? 50 oyun yetmez; şans o kadar büyük ki, birbirinin aynısı iki motor bile 50 oyunda rahatça 30 Elo fark gösterebilir. 10.000 oyun kesin sonuç verir ama her deneme için günler harcayamazsın.

Çözüm **SPRT**, yani ardışık olasılık oranı testi. Test baştan iki soru sorar: "bu değişiklik en az şu kadar Elo kazandırıyor mu, yoksa hiç kazandırmıyor mu?" Her oyundan sonra kanıtı tartar. Kanıt bir tarafa yeterince ağır bastığı anda durur ve hükmünü verir: **KABUL** ya da **RED**. Bazen 300 oyunda karar verir, bazen 3000 oyun sürer.

Benim kuralım basit: **ölçülmeyen hiçbir değişiklik motora girmez.** Ne kadar güzel olursa olsun. Kimin motorunda işe yaramış olursa olsun.

Testler geceleri Windows bilgisayarımda koşuyor. Sabah ilk işim kahveden önce sonuçlara bakmak. Bazı sabahlar güzel geçiyor. Çoğu sabah bu mezarlığa bir taş daha dikiyorum.

Hadi gezelim.

---

### Tekil uzatma

*Burada, en iyi hamlenin gerçekten tek iyi hamle olduğunu anlayan ve onu daha derin düşünen fikir yatar.*

Kâğıt üstünde muhteşem. Bir konumda tek bir hamle diğerlerinden çok daha iyiyse, o hamle muhtemelen kritiktir. Onu bir kat daha derine ara. Modern motorların bel kemiği sayılır.

Bende: **+0,4 ± 7,1 Elo.** Sıfır. Vezir zaten o kritik hamleleri yeterince derin görüyormuş, ya da benim uygulamam fazladan harcanan süreyi geri kazanamıyormuş. Hangisi olduğunu hâlâ bilmiyorum. Mezar taşı da bilmiyor.

### Düzeltme geçmişi

*Burada, değerlendirmenin hangi piyon yapılarında yanıldığını hatırlayıp düzeltmeye çalışan fikir yatar.*

Fikir şu: motor bir konumu değerlendiriyor, sonra arama bambaşka bir sonuç buluyor. Bu farkı piyon yapısına göre bir tabloya yaz, bir dahaki sefere değerlendirmeyi o kadar düzelt. Kendi hatalarından öğrenen bir paşa. Ne kadar romantik.

Bende: **−5,6 ± 9,1 Elo.** Hafif eksi. Muhtemelen tabloyu dolduracak kadar uzun oyun ve arama yoktu, ya da sinir ağı zaten o düzeltmeleri kendisi yapıyordu.

### Güçlü boş hamle budaması

*Burada, "sıra bende olmasa bile rakip bir şey yapamaz" cümlesini fazla ciddiye alan fikir yatar.*

Boş hamle budaması Vezir'de zaten var ve çok işe yarıyor: sıranı pas geçsen bile rakip seni zorlayamıyorsa, bu dal zaten iyidir, daha fazla bakma. Ben de "daha sert budarsam daha hızlı olur" dedim.

Bende: **RED.** Daha hızlıydı, evet. Ama budadığı dalların bazılarında gerçek tehlikeler vardı. Fazla kendine güvenen paşa, divanda dinlemesi gereken kişiyi susturmuş.

### LMR 2,25

*Burada, sıralamanın sonundaki hamlelere nasıl davranılacağını benden iyi bildiğini sanan ayar yatar.*

LMR, sıralamada sonlara kalan hamleleri daha sığ arar, çünkü çoğu zaman kötüdürler. Ne kadar sığ? Bu bir katsayıya bağlı. Ben katsayıyı 2,25 yaptım: **RED.** 1,75 yaptım: nötr. Ortadaki değer zaten iyiymiş. Bazen en iyi ayar, başta seçtiğin ayardır ve bunu öğrenmenin tek yolu iki gece harcamaktır.

### Dar pencere

*Burada, aramayı daha dar bir pencereyle başlatıp zaman kazanmayı uman fikir yatar.*

Aspirasyon penceresi: önceki aramanın sonucunun çevresinde dar bir aralıkla başla, tutmazsa genişlet. Penceremi 15 santipiyona daralttım.

Bende: **+1,8 ± 7,3 Elo.** Yine gürültünün içinde. Bu taşın üstünde "belki" yazıyor.

### Aynalı ağ

*Burada, kâğıt üstünde herkesten iyi olup oyunda herkese kaybeden ağ yatar.*

Bunu bir önceki yazıda anlattım ama mezarlıkta da yeri olmalı. Ayna simetrili ağ doğrulama verisinde daha düşük kayıp verdi ve düz ağa karşı **−113 ± 47 Elo** kaybetti. Mezarlığın en büyük taşı onun. Sarığı da en süslüsü.

### 50 hamle ölçeklemesi

*Burada, berabere biteceği belli konumlarda boşuna heveslenmemeyi öğrenen fikir yatar.*

Bu en yenisi, toprağı henüz taze. 50 hamle kuralına yaklaştıkça değerlendirmeyi sıfıra doğru çekmek: "üç piyon öndeyim ama 40 hamledir kimse bir şey almadı, belki o kadar da önde değilimdir." Bir de beraberliğe yakın oyun sonları için ayrı bir ölçekleme.

Sonuç ilginçti. Vezir öndeyken beraberlik oranı yüzde 22'den yüzde 16,5'e indi. Yani gerçekten daha az beraberliğe düştü. Ama toplam puan değişmedi: 760 oyunda **−4 ± 18 Elo**. İkisi birlikte **−9 ± 19**. Daha az beraberlik, ama yerine daha çok kayıp ya da aynı puan. Bu fikri tamamen gömmedim; daha uzun süreli oyunlarda bir gün yeniden kazacağım. Şimdilik taşın üstünde "geçici" yazıyor.

### Çoklu hamle ponder

*Burada, rakibin bütün olası hamleleri için önceden düşünmeye çalışan açgözlü fikir yatar.*

Bu daha maç bile oynamadı. Ponder, rakip düşünürken onun oynayacağını tahmin ettiğin hamleye göre düşünmektir. Ben "neden sadece bir hamle? En olası üç hamleyi düşün" dedim. Kâğıt üstünde hesapladım: süre üçe bölününce her biri o kadar sığ kalıyor ki, tek hamleyi derin düşünmek ortalamada daha iyi çıkıyor. Hesapla öldü, mezarlığa sedyede geldi.

---

## Mezarlıktan çıkarken

Bu fikirlerin hiçbiri kötü değil. Çoğu, benden çok daha güçlü motorlarda yıllardır çalışıyor. Ama bir tekniğin değeri motorun geri kalanına bağlı. Başka motorda +20 Elo getiren fikir seninkinde sıfır olabilir, çünkü senin motorun o boşluğu başka bir yoldan zaten kapatmıştır ya da henüz o boşluğa ulaşacak kadar güçlü değildir.

O yüzden "herkes yapıyor" bir sebep değil. Test edilecek bir hipotez.

Ve şunu da söylemem lazım: mezarlık kalabalık ama boş bir mezarlık değil. Aynı süreçte kabul edilen fikirler de var. İki iş parçacığıyla arama (Lazy SMP): **+83 Elo**. İkinci sinir ağı: **+68**. Ve hiçbir satranç bilgisi eklemeden, sadece saati daha akıllı kullanarak kazanılan bir **+159**. Onu iki yazı sonra anlatacağım.

Bir sonraki yazıda ise motorun değil, botun başına gelenler var. Tek bir fare tıklamasının oyunu nasıl kaybettirdiği dahil.

Ruhlarına Elo.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
