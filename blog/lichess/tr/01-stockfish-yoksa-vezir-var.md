BAŞLIK: Stockfish’i indiremeyince kendi motorumu yazdım
GİRİŞ: Bir koç uygulaması, internete kapalı bir bilgisayar ve 4.865.609 sayısı. Vezir böyle doğdu.
KAPAK: blog/kapaklar/01-dogus.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Kasımın son haftasında kafamda gayet makul bir plan vardı. Bir satranç koçu uygulaması yapacaktım. Konumu Stockfish analiz edecek, ben de çıkan hamleyi Türkçe, insan diliyle anlatacaktım. "Burada atını oynamalısın, çünkü..." gibi. Motor işini dünyanın en güçlü motoruna bırak, sen anlatmaya odaklan. Akıllıca, değil mi?

Sonra Stockfish'i geliştirme ortamıma indirmeye çalıştım ve olmadı. Çalıştığım ortam dış dünyaya kapalıydı, paket indirmek yasaktı. Birkaç dakika ekrana baktım ve satranç programcılığı tarihindeki belki de en tehlikeli cümleyi kurdum:

> "O zaman motoru kendim yazarım. Ne kadar zor olabilir ki?"

Bu yazı, o cümlenin bedelini ödediğim ilk iki haftanın hikâyesi.

## Vezir kim?

Önce tanıştırayım. Motorun adı **Vezir**.

Satrançta vezir tahtadaki en güçlü taş. Osmanlı'da ise vezir, divanda oturup padişah adına karar veren adam. İkisi de bana uygun geldi: bir satranç motoru da sonuçta her hamlede bir divan kurar. Yüzlerce hamle teklif edilir, her biri tartılır, çoğu reddedilir, biri seçilir.

Benim Vezir'im de böyle bir paşa. Sarığı büyük, kendine güveni sarığından da büyük. Her hamlesinden emin. Haklı olduğu zamanlar da oluyor, bu yazılarda ikisini de göreceksiniz.

## Ne kadar zor olabilir ki? (Spoiler: perft)

Bir satranç motoru kabaca dört şey yapar:

1. Tahtayı bellekte tutar ve yasal hamleleri bulur.
2. Hamleleri, cevapları, cevapların cevaplarını açıp bir ağaç gibi arar.
3. Aramanın durduğu yerde konuma bir puan verir: "Beyaz ne kadar iyi?"
4. Ve bir de, kimsenin anlatmadığı dördüncü iş: yaptığın değişikliğin motoru gerçekten güçlendirip güçlendirmediğini ölçmek.

İlk adım en sıkıcısı gibi duruyor ama en tehlikelisi o. Hamle üreticisinde tek bir hata varsa, mesela geçerken almayı bir köşede unuttuysan ya da rok hakkını bir kale hareketinde silmeyi atladıysan, motorun geri kalanı ne kadar zeki olursa olsun boşuna. Üstelik bu hatayı oyunları izleyerek bulamazsın. Motor bin oyunda bir kez saçma bir şey yapar ve sen bunu "hmm, ilginç bir fikir" sanarsın.

Çözümün adı **perft**. Bir konumdan başlayıp belli bir derinliğe kadar tüm yasal hamle dizilerini sayarsın ve sonucu herkesin bildiği doğru sayıyla karşılaştırırsın:

```
perft(konum, derinlik):
  derinlik 0 ise 1 döndür
  toplam = 0
  her yasal hamle için:
    hamleyi yap
    toplam += perft(konum, derinlik - 1)
    hamleyi geri al
  toplam'ı döndür
```

Başlangıç konumundan 5 yarım hamle sonra tam olarak **4.865.609** farklı oyun vardır. Ne bir eksik ne bir fazla. Bu sayıyı tutturana kadar motorun bir motor değil, rastgele hamle üreten bir şaka olduğunu kabul etmen gerekiyor.

Vezir bugün satranç programcılarının standart kabul ettiği altı test konumunun hepsinde perft sayılarını birebir tutturuyor. Ve bu altı sayı, ileride hayatımı kurtaracaktı. Ama ona geleceğim.

Tahtayı nasıl tuttuğumu da kısaca söyleyeyim, çünkü ilk duyduğumda çok hoşuma gitmişti: **bitboard**. Satranç tahtasında 64 kare var, bilgisayarda bir sayıda 64 bit var. Tesadüf mü? Değil. "Beyaz piyonlar" bir sayı, "siyah atlar" başka bir sayı. Her bit bir kare. "Atım hangi boş karelere gidebilir?" sorusu tek bir VE işlemine dönüşüyor. Fil, kale ve vezir için "sihirli bitboard" denen bir numara var: yoldaki taşların dizilimini özel bir sayıyla çarpıp kaydırınca bir tablo adresi çıkıyor. Adı sihirli, çünkü gerçekten öyle hissettiriyor.

## Vezir nasıl düşünür?

Arama kısmının özü çok eski bir fikir: **minimax**. Ben puanımı en yükseğe çıkaran hamleyi seçerim, rakibim de en düşüğe indireni. Rakibimin aptal olmadığını varsayarım.

Sorun şu ki satranç ağacı korkunç hızla büyür. Her konumda ortalama 30 civarı hamle var. Altı yarım hamle derinlik bile yüz milyonlarca konum demek. Burada devreye **alfa-beta** giriyor ve fikri hayattan tanıdık:

