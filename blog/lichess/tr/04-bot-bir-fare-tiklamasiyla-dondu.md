BAŞLIK: Bot bir fare tıklamasıyla dondu
GİRİŞ: Vezir tek bir hata yapmadan süreden kaybetti; biri penceresine tıklamıştı. Bir de oyun sonu tablosunu dinlerken çıkan üç sorun.
KAPAK: blog/kapaklar/04-dondu.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Bir satranç motoru yazmak bir şey, onu dünyaya salmak başka bir şey.

Motorun işi basittir: ona bir konum verirsin, sana bir hamle verir. Onu Lichess'te bot olarak oynatmak ise bambaşka bir iş. Sunucuya bağlanacak, davetleri kabul ya da reddedecek, saati takip edecek, bağlantı koparsa geri dönecek, oyun bitince rakibe “iyi oyundu” diyecek. Hepsini de evde masanın altında duran bir Windows bilgisayarda, gece gündüz, ben uyurken yapacak.

Bu bölüm, Vezir'i Lichess'te oynatan programın başından geçenleri anlatıyor.

## Hiç hata vermeden donmak

Bir sabah botun kayıt dosyasına baktım. Oyun gayet normal görünüyordu. Hamle 31, hamle 32, her şey yolunda. Sonra kayıt **kesiliyordu**. Hata yok, uyarı yok. Yarım kalmış bir satır ve ardından hiçbir şey. Lichess'te de oyun bitmişti: Vezir **süreden kaybetmişti**.

Program çökmemişti, pencere açıktı. Çalışıyordu da. Ama hiçbir şey yazmıyor, hiçbir hamle göndermiyordu. Sanki biri zamanı durdurmuştu.

Sebebini bulmam söylemeye utanacağım kadar uzun sürdü. Windows'ta programların yazı yazdığı siyah **konsol**¹ penceresinin **Hızlı Düzenleme** diye bir özelliği var. Pencerenin içine fareyle tıkladığın anda pencere metin seçme moduna geçiyor ve başlığın başına sessizce “Seç” kelimesi ekleniyor. O andan itibaren programın ekrana yazmak istediği her satır bekletiliyor. Program bir satır yazmak istiyor, pencere “dur, kullanıcı bir şey seçiyor” diyor ve program orada donup kalıyor. Biri bir tuşa basana kadar.

Yani biri, büyük ihtimalle ben, bot penceresine bakarken bir yerine tıklamış, sonra başka işe dönmüştü. Vezir de hamlesi hazır, söylemesine izin verilmesini bekleye bekleye süreden kaybetmişti. Kapakta buz kesmiş paşayı görüyorsunuz.

Botu başlatan dosyaya bu özelliği kapatan birkaç satır ekledim. O günden beri pencereye istediğim kadar tıklayabiliyorum.

Motor ne kadar iyi olursa olsun, onu çalıştıran ortam da sistemin parçası. Kayıtlar yalnızca bir şey olduğunda değil, bir şey olmadığında da konuşur. Yarıda kesilen bir kayıt, bir hata mesajı kadar çok şey anlatır.

## Silinen “iyi oyundu”

Oyun bitince Vezir rakibine kısa bir mesaj yazıyordu: iyi oyundu, kodum burada, bir de link.

Sonra mesajların hiç görünmediğini fark ettim. Bot gönderiyor, Lichess “tamam, aldım” diyor, ama sohbette hiçbir şey yok. Uzun bir aramadan sonra öğrendim: Lichess, botların gönderdiği, içinde link olan sohbet mesajlarını **sessizce siliyor**. Reklama karşı alınmış mantıklı bir önlem. Ama sessiz olunca insan önce kendi kodundan şüpheleniyor.

Artık mesajda link yok, yalnızca projenin adı yazıyor. Merak eden bulur.

## Aynı anda iki oyun

Botun ayarı netti: aynı anda tek oyun. Bir gün kayıtlarda iki oyunun aynı anda oynandığını gördüm. İkisi de aynı bilgisayarı paylaşıyor, yarım akılla düşünüyordu.

