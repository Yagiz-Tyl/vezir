BAŞLIK: Bot bir fare tıklamasıyla dondu
GİRİŞ: Motor ne kadar iyi olursa olsun, onu çalıştıran dünya da oyunun parçası. Lichess botunun başına gelenler.
KAPAK: blog/kapaklar/04-dondu.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Bir satranç motoru yazmak bir şey, onu dünyaya salmak başka bir şey.

Motor kendi başına sadece bir fonksiyon: konum ver, hamle al. Onu Lichess'te bot olarak oynatmak ise bambaşka bir iş. Sunucuya bağlanacaksın, meydan okumaları kabul ya da reddedeceksin, saati takip edeceksin, bağlantı koparsa geri döneceksin, rakibe "iyi oyundu" diyeceksin. Ve bunların hepsi, evde masanın altında duran bir Windows bilgisayarda, gece gündüz, sen uyurken çalışacak.

Bu yazı motorun değil, o bilgisayarın ve o botun hikâyesi. Yani bir paşanın değil, paşanın divanının çatısı aktığında ne olduğunun hikâyesi.

## Hiçbir hata vermeden ölmek

Bir sabah bot günlüğüne baktım. Oyun gayet normal gidiyordu. Hamle 31, hamle 32, her şey yolunda. Sonra günlük **kesiliyordu**. Hata yok, uyarı yok, çökme mesajı yok. Sadece yarım kalmış bir satır ve sonra hiçbir şey. Lichess'te de oyun bitmişti: Vezir **süreden kaybetmişti**.

Program çökmemişti, çünkü pencere hâlâ açıktı. Program çalışıyordu da, çünkü işlemci kullanıyordu. Ama hiçbir şey yazmıyordu ve hiçbir hamle göndermiyordu. Sanki biri zamanı durdurmuştu.

Sebebi bulmam utanç verici derecede uzun sürdü. Windows konsolunun **Hızlı Düzenleme** (QuickEdit) diye bir özelliği var. Pencerenin içine fareyle tıkladığın anda konsol metin seçme moduna geçiyor. Pencerenin başlığına sessizce "Seç" kelimesi ekleniyor. Ve o andan itibaren programın ekrana yazmaya çalıştığı her satır **bekletiliyor**. Program bir satır yazmak istiyor, konsol "dur, kullanıcı bir şey seçiyor" diyor ve program orada donup kalıyor. Sen bir tuşa basana kadar.

Yani biri (büyük ihtimalle ben) bot penceresine bakarken bir yerine tıklamış, sonra başka işe dönmüştü. Vezir de o andan itibaren elinde hamlesiyle, söylemesine izin verilmeyi bekleyerek süreden kaybetmişti.

Başlatma betiğine Hızlı Düzenleme'yi kapatan birkaç satır ekledim. O günden beri Vezir'in penceresine istediğim kadar tıklayabiliyorum.

Ders: **motor ne kadar iyi olursa olsun, onu çalıştıran ortam da sistemin bir parçası.** Ve günlükler sadece bir şey olduğunda değil, bir şey olmadığında da konuşur. Kesilen bir günlük, bir hata mesajı kadar şey anlatır.

## Silinen "iyi oyundu"

Oyun bitince Vezir rakibine kısa bir mesaj yazıyordu: iyi oyundu, kodum burada, bir link. Kibar bir paşa.

Sonra fark ettim ki mesajlar hiç görünmüyor. Bot gönderiyor, Lichess "tamam" diyor, ama sohbette hiçbir şey yok. Uzun bir aramadan sonra öğrendim: Lichess, **botların içinde link olan sohbet mesajlarını sessizce siliyor.** Muhtemelen spam'e karşı çok mantıklı bir kural. Ama sessiz olunca, insan kendi kodundan şüpheleniyor.

Artık mesaj linksiz: sadece depo adı yazıyor. Merak eden bulur.

## Aynı anda iki oyun

