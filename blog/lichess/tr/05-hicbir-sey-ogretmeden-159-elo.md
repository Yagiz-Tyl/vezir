BAŞLIK: Satranç bilgisi eklemeden +159 Elo
GİRİŞ: Vezir’e tek bir yeni satranç bilgisi eklemedim. Sadece saatini kullanmayı öğrettim. Kazanç beklediğimin kat kat üstünde çıktı.
KAPAK: blog/kapaklar/05-kum-saati.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Geçen bölümü, son beş kaybın hepsinde kritik hatanın saatte iki dakika varken yapıldığını söyleyerek bitirmiştim.

Oyunlara tekrar bakınca bir şey daha gözüme çarptı. Oyun bittiğinde Vezir'in saatinde hep süre kalıyordu. Kazandığı oyunlarda da, kaybettiklerinde de. Sanki oyundan sonra bir yere yetişecekmiş gibi.

Bir satranç motoru için kullanılmayan süre, çöpe atılmış düşüncedir. Bu bölüm o süreyi geri almanın hikâyesi.

## Bir hamleye ne kadar düşünülür?

Her hamlede motor kendine şunu sorar: “Bu hamleye ne kadar süre ayırayım?” Diyelim saatte iki dakika var, her hamlede saate iki saniye ekleniyor (buna artış¹ deniyor) ve oyun 30. hamlede. Daha kaç hamle oynanacak? Bilinmiyor; tahmin ediliyor.

Vezir'in eski kuralı basitti. Kalan süreyi tahmini kalan hamle sayısına böl, artışın bir kısmını da üstüne koy; bu senin payın. Pay dolduğu anda da düşünmeyi kes. Tam o anda.

Mantıklı görünüyor. Sorun “tam o anda kesmek”te gizliydi.

## Yarım kalan düşünceler

Satranç motorları kademe kademe düşünür². Önce bir hamle ileriye bakar, sonra iki, sonra üç, ve böyle derinleşerek devam eder. Her kademe bir öncekinden iki üç kat uzun sürer. Her kademe bittiğinde elde güvenilir bir “en iyi hamle” olur.

Şimdi şunu düşünün: Vezir'in bu hamle için 1 saniyesi var. Bir kademeyi 0,6 saniyede bitirdi ve bir sonrakine başladı. Bu yeni kademe muhtemelen 1,5 saniye sürecek. Saniye doluyor, düşünme kesiliyor. Vezir yarıda kalan kademenin sonucunu kullanmıyordu; o 0,4 saniye hamle seçimine hiç yansımıyor, **çöpe gidiyordu**.

Yani Vezir neredeyse her hamlede süresinin bir kısmını bitiremeyeceği bir işe harcayıp sonra o işi atıyordu. Oyun sonunda saatte kalan süre de hiç kullanılmamış bir emniyet payıydı.

## Kum saatinde iki çizgi

Çözüm, tek sınır yerine iki sınır: bir **yumuşak**, bir **sert**.

**Yumuşak sınır** şunu der: “Bir kademe bittiğinde bu süre geçmişse yenisine başlama.” Bitiremeyeceğin işe girişme, elindeki en iyi hamleyi oyna.

**Sert sınır** şunu der: “Ne olursa olsun bu süreyi aşma.” Ama sert sınır yumuşak sınırdan epey uzun, iki buçuk katı kadar. Böylece yumuşak sınırdan hemen önce başlamış bir kademe rahatça tamamlanabiliyor. Sert sınır da kalan sürenin dörtte birini hiçbir zaman geçemiyor; Vezir tek bir hamlede saatini tüketemez.

Aynı örneğe dönelim. Yumuşak sınır 1 saniye, sert sınır 2,5 saniye olsun. Vezir bir kademeyi 0,6 saniyede bitirdi. Yumuşak sınır henüz geçmediği için yenisine başlıyor. Yeni kademe 2,1 saniyede bitiyor ve bu kez çöpe gitmiyor: Vezir bir kademe daha derin düşünmüş olarak hamlesini oynuyor. İlk kademe 0,6 yerine 1,1 saniyede bitseydi yumuşak sınır geçmiş olurdu; Vezir yenisine hiç başlamaz, hamlesini hemen oynardı.

