BAŞLIK: Stockfish’i indiremeyince kendi motorumu yazdım
GİRİŞ: Stockfish’le çalışan bir satranç koçu uygulaması yapacaktım. Stockfish’i indiremedim. Ben de kendi motorumu yazdım; iki hafta içinde Lichess’te botları yeniyordu.
KAPAK: blog/kapaklar/01-dogus.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Kasımın son haftasında kafamda basit bir plan vardı: bir satranç koçu uygulaması. Konumu Stockfish analiz edecek, ben de bulduğu hamleyi insan diliyle anlatacaktım. “Burada atını oynamalısın, çünkü...” gibi. Düşünme işini dünyanın en güçlü motoru yapacak, anlatma işi bana kalacaktı.

Sonra Stockfish'i kurmaya çalıştım ve kuramadım. Çalıştığım geliştirme ortamı güvenlik gereği internete kapalıydı; dışarıdan program indirip içine sokamıyordum. Önümde iki yol vardı: projeyi bırakmak ya da motoru kendim yazmak.

İkincisini seçtim. Bu seri o kararın hikâyesi; bu ilk bölüm de ilk iki haftası.

## Vezir

Motorun adı **Vezir**.

Satrançta vezir tahtadaki en güçlü taştır. Osmanlı'da ise vezir, divanda oturup devlet adına karar veren kişiydi. İkisi de bir satranç motoruna uyuyor. Motor da her hamlede küçük bir divan kurar: onlarca aday hamle masaya gelir, her biri tartılır, biri seçilir.

Kapaklardaki Vezir Paşa da öyle biri: kallavi sarıklı, kürk yakalı kaftanlı, elinde fermanı. Kararlarını ciddiyetle verir. Kimi zaman haklı çıkar, kimi zaman çıkmaz; bu seride ikisini de göreceksiniz. Seriye de onun defteri gibi düşünüp *Divan Defteri* adını verdim.

## Bir motor neyden oluşur?

Bir satranç motoru kabaca dört iş yapar:

1. Tahtayı bellekte tutar ve her konumdaki yasal hamleleri bulur.
2. Hamleleri, cevapları ve cevapların cevaplarını bir ağaç gibi açarak arar.
3. Aramanın durduğu yerde konuma bir puan verir: “Beyaz ne kadar iyi?”
4. Ve çoğu anlatıda atlanan dördüncü iş: yapılan bir değişikliğin motoru gerçekten güçlendirip güçlendirmediğini ölçmek.

## Önce sayılar tutmalı

İlk adım en sıkıcısı gibi görünür ama en tehlikelisidir. Hamle üreticisinde tek bir hata varsa, mesela geçerken alma nadir bir durumda yanlış işliyorsa ya da kale oynayınca rok hakkı silinmiyorsa, motorun geri kalanı ne kadar iyi olursa olsun boşa gider. Üstelik bu tür hatalar oyun izleyerek bulunmaz; binde bir oyunda ortaya çıkarlar.

Bunun için **perft**¹ denen bir test var. Bir konumdan başlayıp belli bir derinliğe kadar bütün yasal hamle dizilerini sayarsın ve sonucu herkesçe bilinen doğru sayıyla karşılaştırırsın. Başlangıç konumundan beş yarım hamle² sonra tam olarak **4.865.609** farklı oyun vardır. Bir eksik ya da bir fazla çıkıyorsa hamle üreticisinde hata var demektir.

Vezir, satranç programcılarının kullandığı altı standart test konumunun hepsinde bu sayıları birebir tutturuyor. Bu sayılar birkaç gün sonra bir kez daha işime yarayacaktı.

## Vezir nasıl düşünür?

Aramanın temeli eski bir fikir: ben puanımı en yükseğe çıkaran hamleyi seçerim, rakibim de en düşüğe indireni. Yani rakibin her zaman en iyi cevabı vereceğini varsayarım.

Sorun, satranç ağacının çok hızlı büyümesi. Ortalama bir konumda 30 civarı yasal hamle var; yalnızca altı yarım hamle derinlik bile yüz milyonlarca konum demek. Burada **alfa-beta**³ devreye giriyor. Fikrini her satranççı bilir: bir hamleyi düşünürken rakibin onu çürüten tek bir güçlü cevabını bulduysan, öbür cevaplarına bakmazsın. O hamle zaten elenmiştir. Alfa-beta da bir hamlenin elindeki seçenekten kötü olduğunu kanıtladığı anda o dala bakmayı bırakır.

Bunun ne kadar işe yaradığı, hamlelere hangi sırayla bakıldığına bağlı. En iyi hamleye önce bakarsan ağacın büyük kısmı hiç açılmaz. Vezir'in divanında söz sırası bu yüzden bellidir: önce bir önceki aramadan hatırlanan hamle, sonra kârlı taş almalar, sonra başka dallarda işe yaramış hamleler, en son da geri kalanlar.