Botun ayarı basitti: aynı anda tek oyun, dört iş parçacığıyla. Bir gün günlükte iki oyunun aynı anda oynandığını gördüm. İkisi de aynı işlemciyi paylaşıyor, ikisi de yarım akılla düşünüyordu.

Olan şuydu: Vezir boşken başka bir bota meydan okuyor. Rakip 30 saniye cevap vermezse Vezir başka bir rakip arıyor. Ama ilk meydan okumayı **geri çekmiyordu**. Arada ikinci rakip kabul ediyor, oyun başlıyor, sonra ilk rakip uyanıp o eski davete "evet" diyor. Sonuç: iki oyun, yarım akıl.

Çözüm tek bir API çağrısı: cevapsız daveti gerçekten iptal etmek. Bazen en sinsi hatalar, yapmayı unuttuğun şeylerdir.

## Tablo "beraberlik" deyince uyuyan paşa

Oyun sonunda tahtada yedi ya da daha az taş kalınca Vezir düşünmeyi bırakıp Lichess'in oyun sonu tablosuna soruyor. Tablo kusursuz: her konum için kesin sonucu biliyor.

Tablo "kazanıyorsun" dediğinde bu harika çalışıyordu. "Beraberlik" dediğinde ise Vezir, beraberliği koruyan **ilk** hamleyi oynuyordu. Hangisi olursa. Sonuç olarak rakibe hiçbir zorluk çıkarmayan, pasif, kitap gibi beraberlik hamleleri.

Satrançta bir konumun teorik olarak berabere olması, rakibin onu berabere tutabileceği anlamına gelmez. Özellikle saati azalmış bir bota karşı. Şimdi tablo beraberlik dediğinde motor seçiyor; sadece kaybettiren hamleler masadan kaldırılıyor. Paşa artık beraberlikte de rakibini yoruyor.

Bir de tersi vardı: tablo "kazanıyorsun, 60 hamlede mat" diyor ama 50 hamle kuralı araya giriyor. Matı en kısa yoldan değil, 50 hamle kuralına takılmadan getiren hamleyi seçmek gerekiyormuş. O da düzeldi.

## Küçük düzeltmeler, büyük utançlar

Bir de, insanın kimseye anlatmak istemediği türden hatalar var. Anlatıyorum:

- **Tek hamlede mat** varken bile her şeyi aramaya bırakıyordum. Artık tek hamlede mat varsa, motor ne düşünürse düşünsün, önce o oynanıyor. Tartışma yok.
- Arama, tahtada sadece iki şah ve bir at kalan konumları hâlâ "bir at öndeyim" diye değerlendirebiliyordu. Yetersiz materyal artık aramada beraberlik.
- Tablo konumlarında tekrardan kaçınma eklendi. Kazanılmış bir oyunu üç kez aynı konuma dönerek beraberliğe kaçırmak paşaya yakışmaz.

## Bugüne kadar

Bunların hepsi düzeldikten sonra 3+2 blitz'de 189 oyun: **112 galibiyet, 42 mağlubiyet, 35 beraberlik.** Blitz puanı 2326 civarında. [Ona meydan okuyabilirsiniz](https://lichess.org/@/CLAUDE_BOT-1). Sohbete `!eval` yazarsanız size konumu nasıl gördüğünü, `!engine` yazarsanız kim olduğunu anlatıyor.

Son kayıplarına tek tek baktım ve bir şey dikkatimi çekti. Son beş kaybın her birinde kritik hata, Vezir'in saatinde **iki dakika civarı** süre varken yapılmıştı. Yani zaman sıkıntısında değil. Bol süresi varken, hızlı ve yanlış.

Paşa düşünmesi gereken anda düşünmüyordu. Bir sonraki yazı tam olarak bu: Vezir'e saatini kullanmayı öğretmek. Bu blogun en büyük Elo kazancı bir satranç fikrinden değil, bir kum saatinden geldi.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
