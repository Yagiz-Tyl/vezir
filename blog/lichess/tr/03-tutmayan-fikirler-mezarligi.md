BAŞLIK: Tutmayan fikirler mezarlığı
GİRİŞ: Güçlü motorlarda yıllardır çalışan ama Vezir’e hiçbir şey kazandırmayan sekiz fikir. Her birine bir mezar taşı.
KAPAK: blog/kapaklar/03-mezarlik.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Satranç motoru yazmanın kimsenin övünmediği bir yüzü var. Bir fikir okursun. Mantıklıdır, adı havalıdır, güçlü motorlarda yıllardır kullanılıyordur. Akşam oturup yazarsın. Bilgisayar bütün gece yeni sürümle eski sürümü birbirine karşı oynatır. Sabah kalkıp bakarsın: hiçbir şey. Ya da daha kötüsü, motor zayıflamıştır.

Bu bölüm o fikirlerin hatırasına. Kapaktaki sekiz mezar taşı, bu yazıdaki sekiz fikir. Gezmeden önce onları neyin öldürdüğünü anlatayım.

## Bir fikir nasıl ölür?

Bir değişikliğin motoru güçlendirip güçlendirmediğini anlamanın tek dürüst yolu, yeni sürümü eskisine karşı çok sayıda oyun oynatmak. Ama kaç oyun? Satrançta şans sanıldığından büyüktür. Güçleri eşit iki motordan biri, 50 oyunluk bir maçı rahatça kazanabilir. Küçük bir farkı yakalamak için binlerce oyun gerekir; on bin oyun bile birkaç Elo'luk farkı ancak artı eksi 5 hassasiyetle ölçer. Her fikre günler harcanamaz.

Bunun için **SPRT**¹ denen bir test kullanıyorum. Test her oyundan sonra kanıtları tartar. Kanıt bir tarafa yeterince ağır bastığı anda durur ve kararını verir: kabul ya da ret. Bazen birkaç yüz oyunda karar verir, bazen birkaç bin oyun sürer.

Kuralım basit: **ölçülmeyen hiçbir değişiklik motora girmez.** Ne kadar güzel görünürse görünsün.

Mezar taşlarındaki yazıları okumak için iki şey yeter:

- **+0,4 ± 7,1** gibi bir sayı, testin bulduğu farktır. İlk sayı tahmin, ± ile verilen kısım belirsizlik². “+0,4 ± 7,1”, gerçek farkın yaklaşık 7 Elo kaybettirmekle 8 Elo kazandırmak arasında bir yerde olduğunu söyler. Yani büyük ihtimalle sıfır.
- **RET**, testin “bu değişiklik motoru güçlendirmiyor” diye kararını verip durduğu anlamına gelir. Etkisi büyük ihtimalle sıfır ya da eksidir.

Bir not daha: bu taşların bir kısmı, motorun daha önceki JavaScript sürümü döneminden. Fikirler o sürümde ölçüldü ve orada öldü.

Hadi gezelim. Soldan sağa.

---

### 1. Tekil uzatma

Bazı konumlarda tek bir kurtaran hamle vardır, gerisi kaybettirir. İnsan böyle bir hamleyi bulunca onu bir kez daha kontrol eder. Fikir de bu: tek iyi hamleyi normalden biraz daha derin düşün, çünkü oyun muhtemelen ona bağlıdır.

Test ne dedi? **+0,4 ± 7,1.** Hiçbir fark yok. Ya Vezir o kritik hamleleri zaten yeterince derin görüyordu ya da fazladan düşünmenin maliyeti kazancını yiyordu. Hangisi olduğunu hâlâ bilmiyorum.

### 2. Düzeltme geçmişi