Olan şuydu: Vezir boşta kalınca bir bota davet gönderiyor, 30 saniyede cevap gelmezse başkasını arıyordu. Ama ilk daveti **geri çekmiyordu**. Arada ikinci bot kabul ediyor, oyun başlıyor; sonra ilki uyanıp o eski davete “evet” diyordu.

Çözüm basitti: cevapsız daveti gerçekten iptal etmek. En sinsi hatalar bazen yapmayı unuttuğun şeylerdir.

## Oyun sonu tablosuyla üç sorun

Tahtada şahlar dâhil yedi ya da daha az taş kaldığında satranç “çözülmüş” bir oyundur. Bu konumların hepsi bilgisayarlarla tek tek hesaplanıp dev bir tabloya yazılmıştır². Lichess'in analiz tahtasında taş sayısı azalınca açılış sekmesinin yerini alan oyun sonu tablosunu görmüşsünüzdür; işte o. Ona bir konum sorarsın, kesin cevabı verir: kazanılır, berabere ya da kaybedilir. Vezir de oyun sonunda düşünmeyi bırakıp bu tabloya soruyor.

Kusursuz bir bilgi kaynağıyla nasıl hata yapılabilir? Ben bunun üç yolunu buldum.

### Birincisi: Beraberliğe razı olmak

Bir oyunda Vezir, kendi değerlendirmesine göre iki piyon önde olduğunu düşünerek oyun sonuna girdi. Taş sayısı tablonun bildiği sınıra inince tabloya sordu. Tablo “beraberlik” dedi.

Tablo haklıydı: iki taraf da doğru oynarsa o konum berabere. Ama işin inceliği o “doğru oynarsa” kısmında. Tabloya göre beraberliği koruyan birçok hamle vardı. Vezir listedeki **ilk** hamleyi oynadı. Sonra yine ilkini. Rakibin önüne hiçbir sorun koymayan, kitaptan çıkmış gibi pasif hamleler. Oyun berabere bitti:

https://lichess.org/id4TBrbY

Bir konumun teoride berabere olması, rakibin onu berabere tutabileceği anlamına gelmez. Hele saati azalmış bir rakip için. Şimdi tablo “beraberlik” dediğinde son sözü motor söylüyor. Tablo yalnızca beraberliği bozup kaybettirecek hamleleri ayıklıyor; Vezir kalanlar arasından kendi aramasıyla en iyisini seçiyor ve rakibe hata yapma fırsatı bırakan hamleleri arıyor.

### İkincisi: Tek hamlelik matı kaçırmak

Başka bir oyunda Vezir'in tek hamlede mat edebileceği bir konum vardı. Tablo her hamle için mata kaç hamle kaldığını da söyler³. Ama mat eden hamlenin kendisi için bu sayıyı boş gönderiyordu; o hamlenin “mat” olduğunu ayrı bir işaretle bildiriyordu. Vezir'in kodu ise o işarete bakmıyordu. Sayısı boş olan hamle sıralamada en sona düştü ve Vezir her seferinde “iki hamlede mat” diyen başka bir hamleyi seçti.

Taşını iki kare arasında gidip getirdi, gidip getirdi. Aynı konum üçüncü kez tahtaya gelince oyun berabere bitti⁴.

Tek hamlede matı kaçırıp üç kez aynı yere dönmek. Bir motorun başına gelebilecek en utanç verici şeylerden biri. Artık mat eden bir hamle varsa, tablo ne derse desin, önce o oynanıyor. Tablo konumlarında aynı konuma geri dönen hamlelerden de kaçınılıyor.

### Üçüncüsü: Tabloyu dinlerken kaçan galibiyet

Bu üçüncüsü henüz bir oyunda başıma gelmedi; kodu incelerken fark ettim. Ama gelseydi, kazanılmış bir oyunu, tabloyu harfiyen dinlediğim için berabere bitirecektim. Bence bu bölümdeki en önemli düzeltme bu.

Tablo bir konum için iki farklı mesafe söyleyebilir. Biri **mata kalan mesafe**: “Doğru oynarsan 30 hamlede mat edersin.” Öbürü **sıfırlamaya kalan mesafe**⁵: “Doğru oynarsan 6 hamle içinde ya bir taş alırsın ya da bir piyon sürersin.”