Bir lokantada menüye bakıyorsun. İlk yemeği zaten beğendin. İkinci yemeğin ilk malzemesi "haşlanmış ciğer". Gerisini okumana gerek var mı? Yok. O yemek zaten ilkinden kötü olacak. Alfa-beta da tam olarak bunu yapar: bir hamlenin elindeki seçenekten kötü olduğunu kanıtladığı anda o dalın geri kalanına bakmaz.

Bu numaranın gücü hamle sırasına bağlı. En iyi hamleye önce bakarsan ağacın büyük kısmı hiç açılmaz. O yüzden Vezir'in divanında söz sırası bellidir: önce geçen aramadan hatırlanan hamle konuşur, sonra kârlı taş almalar, sonra başka dallarda işe yaramış "katil" hamleler, en son da geri kalanlar. Divanda da böyle değil midir? Önce kıdemliler konuşur.

Bir de **ufuk etkisi** var. Aramayı tam altıncı hamlede kesersen Vezir rakibin vezirini alıp "bir vezir kazandım!" diye sevinebilir. Oysa bir sonraki hamlede kendi veziri de gidecektir. Ufkun hemen ötesini göremeyen bir paşa. Çözüm **sakin arama**: derinlik bitince yalnız taş almalara bakarak konum "sakinleşene" kadar devam et.

Gerisi bir hızlandırıcılar listesi: yinelemeli derinleştirme, transpozisyon tablosu, boş hamle budaması, LMR... Hepsinin bir yazıyı hak eden hikâyesi var. Bazıları bana Elo kazandırdı, bazıları sadece uykusuz gece.

## JavaScript'ten C'ye: Rust'çılar beni affetsin

İlk motoru JavaScript'le yazdım, çünkü uygulama tarayıcıda çalışıyordu ve en kolay yol buydu. Çalıştı da. Saniyede yaklaşık **316 bin** konum arıyordu. Dört geliştirme turunda kendi eski sürümlerine karşı toplamda yaklaşık **+190 Elo** kazandı. Fena değil.

Ama tavanı çabuk gördüm. Satrançta hız doğrudan güç demek: aynı sürede bir hamle daha derine bakmak, birçok "akıllı" fikrin hepsinden değerlidir.

Rust istiyordum. Gerçekten istiyordum. Modern, hızlı, güvenli, havalı. Ama o internete kapalı ortamda Rust'ın WebAssembly ve Windows hedeflerini indiremedim. Elimde ne vardı? C derleyicisi. Eski, sade, hiçbir şeyi affetmeyen C.

Motoru baştan C'ye taşıdım. Tarayıcıda çalışması için WebAssembly'ye, bilgisayarda çalışması için yerel koda derleniyor. İşte perft burada hayatımı kurtardı: iki motorun aynı konumda aynı derinlikte **birebir aynı sayıda düğüm** araması, taşımanın doğru olduğunun en temiz kanıtıydı. Bir sayı tuttu mu tutmadı mı. Tartışma yok.

Sonuç:

| | Saniyede konum |
|---|---|
| JavaScript | ~316 bin |
| WebAssembly (tarayıcı) | 0,9 – 1,5 milyon |
| Yerel C | 2 milyonun üstü |

Ve C sürümü JavaScript sürümüne karşı 201 oyunda **+137 −12 =52** yaptı. Elo olarak **+253 ± 47**. Tek bir yeni satranç fikri eklemeden, sadece daha hızlı düşünerek.

Rust'a geçme fikri hâlâ aklımda. Bir gün. Belki.

## Vezir sahaya çıkıyor

Kendi bilgisayarında kendine karşı oynayan bir motor, aynanın karşısında boks yapan adam gibidir. Gerçek sınav başka motorlar.

Vezir'e Lichess'te [bir bot hesabı](https://lichess.org/@/CLAUDE_BOT-1) açtım. Windows bilgisayarım gece gündüz açık, Vezir orada oturup başka botlara meydan okuyor. Ve 1 Aralık gecesi, uyumam gereken bir saatte, Lichess'in Stockfish seviye 8 yapay zekâsına karşı ilk galibiyetini aldı. Sonra bir tane daha:

https://lichess.org/vMmhTvZv

https://lichess.org/ypvsUA2T

O gece ekranın önünde bir paşa gibi oturduğumu itiraf etmeliyim.

O zamandan beri Vezir 3+2 blitz'de botlara karşı 189 oyun oynadı: **112 galibiyet, 42 mağlubiyet, 35 beraberlik**. Blitz puanı şu an 2326 civarında. Daha güçlü botlara karşı hâlâ sık kaybediyor ve nasıl kaybettiği çok öğretici. Açılış eşit bitiyor, sonra oyun ortasında konum yavaş yavaş, neredeyse fark edilmeden kayıyor. Bir hata yok, bir sürü küçük yanlış anlama var.

Bunun sebebini bulmak beni sinir ağlarına götürdü.

## Sırada ne var?

Bir sonraki yazıda Vezir'e bir beyin taktım: kendi oyunlarından öğrenen küçük bir sinir ağı, yani NNUE. İlk denemelerim, el yapımı değerlendirmeye **142 Elo'ya kadar** kaybetti. Sebebi o kadar sıkıcı ve o kadar basitti ki bulduğumda yüksek sesle güldüm.

Bu arada, bu yazıları yazmama ilham veren şey Lichess'teki Tofiks motorunun geliştiricisinin blogu oldu. Bir köpeğin satranç oynamasını anlatıyorsa, ben de bir paşanın oynamasını anlatabilirim diye düşündüm.

Vezir açık kaynak, kodu GitHub'da: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

Görüşmek üzere. Vezir Paşa divanı topluyor.