Bir yapıya hep “burada iyiyim” deyip o yapıda hep kaybediyorsan, bir süre sonra o yapıyı görünce kendine “dur, abartma” dersin. Fikir bu: motor bir konuma ilk bakışta “iyi” deyip derin düşününce aslında kötü olduğunu görürse, bu yanılgıyı not eder. Benzer bir konumla tekrar karşılaşınca ilk izlenimini buna göre düzeltir.

Sonuç: **−5,6 ± 9,1.** Hafif eksi, ama belirsizliğin içinde. Büyük ihtimalle Vezir'in sinir ağı o düzeltmeleri zaten kendisi yapıyordu ve bu fazladan hesap yalnızca yavaşlatıyordu.

### 3. Güçlü boş hamle

Vezir'in çok işe yarayan bir kısayolu var: “Sırayı rakibe bedavaya versem bile bana bir şey yapamıyorsa, bu konum zaten iyidir, daha fazla düşünmeye gerek yok.” Buna **boş hamle**³ deniyor. Ben bu kısayolu daha cesur kullanmayı, yani “bana bir şey yapamaz” kararını daha az kontrolle vermeyi denedim.

Test bunu **reddetti**. Vezir daha hızlı düşündü, evet; ama “tehlike yok” deyip erken kalktığı bazı yerlerde tehlike vardı. Hatırlarsanız Vezir'in zaten zayıf olduğu yer zugzwang'dı, yani pas geçebilmeyi isteyeceğin ama geçemediğin konumlar. Bu kısayol tam da “pas geçsem ne olur?” diye sorduğu için orada yanılır.

### 4. LMR 2,25

Zamanın darken aklına gelen on hamleden ilk üçünü ciddi hesaplarsın, kalanlara bir göz atıp geçersin. Vezir de her konumda hamleleri en umut verenden en umutsuza doğru sıralar ve listenin sonundakilere daha kısa bakar. Buna **LMR**⁴ deniyor. O “kısa bakış”ın ne kadar kısa olacağını tek bir ayar belirliyor. Ben o ayarı 2,25'e çektim.

Test bunu da **reddetti**. Ayarı öbür yöne çektiğimde de bir şey değişmedi. Başta seçtiğim değer zaten iyiymiş. Bazen en iyi ayar ilk ayardır ve bunu öğrenmenin tek yolu iki testi boşa harcamaktır.

### 5. Dar pencere

Bir ürünün fiyatı için “kesin 100 ile 120 lira arası” dersen yalnızca o rafa bakarsın, iş çabuk biter. Fiyat 150 çıkarsa bütün dükkânı baştan gezersin. Vezir de her turda bir önceki turun sonucuna bakıp “puan herhalde buralarda” diye bir aralık seçer ve yalnızca o aralığa bakar. Bunu zaten yapıyordu; ben aralığı daha da daraltmayı denedim.

Sonuç: **+1,8 ± 7,3.** Yine belirsizliğin içinde. Bu taşın üstüne “belki” yazmak lazım.

### 6. Aynalı ağ

Bunu bir önceki bölümde anlattım ama mezarlıkta yeri olmalı. Sinir ağının yapısını, şah hangi yarıda olursa olsun konuma hep aynı yarıdan bakacak şekilde değiştirdim. Eğitimde ölçülen hata daha düşük çıktı. Oyunlarda ise eski ağa karşı **−113 ± 47** ile kaybetti.

Mezarlığın en yüksek taşı onun. Sarığı da en süslüsü: paşanınki gibi altın şeritli, üstelik tepesinde bir yıldız var. En çok inandığım fikir oydu çünkü.

### 7. 50 hamle ölçeği

Satrançta 50 hamle boyunca hiç taş alınmaz ve hiç piyon oynanmazsa oyun berabere biter⁵. Fikir şu: bu sınıra yaklaştıkça “öndeyim” duygusunu yavaş yavaş azalt. “Üç piyon öndeyim ama 40 hamledir hiçbir şey olmadı; belki o kadar da önde değilimdir, bir şey yapmalıyım.”