Bu ikinci sayı kimin umurunda diye düşünebilirsiniz. Mat varken neden taş almaya bakalım?

Çünkü satrançta bir **50 hamle kuralı** var: arka arkaya 50 hamle boyunca kimse taş almaz ve kimse piyon oynamazsa oyun berabere biter. Mata kalan mesafe ise bu kuralı bilmez. Tablo size “60 hamlede mat” diyebilir. O 60 hamlenin içinde hiç taş alınmıyor ve hiç piyon oynanmıyorsa, mat gelmeden oyun kendiliğinden berabere biter.

Bunu yol tarifine benzetiyorum. Navigasyon size en kısa yolu gösterir ama deponuzdaki benzinin yetip yetmeyeceğini bilmez. 50 hamle kuralı benzin deposu; taş almak ya da piyon sürmek benzinliğe uğramak. Yol kısaysa doğrudan gidersiniz. Uzunsa önce benzin alırsınız.

Vezir'e tam olarak bunu öğrettim: **mat, 50 hamle sayacı dolmadan rahatça geliyorsa en kısa matı oyna. Gelmiyorsa önce sayacı sıfırlayan yolu seç:** taşı al, piyonu sür, sayacı baştan başlat, sonra mata devam et. Son hamleye kalmasın diye biraz da pay bıraktım.

Koda dökünce birkaç satırlık bir koşul. Ama Vezir artık kazanılmış bir oyun sonunu, ne kadar uzun sürerse sürsün, sonuna kadar götürebiliyor. Tablo “kazanıyorsun” dediğinde bu artık gerçekten “kazanacaksın” demek.

## Küçük bir düzeltme daha

Bir de insanın kimseye anlatmak istemediği türden bir düzeltme var. Tahtada yalnızca iki şah ve bir at kaldığında Vezir hâlâ “bir at öndeyim” diye seviniyordu. Oysa tek atla mat edilemez. Bu tür konumlar artık doğrudan beraberlik sayılıyor.

## Bugüne kadar

Vezir Lichess'te oynadığı oyunların yarıdan fazlasını kazandı. [Ona meydan okuyabilirsiniz](https://lichess.org/@/CLAUDE_BOT-1). Oyun sırasında sohbete `!eval` yazarsanız konumu nasıl gördüğünü, `!engine` yazarsanız kim olduğunu anlatıyor.

Son kayıplarına tek tek baktım ve bir şey dikkatimi çekti. Son beş kaybın her birinde kritik hata, Vezir'in saatinde **iki dakika civarı** süre varken yapılmıştı. Zaman sıkıntısı yoktu. Bol vakti varken hızlı ve yanlış oynamıştı.

Paşa düşünmesi gereken anda düşünmüyordu. Bir sonraki bölüm tam olarak bunu anlatıyor: Vezir'e saatini kullanmayı öğretmek. Bu serideki en sevdiğim kazancı da o getirdi.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notlar

1. **Konsol:** Programların yazı ile çalıştığı, simgesiz siyah pencere. Vezir'in botu bu pencerede çalışıyor ve yaptığı her şeyi buraya yazıyor.
2. **Oyun sonu tablosu:** Az taşlı bütün konumların kesin sonucunu içeren dev veritabanı. Yedi taşlı tablonun tamamı yaklaşık 18 terabayt. Lichess bunu herkesin sorabileceği bir hizmet olarak açıyor.
3. **Mata kalan mesafe:** İki taraf da en iyi şekilde oynarsa matın kaç hamle sonra geleceği. Tablolarda kısaca DTM olarak geçer. Her konum için bilinmez; bilinmediğinde tablo yalnızca sıfırlamaya kalan mesafeyi verir.
4. **Üçlü tekrar:** Aynı konum, aynı taraf oynayacakken ve rok ile geçerken alma hakları da aynıyken üç kez tahtaya gelirse oyun berabere biter. Lichess bunu kendiliğinden uygular.
5. **Sıfırlamaya kalan mesafe:** En iyi oyunla, 50 hamle sayacını sıfırlayan bir taş alma ya da piyon hamlesinin kaç hamle sonra geleceği. Tablolarda DTZ olarak geçer.
