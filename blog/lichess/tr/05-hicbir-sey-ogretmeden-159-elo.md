BAŞLIK: Hiçbir şey öğretmeden +159 Elo
GİRİŞ: Vezir’e tek bir yeni satranç bilgisi eklemedim. Sadece saatine bakmayı öğrettim. Bu blogdaki en büyük kazanç bir kum saatinden geldi.
KAPAK: blog/kapaklar/05-kum-saati.jpg
ETİKETLER: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ aşağıdan itibaren gövdeye yapıştır

Geçen yazının sonunda bir şey itiraf etmiştim: Vezir'in Lichess'teki son beş kaybının hepsinde kritik hata, saatinde iki dakika civarı süre varken yapılmıştı. Zaman sıkıntısı yoktu. Düşünmek için bolca vakti vardı ve düşünmemişti.

Bir şey daha vardı. Oyunlar bittiğinde Vezir'in saatinde hep süre kalıyordu. Kazandığı oyunlarda da, kaybettiklerinde de. Sanki oyundan sonra bir yere yetişecekmiş gibi.

Bir satranç motoru için kullanılmayan süre, çöpe atılmış derinliktir. Bu yazı o süreyi geri almanın hikâyesi.

## Bir hamleye ne kadar düşünülür?

Her hamlede motor kendine şunu sorar: "Bu hamle için ne kadar süre harcayayım?" Kalan süre 2 dakika, artış 2 saniye, oyun 30. hamlede. Kaç hamle daha oynanacak? Bilmiyorsun. Tahmin ediyorsun.

Vezir'in eski kuralı basitti:

```
süre = kalan / kalan_hamle_tahmini + 0,75 · artış − gecikme
(ama asla kalan sürenin %10'undan fazla değil)
```

Ve bu süre dolduğu anda arama **kesiliyordu**. Tam o anda. Bıçak gibi.

Kâğıt üstünde mantıklı. Sorun, "tam o anda kesmek"te gizliydi.

## Yarım kalan düşünceler

Satranç motorları **yinelemeli derinleştirme** ile düşünür. Önce 1 hamle derinliğe bakar, sonra 2, sonra 3, sonra 10, 15, 20. Her tur bir öncekinin yaklaşık iki ila üç katı sürer. Ve her tur bitince elinde güvenilir bir "en iyi hamle" olur.

Şimdi şunu düşünün: Vezir'in bu hamle için 1 saniyesi var. 17. derinliği 0,6 saniyede bitirdi. 18. derinliğe başladı. 18. derinlik muhtemelen 1,5 saniye sürecek. Saniye doluyor, arama kesiliyor ve 18. derinlikte yapılan 0,4 saniyelik iş **çöpe gidiyor**, çünkü yarım kalan bir turun sonucuna güvenemezsin.

Yani Vezir her hamlede, düşünme süresinin büyük bir kısmını bitiremeyeceği bir işe başlayıp sonra o işi atıyordu. Ve bunu her hamlede yapıyordu. Oyunun sonunda saatte kalan o süre de, hiç kullanılmamış emniyet payıydı.

## Kum saatinde iki çizgi

Bunu düzeltmek için iki sınır var: bir **yumuşak**, bir **sert**.

**Yumuşak sınır** şunu söyler: "Bir tur bittiğinde bu süre geçmişse, yenisine başlama." Bitiremeyeceğin işe başlama. Şimdiye kadarki en iyi hamleyi oyna.

**Sert sınır** şunu söyler: "Ne olursa olsun, bu süreyi aşma." Ama sert sınır yumuşaktan çok daha uzun. Yani yumuşak sınırdan hemen önce başlamış, bitmek üzere olan bir tur, rahatça bitebiliyor.

Vezir'in yeni planı:

```
yumuşak = kalan / kalan_hamle_tahmini + 0,8 · artış − gecikme
sert    = en fazla 2,5 · yumuşak, ve asla kalan sürenin %25'inden fazla değil
```

Kum saatinin camında iki çizgi düşünün. Kum yumuşak çizgiyi geçtiğinde Vezir yeni bir şeye başlamaz. Sert çizgi ise sadece, başlamış ve uzamış bir turu kesmek için orada.

Bu fikir benim değil. Radiance gibi güçlü motorlar saatlerini neredeyse son saniyesine kadar böyle kullanıyor. Ben sadece Vezir'e uyarladım.

## Maç

Kural her zamanki gibi: ölçülmeyen motora girmez.

Mac'imde eski ve yeni süre yönetimini birbirine karşı oynattım. Süre kontrolü kasten kısa: **1 dakika + 0,1 saniye artış.** Süre yönetimi ne kadar önemliyse, o kadar kısa süre kontrolünde o kadar belirgin görünür. Test, "bu değişiklik 0 Elo mu getiriyor, 10 Elo mu?" sorusuyla kurulmuş bir SPRT'ydi; yani mütevazı bir kazanç umuyordum.

140 oyun sonra test kendiliğinden durdu:

| 1+0,1, 140 oyun | |
|---|---|
| Yeni kazandı | 76 |
| Eski kazandı | 16 |
| Beraberlik | 48 |
| Elo farkı | **+159 ± 49** |
| Karar | **KABUL** |

Tek bir yeni satranç fikri yok. Değerlendirme aynı, arama aynı, sinir ağı aynı. Vezir sadece **bitiremeyeceği işe başlamamayı** ve **bitirebileceği işi yarıda bırakmamayı** öğrendi.

Bir şey daha kontrol ettim, çünkü saati daha agresif kullanan bir motorun ilk yapacağı şey süreden kaybetmektir. Süreden kayıp: **sıfır.** Yeni sürüm oyunları saatinde yaklaşık 1,9 saniye kalarak bitiriyor, eski sürüm 3,5 saniye. O 1,6 saniyelik fark, 140 oyunda 159 Elo'ya dönüştü.

## Dürüst olmak gerekirse

1+0,1 çok hızlı bir süre kontrolü. Lichess'teki bot 3+2 oynuyor; orada her hamleye çok daha fazla süre düşüyor ve yarım kalan turların oranı daha küçük. Yani Lichess'teki gerçek kazanç büyük ihtimalle 159'dan az olacak. Ne kadar az olduğunu bot oyunlarından göreceğim ve burada yazacağım.

Ama ders süre kontrolünden bağımsız: **bazen motoru güçlendirmenin yolu ona daha çok şey öğretmek değil, zaten bildiğini kullanmasına izin vermektir.**

## Seri burada bir mola veriyor

Beş levha oldu: Vezir'in doğuşu, ölçek hatası, mezarlık, donan bot ve kum saati. Şu an masada bekleyenler:

- **Üçüncü sinir ağı.** 143 milyon konumluk veri hazır, üçte biri oyun sonu. Zugzwang'da yüzde 76'lık o zayıflık düzelecek mi?
- **Futility ve SEE budaması.** Güçlü motorlarda olup Vezir'de olmayan iki teknik. Mezarlığa mı gidecekler, divana mı?
- **Rust.** Bir gün. Belki.

Hangisi önce sonuçlanırsa, bir sonraki levha onun olacak. Kazansa da kaybetse de.

Vezir açık kaynak: [github.com/Yagiz-Tyl/vezir](https://github.com/Yagiz-Tyl/vezir)