Bu arada hamle başına ayrılan temel süreyi de biraz cömertleştirdim. Saatte süre biriktirmenin anlamı yoktu.

Kapaktaki kum saatinin camında bu iki çizgi var. Kum yumuşak çizgiyi geçtiğinde Vezir yeni bir şeye başlamaz. Sert çizgi yalnızca, başlamış ve fazla uzamış bir düşünceyi kesmek için orada.

Şimdi bakınca basit görünüyor. Ama görmek için önce kayıplara, sonra saatte kalan o inatçı süreye bakmak gerekiyordu.

## Maç

Kural her zamanki gibi: ölçülmeyen motora girmez.

Dizüstü bilgisayarımda eski ve yeni süre yönetimini birbirine karşı oynattım. Süre kasten kısa tutuldu: oyuncu başına 1 dakika, her hamlede 0,1 saniye artış. Süre yönetiminin etkisi en çok kısa oyunlarda görünür. Testi mütevazı bir beklentiyle, birkaç Elo'luk bir kazanç umarak kurmuştum.

Üçüncü bölümde, küçük farkları ölçmek için binlerce oyun gerektiğini yazmıştım. Bu sefer fark o kadar büyüktü ki 140 oyun yetti. Test kendiliğinden durdu ve kararını verdi: **kabul**. Yeni sürüm oyunların yarıdan fazlasını kazanmış, eskisi ancak dokuzda birini alabilmişti. Elo farkı **+159**, belirsizliği artı eksi 49.

Değerlendirme aynı, arama aynı, sinir ağı aynı. Vezir yalnızca biraz daha cömert bir süre bütçesi aldı, bitiremeyeceği işe başlamamayı ve bitirebileceği işi yarıda bırakmamayı öğrendi.

Bir şeyi ayrıca kontrol ettim, çünkü saati daha cesur kullanmanın ilk akla gelen riski süreden kaybetmektir. Süreden kayıp: **sıfır.** Yeni sürüm oyunları saatinde yaklaşık 2 saniye kalarak bitiriyor, eskisi 3,5 saniye kalarak.

## 159'u fazla ciddiye almayın

Bir dakikalık oyunlar çok hızlı. Lichess'teki bot 3+2 oynuyor; orada her hamleye çok daha fazla süre düşüyor ve yarıda kalan düşüncelerin payı daha küçük. Erken duran testler de kazancı olduğundan biraz büyük gösterme eğilimindedir. Yani Lichess'teki gerçek kazanç büyük ihtimalle 159'dan az olacak. Ne kadar az olduğunu botun oyunlarından göreceğim ve burada yazacağım.

İkinci bölümde Vezir'in saldırmayı bildiğini ama beklemeyi henüz bilmediğini yazmıştım. Meğer ona ilk sabrı bir satranç fikri değil, bir kum saati öğretecekmiş.

## Seri burada bir mola veriyor

Beş bölüm oldu: Vezir'in doğuşu, unutulan katsayı, mezarlık, donan bot ve kum saati. Sırada bekleyenler:

- **Üçüncü sinir ağı.** Veri hazır, üçte biri oyun sonu. Vezir'in zugzwang zaafı düzelecek mi?
- **Aramada gereksiz dalları kesen yeni fikirler.** Güçlü motorlarda olup Vezir'de olmayan birkaç teknik. Mezarlığa mı gidecekler, divana mı?

Hangisi önce sonuçlanırsa bir sonraki bölüm onun olacak. Bu arada [Vezir'e meydan okuyabilirsiniz](https://lichess.org/@/CLAUDE_BOT-1); belki bir sonraki bölümün oyunu sizinki olur.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)

---

## Notlar

1. **Artış:** Bazı süre kontrollerinde her hamleden sonra oyuncunun saatine eklenen sabit süre. “3+2”, 3 dakika ve her hamlede 2 saniye artış demek.
2. **Kademeli derinleşme:** Motorun önce sığ, sonra giderek daha derin aramalar yapması. Teknik adı “yinelemeli derinleştirme”. Süre ne zaman biterse bitsin, elde son tamamlanan kademenin hamlesi hazır bulunur.
