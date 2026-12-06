# Vezir — Satranç Koçu

**Cebindeki satranç koçu:** tahtaya bir konum kur ya da oyna; kendi yazdığımız motor en iyi iki hamleyi oklarla gösterir, koç da hamlenin *neden* iyi olduğunu anlatır (12 dil: Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, İtalyanca, Portekizce, Felemenkçe, Lehçe, Rusça, Çince, Japonca). Tamamen çevrimdışı çalışır, hesap ya da sunucu gerekmez.

> *English:* Vezir is an offline chess analysis app with a Turkish-speaking coach, built on a chess engine written from scratch in C and compiled to WebAssembly (NNUE evaluation trained on self-play, Lazy SMP). The same engine plays on Lichess as **[CLAUDE_BOT-1](https://lichess.org/@/CLAUDE_BOT-1)**. GPL-3.0.

## Öne çıkanlar

- **Sıfırdan yazılmış motor (C → WebAssembly):** bitboard + sihirli bitboard hamle üretimi, PVS/aspirasyon, null move, LMR/LMP, SEE, geçmiş sezgileri, transpozisyon tablosu. Libc'siz WebAssembly olarak tarayıcıda ve Node'da, gcc ile yerel olarak derlenir. Doğruluk perft ile birebir.
- **NNUE değerlendirme:** (768 → 256) × 2 → 1 ağ, int16 nicemleme, artımlı akümülatör, WASM SIMD çıkarımı. Ağ, motorun kendi kendine oynadığı oyunlardan C ile yazdığımız eğiticiyle eğitildi.
- **Çok çekirdekli arama (Lazy SMP):** WebAssembly'de paylaşımlı bellek, iş parçacığına özel yığın/TLS ve `Atomics.wait/notify` ile; yerelde pthread.
- **Her değişiklik ölçülür:** gece boyunca masaüstünde binlerce oyunluk SPRT testleri. Ölçülemeyen değişiklik motora girmez.
- **Lichess botu:** aynı motor [Lichess](https://lichess.org/@/CLAUDE_BOT-1)'te oynar. Eşzamanlı oyunlar, rakibin süresinde düşünme (ponder), oyun sonu tabloları, usta oyunlarından açılış, Lichess istek kotalarına uyum.
- **12 dilde koç ve arayüz:** kural tabanlı açıklama motoru cihazda, seçilen dilde çalışır (Ayarlar → Dil; varsayılan cihaz dili). Metinler `src/i18n/langs/`, yeni dil eklemek için bir dosya + `src/i18n/index.ts` kaydı yeterli. İsteğe bağlı Claude yorumu hamleyi asla değiştirmez.

### Ölçülen güç adımları

| Adım | Ölçüm | Elo farkı |
|---|---|---|
| JS motoru, 4 geliştirme turu | kendi eski sürümlerine karşı, 100 ms/hamle | ≈ +190 (son üç tur toplamı) |
| Motor C/WebAssembly'ye taşındı | 201 oyun, 100 ms/hamle | **+253 ± 47** |
| NNUE değerlendirme (4,3 M konum) | el yapımı değerlendirmeye karşı, 100 oyun, 50 ms | **+115 ± 55** |
| Lazy SMP, 2 iş parçacığı | tek iş parçacığına karşı, 166 oyun, 60 ms | **+83** (+42 … +127) |
| İkinci NNUE ağı (8 M kendi kendine oyun konumu) | ilk ağa karşı, SPRT, 317 oyun, 150 ms | **+68 ± 29** |

Lichess bot puanı (blitz, JS motoru döneminde): ≈ 2280. Botlar arası puan insan puanıyla birebir karşılaştırılamaz.

```mermaid
flowchart LR
  UI[React PWA<br/>tahta, oklar, koç] --> W[Web Worker]
  W --> E[C motoru → WASM<br/>arama + NNUE]
  BOT[Lichess botu<br/>Node] --> E
  BOT --> TB[(Lichess oyun sonu<br/>tabloları / usta oyunları)]
  GT[Gece testi SPRT] --> E
  DG[Veri üretimi<br/>self-play] --> TR[train.c<br/>NNUE eğitimi] --> E
```

## Hızlı başlangıç

```bash
npm install
npm run build        # dist/ klasörünü üretir
npm run preview      # http://localhost:4173
cengine/build.sh cengine/nets/cv-nnue-1.nnue   # motoru yeniden derler (clang + wasm-ld gerekir)
```

Geliştirirken: `npm run dev` (izleme + yerel sunucu).

## Özellikler

| | |
|---|---|
| Tahta | Dokun-dokun ve sürükle-bırak, yasal hamle noktaları, son hamle ve şah vurgusu, kayma animasyonu, terfi seçici, 3 tema (Arduvaz, Ahşap, Zümrüt), çevirme |
| Kurallar | Rok, geçerken alma, terfi, şah/mat/pat, yetersiz materyal, 50 hamle, üçlü tekrar. Hamle üretimi perft ile doğrulandı |
| Analiz | **Önce karar, sonra oklar:** motor düşünürken ekranda hamle/ok görünmez (yalnızca derinlik ilerlemesi); karar verilince oklar ve koç kartı tek seferde çıkar. Karar deterministiktir (düğüm bütçeli, oyun geçmişi motora verilir): aynı konum aynı hamleyi verir, kararsızlık yok. İnce **Eval Bar**, en iyi hamle oku (zümrüt), 2. hamle oku (altın) |
| Açılış kitabı | ~85 satır, açılış adıyla (İspanyol, Sicilya, Fransız, Vezir Gambiti, Hint savunmaları, İngiliz, Réti…). Her yeni oyun farklı tohumla başlar → her oyun aynı açılışla başlamaz; oyun içinde seçim sabit kalır. Ayarlar'dan kapatılabilir. Kitap satırları motorla çapraz doğrulandı (`tools/bookcheck.ts`) |
| Koç kartı | "En İyi Hamle & Koç Yorumu": SAN hamle, skor, 2 cümlelik açıklama, alternatif, ana hat |
| AI Koça Sor | **Hamleyi asla değiştirmez.** Uygulamanın kendisi koçtur; bu düğme yalnızca aynı hamle için daha uzun, öğretici açıklama verir (beklenen devam, rakibin en iyi cevabı, faz ipuçları, açılış bilgisi). API anahtarı varsa Claude'un kısa yorumu eklenir |
| Bota karşı | Renk, seviye (Kolay, Orta, Zor, Tam güç) ve süre (1+0, 3+2, 5+0, 10+5, süresiz). Satranç saati, süre bitimi (rakipte mat edecek taş yoksa beraberlik), teslim, süresizde geri alma, oyunu "Analizde aç". Bot düşünme süresini kendi saatine göre ayarlar (Lichess botunun süre planı); zayıf seviyeler düğüm sınırı ve kontrollü çok hatlı seçimle oynar (`tools/seviye-maci.ts` ile sıralama doğrulandı) |
| İpucu | İlk basışta oynanacak taş, ikinci basışta hamle ok ve koç açıklamasıyla |
| Günlük bulmaca | Kolay (<1300) / Orta (1300–1899) / Zor (1900+), her seviyede herkese aynı günlük bulmaca, seri sayacı, yanlışta tekrar dene, ipucu, çözümü göster, alıştırma modu. 4980 bulmaca [Lichess açık bulmaca veritabanından](https://database.lichess.org/#puzzles) (CC0), çevrimdışı (`tools/bulmaca-uygulama.ts`) |
| Tahta Düzenle | Taş paleti, silgi, sürükleyerek taşıma, dışarı sürükleyip silme, temizle/başlangıç, hamle sırası ve rok hakları |
| Gelişmiş | FEN yapıştır/kopyala, derinlik ön ayarları (Hızlı/Dengeli/Derin), ses ve titreşim, tema |
| His | Web Audio ile sentezlenmiş sesler (dosya yok), `navigator.vibrate` titreşimi |

## Koç ve API anahtarı

1. **Kural tabanlı koç (varsayılan):** `src/coach/facts.ts` hamleyi doğrulanmış gerçeklere çevirir (alınan taş, bedava mı, mat/şah, rok, gelişim, merkez, tehdit, çatal, bağlama…); `src/coach/ruleCoach.ts` bunlardan seçili dilde cümle kurar (cümle kalıpları `src/i18n/langs/*.ts`). Hepsi cihazda, anında.
2. **Claude ile yorum (isteğe bağlı):** Ayarlar → AI Koç'a Anthropic API anahtarı gir. Anahtar tarayıcının `localStorage` alanında saklanır ve istek **doğrudan tarayıcıdan** Anthropic'e gider. Çıktı doğrulanır (en çok 3 cümle, markdown yok); hata ya da zaman aşımında kural tabanlı açıklamaya dönülür.

> **Güvenlik:** Tarayıcıya gömülen/girilen bir anahtar o cihazda okunabilir. Kendi kullanımın için sorun değil; **herkese açık yayında** anahtarı istemciye koyma. Bunun yerine kendi sunucunda küçük bir vekil (proxy) çalıştırıp `src/coach/llmCoach.ts` içindeki istek adresini ona çevir; anahtar yalnızca sunucuda kalsın ve kullanıcı başına kota uygula. Bu LLM yolu geliştirme ortamında ağ ve anahtar olmadığı için **canlı denenmedi**: istem şablonu ve çıktı doğrulaması birim testlerle kapsandı, ama gerçek HTTP isteği hiç gönderilmedi.

## Telefona kurulum (PWA)

HTTPS ile yayınla (ör. Netlify, Cloudflare Pages, GitHub Pages ya da kendi sunucun; `dist/` klasörü statik sitedir). Ardından:

- **Android (Chrome):** Menü → *Uygulamayı yükle*.
- **iOS (Safari):** Paylaş → *Ana Ekrana Ekle*.

Service worker ilk açılıştan sonra tüm dosyaları önbelleğe alır; uygulama uçak modunda da açılır. (Stockfish `.wasm` dosyası da önbelleğe alınır.)

## Mağaza paketi (Capacitor)

Uygulama saf web olduğu için [Capacitor](https://capacitorjs.com) ile sarılır:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap init "Vezir" com.example.vezir --web-dir=dist
npm run build
npx cap add android && npx cap add ios
npx cap sync
npx cap open android   # Android Studio  (iOS için: npx cap open ios, Xcode gerekir)
```

`capacitor.config.ts` içinde `server: { androidScheme: 'https' }` kullan; böylece Web Worker ve WASM güvenli bağlamda çalışır. Bu adımlar **bu ortamda çalıştırılıp doğrulanmadı** (Android SDK/Xcode yok). İkonlar `public/icons/` içindedir (`npm run icons` yeniden üretir).

## Proje yapısı

```
cengine/      C motoru: engine.c, search.h (arama, Lazy SMP), nnue.h, hce.h, train.c, datagen.c, texel.c, build*.sh
bot/          Lichess botu (lichess-bot.ts, online-data.ts), sahte sunucu testleri, Windows paketi
tools/        gece SPRT testi, veri üretimi, kayıp oyun analizi, Windows paketleyici
src/
  chess/      0x88 tahta, FEN, yasal hamle üretimi, Zobrist, SAN/UCI, perft
  engine/     motor worker'ı (C/WASM, yoksa JS), UCI adaptörü (isteğe bağlı Stockfish), motor yöneticisi
  coach/      gerçek çıkarımı (facts), kural tabanlı açıklama, isteğe bağlı LLM
  state/      oyun durumu (taş kimlikleri, geri alma), ayarlar, analiz kancası
  audio/      Web Audio sesleri, titreşim
  ui/         Board, EvalBar, CoachCard, Controls, ayar paneli, düzenleyici
  styles/     tasarım sistemi (CSS değişkenleri)
scripts/      build, sunucu, get-stockfish, ikon üretimi
tests/        birim testleri (kurallar, motor, koç, oyun, UCI adaptörü)
e2e/          gerçek Chromium ile uçtan uca testler
```

## Testler

```bash
npm test                # birim testleri: perft, motor (determinizm, tekrar), değerlendirme simetrisi, kitap, koç, oyun durumu, UCI
npx tsx tools/appflow.ts --games 24 --nodes 150000   # uygulama akışı self-play
npx tsx tools/tactics.ts /tmp/appflow/*.json         # kâhin-doğrulamalı taktik seti
npx tsx tools/mirrortest.ts /tmp/appflow/main_0.json # renk simetrisi
tools/bundle-engine.sh src /tmp/cur.mjs && tools/match.sh /tmp/eski.mjs /tmp/cur.mjs test --nodes 15000 --rounds 4  # sürüm maçı
npx tsx tools/texel.ts --every 2 --init params.json oyunlar*.json   # değerlendirme ayarı
npm run build && npm run e2e         # mobil, küçük telefon ve masaüstü görünümünde uçtan uca (Playwright + Chrome)
npm run e2e:modes                    # bota karşı oyun, saat, ipucu ve günlük bulmaca uçtan uca
npx tsx tools/seviye-maci.ts 20 300  # bot seviyeleri birbirine karşı (Kolay < Orta < Zor < Tam)
node e2e/uci.mjs        # sahte UCI motoruyla Stockfish yolu
```

## Motor gücü ve doğrulama (ölçülenler)

Yerleşik motor iki turda geliştirildi.

**1. tur:** PVS + aspirasyon, SEE, null move, LMR/LMP, futility, geçmiş sezgisi, şah kaçışlı sakin arama; yeni değerlendirme (piyon yapısı, geçer piyon, kral güvenliği, mobilite, oyun sonu bilgisi).

**2. tur:** sakin aramada transpozisyon tablosu ve tabloda saklanan statik değer, karşı hamle + devam geçmişi (hamle sıralaması), SEE'ye dayalı budama, daha güçlü LMR, kesin KPK (şah+piyon–şah) tablosu, zıt renkli fil oyun sonu ölçeklemesi ve yeni terimler (bağlı/geri piyon, piyon tehdidi, açık şah dosyası). Değerlendirme parametreleri ~3000 self-play oyunundan çıkarılan 113 bin konumla **Texel yöntemiyle ayarlandı** (`tools/texel.ts`). Ayar, ayrı tutulan doğrulama konumlarında hatayı düşürdü (aşırı uyum kontrolü).

**3. tur:** tehdit terimleri (hafif taş → kale/vezir, kale → vezir, piyonla korunmayan saldırı altındaki taş), güvenli şah çekme kareleri, piyon fırtınası, geçer piyonun arkasındaki kale, kare kuralıyla durdurulamaz geçer piyon, piyon sayısına göre at/kale değeri; kare-başına PST düzeltmeleri gradyanla (Adam) ayarlandı (`tools/psttune.ts`); yakalama geçmişiyle hamle sıralaması. Tüm parametreler ~6000 self-play oyunundan 238 bin konumla yeniden ayarlandı. Denenip **kanıtlanamadığı için eklenmeyenler:** kesme düğümü kısaltması (+4 ± 39), geçmiş budaması (−1 ± 39), daha sıkı ters vadeli budama (+8 ± 39), tembel değerlendirme (yavaşlattı).

**4. tur (hız):** değerlendirme davranışı değişmeden motor saniyede ≈ %25 daha fazla konum inceler: değerlendirme önbelleği, piyon yapısı önbelleği, artımlı taş listesi (hamle üretimi ve değerlendirme 64 kare yerine yalnızca taşları dolaşır), açmaz olamayacak hamlelerde saldırı taramasının atlanması ve şah çekmenin geometrik ön süzmesi. Yeni hızlı yollar perft ile birebir doğrulandı (`tests/fastpath.test.ts`).

Kendi eski sürümlerine karşı ölçümler (kitapsız, çeşitlendirilmiş açılışlar, renkler değişerek):

| Karşılaştırma | Sonuç (G–M–B) | Tahmini Elo farkı |
|---|---|---|
| v2 arama ↔ ilk motor (eşit düğüm) | 66 – 3 – 9 | ≈ +390 |
| v3 değerlendirme ↔ v2 (eşit düğüm) | 61 – 3 – 14 | ≈ +330 |
| **son sürüm ↔ v3 (hamle başına 100 ms, zaman bazlı)** | 112 – 38 – 84 | **≈ +114 ± 47** |
| **3. tur ↔ 2. tur (hamle başına 100 ms, zaman bazlı)** | 109 – 81 – 122 | **≈ +31 ± 39** |
| **4. tur (hız) ↔ 3. tur (hamle başına 100 ms, zaman bazlı)** | 100 – 62 – 150 | **≈ +43 ± 39** |

Not: 3. turdaki değişiklikler eşit düğüm maçlarında toplam ≈ +130 Elo gösterdi; ama zamana dayalı gerçek kazanç ≈ +20–30. Fark, yeni terimlerin motoru %10–20 yavaşlatmasından ve kısa maçlarda kazananı seçmenin iyimserliğinden gelir. Uygulamada önemli olan zamana dayalı sayıdır.

Uygulamada dahili motorun düşünme süresi cihaz hızına göre ayarlanır: açılışta motor hızı bir kez ölçülür ve saklanır. Bütçe "hız × süre" düğüm olarak belirlenir: Hızlı ≈1,5 sn, Dengeli ≈5 sn, Derin ≈20 sn. Aynı cihazda aynı konum yine aynı kararı verir.

Bağımsız denetimler (`tools/`):
- **Kâhinle hamle denetimi:** malzeme tabanlı, tamamen ayrı yazılmış tam genişlik bir "kâhin" oynanan her hamleyi denetledi. Ciddi hata oranı ilk motorda %2,3, v3'te %1,3. İşaretlenenlerin bir kısmı kâhinin kendi ufuk hatası.
- **Taktik seti:** oyunlardan 106 "tek doğru hamleli" taktik konum çıkarıldı. v3 bunların 102'sini 100 bin düğümde buldu.
- **Renk simetrisi:** değerlendirme ve arama renk simetrik (birim testi + aynalanmış konum testi). Bu turda simetri testi yeni bir yuvarlama hatasını yakaladı; düzeltildi.
- **Mat testleri:** bu tur sırasında bir regresyon yakalandı: motor "iki hamlede mat" yerine "üç hamlede mat" bulup aramayı erken kesiyordu. Düzeltme: mat bulununca arama, bulunan mesafenin iki katı kadar derinlik doğrulayana kadar sürer.

**Dürüstlük notu:** bunlar kendi motorumuza ve malzeme kâhinine karşı ölçümlerdir. Gerçek Stockfish hiçbir zaman çalıştırılamadı (ağ yok); gerçek kâhin odur. Yerleşik motor Stockfish'e karşı kaybeder. En iyi hamle kalitesi için `npm run get-stockfish` ile gerçek Stockfish'i kur; uygulama aynı "önce karar, sonra ok" akışıyla onu kullanır.

## C / WebAssembly motoru (cengine/)

Motor 1 Aralık 2026'da C'ye taşındı; aynı kaynak hem yerel (gcc/clang) hem WebAssembly (clang, libc'siz) derlenir.
Rust düşünüldü, fakat bu derleme ortamında Rust'ın WebAssembly/Windows hedefleri indirilemediği için (paket indirme kapalı)
C seçildi; hız açısından eşdeğerdir.

- **Doğruluk:** perft (6 standart konum) birebir; el yapımı değerlendirme JS ile 8.946 konumda birebir aynı
  (`tests/cengine.test.ts`); NNUE artımlı akümülatörü tam yenilemeyle 23.077 konumda aynı; WASM SIMD çıkarımı yerelle aynı.
- **Hız (aynı makine):** JS ≈ 316 bin düğüm/sn, WASM ≈ 908 bin, yerel ≈ 1,5 milyon. Aynı sürede 2 derinlik daha.
- **Güç:** WASM motoru (el yapımı değerlendirme) JS motoruna karşı 100 ms/hamlede +253 ± 47 Elo (201 oyun).
- **Kullanım:** uygulamanın motor worker'ı (`src/engine/builtin.worker.ts`) ve Lichess botu WASM motorunu kullanır;
  WebAssembly yoksa JS motoruna düşer. Bot için `BOT_JS_ENGINE=1` eski motoru seçer.
- **Derleme:** `cengine/build.sh [ağ.nnue]` → `cengine/dist/cv-engine.mjs` (WASM + isteğe bağlı ağ gömülü, ~80 KB / ~600 KB).
  Yerel araçlar: `cli.c` (perft/bench/search/evalfile), `datagen.c` (veri), `train.c` (NNUE eğitimi).
- **NNUE (etkin):** (768 → 256) × 2 → CReLU → 1, int16 nicemleme (QA 255, QB 64, çıkış ölçeği 154). Veri: sabit düğümlü
  (5000) kendi kendine oyunlar, sessiz konumlar, hedef `0,75·sigmoid(2,6·puan/400) + 0,25·sonuç`, yatay ayna artırımı.
  4,3 milyon konumla eğitilen `nets/cv-nnue-1.nnue` el yapımı değerlendirmeye karşı +115 ± 55 Elo (50 ms, 100 oyun).
  Puan ölçeği (SK = 2,6, Texel K-uyumundan) kritik: ölçek tutarsızken ağlar −70…−142 Elo geride kalıyordu.
  Yeni veri masaüstünde `Veri-Uret-Baslat.bat` ile üretilir; eğitim `SK=2.6 LR=0.003 ./train ağ.nnue 40 0.75 veri*.bin`.
- **Texel (C):** `texel.c` + `params_rt.h` (çalışma zamanı parametreleri; JS ile 8.946 konumda birebir) → `params_texel.h`.
- **Deney anahtarları:** `-DSINGULAR=1`, `-DCORRHIST=1`, `-DHISTPRUNE=1`, `-DRFP_MARGIN=..`, `-DNNUE_SCALE=..`
  (`EXTRA="..." cengine/build-wasm.sh`). Gece testi adayları bunlarla derlenir.

## Lichess botu

`bot/lichess-bot.mjs` uygulamadaki motoru ve açılış kitabını resmî Lichess Bot API ile oynatır (tek dosya, ek paket yok, Node 18+). Jeton yalnızca ortam değişkeninden okunur ve hiçbir yere yazdırılmaz.

1. Hiç oyun oynanmamış bir Lichess hesabı aç ve tarayıcıda o hesapla giriş yap (BOT'a yükseltme yalnızca böyle hesaplarda olur ve **geri alınamaz**).
2. `node bot/lichess-bot.mjs --setup` (Mac'te `bot/Botu-Baslat.command` dosyasına çift tıklamak yeterli). Tarayıcıda Lichess onay sayfası açılır ("Lichess ile giriş", OAuth PKCE, yalnız `bot:play` izni). Onaydan sonra jeton `.lichess-token` dosyasına yalnız sahibin okuyabileceği izinle kaydedilir; ekrana yazdırılmaz.
3. Hesap BOT değilse program, geri alınamaz olduğunu söyleyip `EVET` yazılmasını bekler; yazılmazsa yükseltme yapmaz.
4. İstersen jetonu kendin de verebilirsin: `LICHESS_TOKEN` ortam değişkeni (bot:play izinli kişisel jeton).
5. Çalıştır: `node bot/lichess-bot.mjs` (standart satranç, bullet/blitz/rapid/classical tekliflerini kabul eder; aynı anda 1 oyun, `BOT_MAX_GAMES` ile artırılabilir).
6. Puan kazanmak için başka botlara meydan oku: `node bot/lichess-bot.mjs --challenge <botadı> --minutes 3 --inc 2 --rated`

Botun yetenekleri: Windows paketinde aynı anda 1 oyun ve 4 arama iş parçacığı (`BOT_MAX_GAMES`, `BOT_THREADS`; her oyun ayrı Worker'da), 512 MB hash, rakibin süresinde düşünme (ponder), oyun sonunda Lichess tabloları (≤7 taş), açılışta usta oyunları istatistiği, Lichess 429 kotalarına uyum (bekleme süresine uyar, davet sınırı saatte 30 / günde 180; Lichess bota günde 200 davet ve 100 bot-bot oyunu izin veriyor). Windows için hazır paket: `tools/make-windows-package.sh` (bot, gece testi, veri üretimi, kayıp analizi).

Sonuçlar `bot-oyunlar.jsonl` dosyasına yazılır. Botlar Lichess'te oyun lobisine katılamaz; puan, gelen tekliflerden ve botun gönderdiği tekliflerden oluşur. BOT puanı insan puanıyla birebir karşılaştırılamaz ama motorun gerçek gücünü bağımsız biçimde ölçer.
Test (ağ gerekmez): `npm run bot:test`. Lichess'i taklit eden sahte bir sunucuya karşı tam bir oyun oynatır.

## İsteğe bağlı: Stockfish

Uygulama kendi C/WASM motorumuzla çalışır. İstenirse gerçek Stockfish (WASM) de bağlanabilir (şimdilik rafta):

```bash
npm run get-stockfish            # hafif tek iş parçacıklı sürüm
npm run get-stockfish -- --full  # tam sürüm
npm run build
```

Betik `stockfish` npm paketinden `.js` + `.wasm` çiftini `public/engine/` içine kopyalar; uygulama açılışta bunu bulursa kullanır, yoksa kendi motorumuza döner. UCI adaptörü sahte bir motorla test edildi, gerçek Stockfish ile henüz denenmedi.

## Güvenlik

- **Çevrimdışı ve bağımsız:** hamleleri cihazdaki dahili motor seçer, açıklamaları cihazdaki kural tabanlı koç üretir. İnternet, hesap ya da sunucu gerekmez. Claude yalnızca kullanıcı kendi API anahtarını girerse "AI Koça Sor" metnini akıcılaştırmak için çağrılır ve hamleyi asla değiştirmez.
- **İçerik Güvenlik Politikası (CSP):** `index.html` yalnızca kendi dosyalarımıza ve isteğe bağlı olarak `https://api.anthropic.com` adresine izin verir. Satır içi betik ve yabancı sitelere istek engellenir.
- **Barındırma başlıkları:** `public/_headers` (Netlify / Cloudflare Pages) HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy ve `frame-ancestors` dahil CSP ayarlar. Başka bir servis kullanılırsa aynı başlıklar o servisin ayarına girilmeli; HTTPS zorunlu ve HTTP→HTTPS yönlendirmesi açık olmalı.
- **API anahtarı:** ayarlardan ayrı tutulur. Varsayılan olarak yalnızca oturum boyunca saklanır (`sessionStorage`). "Anahtarı bu cihazda hatırla" açılırsa `localStorage`'a yazılır. "Anahtarı sil" iki yerden de siler. Herkese açık Pro sürümünde anahtar hiç tarayıcıya gelmemeli; kendi vekil sunucumuz (istek sınırı ile) kullanılmalı.
- **Ayar doğrulama:** depodan okunan ayarlar `sanitizeSettings` ile türüne ve izinli değerlerine göre doğrulanır; bozuk veri varsayılana döner.
- **Stockfish:** şimdilik rafta. `npm run get-stockfish` kullanılacaksa önce paket sürümü sabitlenmeli ve kurulum betikleri kapatılmalı (`--ignore-scripts`).

## Bilinen sınırlar (dürüst liste)

- Kendi motorumuz Stockfish seviyesinde değildir (hedef de bu değil); insanlara doğru hamleyi göstermeye yetecek güçtedir. İsteğe bağlı Stockfish yolu gerçek motorla henüz denenmedi.
- Koç açıklamaları kural tabanlıdır: sık görülen temaları doğru söyler ama derin pozisyonel fikirleri (ör. uzun vadeli piyon yapısı planları) kaçırabilir. Cümleler her zaman motorun hamlesine ve doğrulanmış gerçeklere dayanır.
- Fotoğraftan tahta tanıma (tarayıcı) yok; ilk sürümde yalnızca etkileşimli tahta ve FEN var. PGN içe aktarma yok.
- Pro/Freemium (günlük derin analiz sınırı, abonelik) için ürün kararı verildi ama **kodda uygulanmadı**; sınır ve satın alma katmanı eklenmeli (yer: `src/state/` ve `analyze` çağrısı).
- Capacitor/mağaza paketi doğrulanmadı. Safari/iOS'ta `navigator.vibrate` yoktur, titreşim sessizce atlanır.

## Lisans

**GPL-3.0-or-later** — bkz. [LICENSE](LICENSE). Stockfish ve `stockfish` npm paketi de GPL-3.0'dır; birlikte dağıtırken kaynak koduna erişimi (bu depo) ve lisans metinlerini koru. React MIT lisanslıdır.