Bir de **ufuk etkisi** var. Aramayı tam altıncı yarım hamlede kesersen motor rakibin vezirini alıp sevinebilir; oysa bir sonraki hamlede kendi veziri de gidecektir. Çözümü, derinlik bitince yalnızca taş almalara bakarak konum sakinleşene kadar devam etmek.

## JavaScript'ten C'ye

İlk motoru JavaScript'le yazdım, çünkü uygulama tarayıcıda çalışıyordu. Çalıştı da; birkaç geliştirme turunda kendi eski sürümlerine karşı belirgin şekilde güçlendi. Ama sınırına çabuk geldi: saniyede yaklaşık 300 bin konuma bakabiliyordu. Satrançta hız doğrudan güç demek. Aynı sürede bir hamle daha derine bakmak, pek çok “akıllı” fikirden daha değerli.

Aslında Rust kullanmak istiyordum, ama kapalı ortamda Rust'ın araçlarını indiremedim. Elimde bir C derleyicisi vardı. Motoru C ile baştan yazdım. Aynı kod hem tarayıcıda hem bilgisayarda çalışacak şekilde derleniyor.

Tahtayı tutma biçimini de bu sırada değiştirdim ve **bitboard**⁴ kullandım. Satranç tahtasında 64 kare var; bilgisayar da tek bir sayıyı 64 bitle tutar. Her taş türü için bir sayı, her bit bir kare. Böylece “atım hangi boş karelere gidebilir?” gibi sorular tek bir işlemle cevaplanıyor. Kapaktaki ızgara da böyle bir sayı: başlangıç konumunda taş bulunan bütün kareler. Bilgisayarın dilinde adı 0xFFFF00000000FFFF.

C'ye geçişin doğru olduğunu nasıl bildim? Yine sayılarla. C sürümü o altı perft sayısını birebir verdi; üstüne iki motor 8.946 farklı konumda birebir aynı puanı hesapladı. Bir sayı ya tutar ya tutmaz.

C sürümü tarayıcıda saniyede 1 milyon civarı, bilgisayarda 2 milyonun üstünde konuma bakıyor. JavaScript sürümüne karşı oynattığımda aradaki fark yaklaşık **250 Elo**⁵ çıktı. Satranç bilgisi aynı kaldı; Vezir sadece daha hızlı düşündü.

## Vezir sahaya çıkıyor

Kendi eski sürümüne karşı oynamak ilerlemeyi ölçer. Asıl sınav ise başka motorlardır.

Vezir için Lichess'te [bir bot hesabı](https://lichess.org/@/CLAUDE_BOT-1) açtım. Evdeki Windows bilgisayarım gece gündüz açık; Vezir orada başka botlarla oynuyor. 1 Aralık gecesi, Lichess'teki yapay zekânın en üst seviyesi olan Stockfish seviye 8'e karşı ilk galibiyetini aldı. Ardından bir tane daha:

https://lichess.org/vMmhTvZv

https://lichess.org/ypvsUA2T

O zamandan beri 3+2 blitz'de⁶ 189 oyun oynadı, yarıdan fazlasını kazandı; blitz puanı 2300'ün üstünde. Güçlü botlara karşı hâlâ kaybediyor ve nasıl kaybettiği öğretici: açılış eşit bitiyor, sonra oyun ortasında konum yavaş yavaş kötüleşiyor. Tek bir büyük hata yok, bir sürü küçük yanlış değerlendirme var.

Bunun sebebini aramak beni sinir ağlarına götürdü. Bir sonraki bölümde Vezir'e kendi oyunlarından öğrenen bir değerlendirmeyi nasıl taktığımı anlatacağım. İlk denemelerim eski yönteme açık ara kaybetti. Sebebi bulduğumda gülmekten kendimi alamadım.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notlar

1. **Perft:** İngilizce “performance test” kısaltması. Motoru oynatmadan, yalnızca hamle üretiminin doğru olup olmadığını sayarak kontrol eder.
2. **Yarım hamle:** Tek bir tarafın hamlesi. Beyazın bir hamlesi ile siyahın cevabı birlikte iki yarım hamle eder.
3. **Alfa-beta:** Aramada, sonucu değiştiremeyeceği kanıtlanan dalları kesen yöntem. Doğru sırayla bakıldığında aynı sürede çok daha derine inmeyi sağlar.
4. **Bitboard:** Tahtayı 64 bitlik sayılarla tutma yöntemi. “Beyaz piyonlar” bir sayıdır; bir bit 1 ise o karede beyaz piyon vardır.
5. **Elo:** Satrançta göreli gücü ölçen puan. Aralarında 100 Elo fark olan iki oyuncudan güçlü olan, puanların yaklaşık yüzde 64'ünü alır.
6. **3+2:** Her oyuncuya 3 dakika verilen ve her hamleden sonra saate 2 saniye eklenen süre kontrolü.