Sonuç ilginçti. Vezir öndeyken berabere kalma oranı gerçekten düştü. Ama bu toplam puana yansımadı: **−4 ± 18.** Bu fikri tamamen gömmedim; bir gün daha uzun oyunlarda yeniden deneyeceğim. Toprağı hâlâ taze.

### 8. Çoklu ponder

Rakip düşünürken Vezir boş durmaz. Rakibin en olası hamlesini tahmin eder ve o hamle oynanmış gibi düşünmeye başlar. Buna **ponder**⁶ denir. Tahmin tutarsa zaman kazanılmış olur. Ben “neden tek hamle? En olası üç hamleyi birden düşün” dedim.

Bu fikir maça bile çıkamadı; taşında bu yüzden **MAÇSIZ** yazıyor. Önce oturup hesabını yaptım. Rakibin üç cevabına birden hazırlanmaya kalkarsan hiçbirine adamakıllı hazırlanamazsın: zaman üçe bölününce her tahmin o kadar sığ kalıyor ki, tek hamleyi derin düşünmek ortalamada daha iyi çıkıyor. Hesapla öldü.

---

## Mezarlıktan çıkarken

Bu fikirlerin hiçbiri kötü değil. Çoğu, Vezir'den çok daha güçlü motorlarda yıllardır çalışıyor. Ama bir fikrin değeri motorun geri kalanına bağlı. Başka bir motora güç katan fikir seninkinde hiçbir şey yapmayabilir. Belki senin motorun o açığı başka bir yoldan kapatmıştır, belki de henüz o açığın önemli olacağı kadar güçlü değildir.

O yüzden “herkes yapıyor” bir sebep sayılmaz; sınanması gereken bir tahmindir.

Ruhlarına Elo.

Mezarlık kalabalık ama Vezir'in hikâyesi yalnızca mezarlardan ibaret değil. Aynı dönemde testi geçenler de oldu. İki çekirdekle düşünmek, tek çekirdeğe karşı 80 Elo'dan fazla getirdi. İkinci sinir ağı 70 civarı. Ve hiçbir satranç bilgisi eklemeden, yalnızca saati daha akıllıca kullanarak gelen **+159**. Onu beşinci bölümde anlatacağım.

Bir sonraki bölümde Vezir'i Lichess'te oynatan programın başına gelenler var. Tek bir fare tıklamasının nasıl oyun kaybettirdiği dâhil.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notlar

1. **SPRT:** İngilizce “ardışık olasılık oranı testi”nin kısaltması. Oyun sayısını baştan sabitlemek yerine her oyundan sonra kanıta bakar ve yeterli kanıt toplanınca durur. Satranç motoru geliştirmenin standart ölçüsüdür.
2. **Belirsizlik (±):** Gerçek farkın yaklaşık yüzde 95 güvenle hangi aralıkta olduğunu gösterir. Aralık sıfırı içine alıyorsa “fark var” demek için kanıt yetmiyor demektir.
3. **Boş hamle:** Motorun, sırayı rakibe bedavaya vermiş gibi yapıp konumun yine de iyi olup olmadığına bakması. İyiyse o dalı daha fazla düşünmeden keser.
4. **LMR:** İngilizce “geç hamle azaltması”nın kısaltması. Sıralamanın sonundaki hamlelere daha sığ bakılır; biri beklenmedik şekilde iyi çıkarsa tam derinlikte yeniden bakılır.
5. **50 hamle kuralı:** İki taraf da arka arkaya 50 hamle boyunca hiç taş almaz ve hiç piyon oynamazsa oyun berabere ilan edilebilir. Lichess'te ve bilgisayar maçlarında bu beraberlik kendiliğinden uygulanır.
6. **Ponder:** Rakibin düşünme süresini boşa harcamamak için onun en olası hamlesini tahmin edip önceden düşünmek. Tahmin tutarsa o süre bedavaya kazanılmış olur.
