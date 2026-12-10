# Devir notu (6 Aralık 2026)

Bu dosya, Vezir'i eski Claude projesinden (bilgisayara bağlanamayan, yükseltilmiş proje) **Mac'teki Claude masaüstü uygulamasında açılan yeni projeye** taşımak için yazıldı. Yeni projedeki Claude: önce bunu baştan sona oku, sonra `notlar/` klasörüne bak. Eski uzun sohbetleri yeniden okumaya gerek yok.

## 0. Kullanıcı ve çalışma şekli

- Kullanıcı Yağız. **Gündelik Türkçe** konuş, kısa ve net. Teknik ayrıntıyı ancak sorarsa aç.
- **Doğrudan `main`'e commit/push etmek yerleşik pratik**, sorun yok. Büyük ya da riskli değişikliklerde PR da açılabilir (aşağıda açık iki PR var).
- **Blog sitesinde (docs/) ve yazılarda projenin Claude ile yapıldığı yazmayacak.** (5 Aralık'ta kaldırıldı.)
- Motor kuralı: **her değişiklik maçla ölçülür**, ölçülemeyen değişiklik motora girmez. Son karar SPRT ile.
- Kullanıcı hızlı ilerlemek, uygulamayı yayınlayıp para kazanmak ya da en azından GitHub'da CV için göstermek istiyor.
- Uygulama Claude'a / herhangi bir AI servisine **bağımlı olmamalı**: hamleyi cihazdaki motor seçer, koç yalnız açıklar, hamleyi asla değiştirmez. AI koç ileride ücretli (Pro) olabilir.
- İsim: şimdilik **Vezir**. Satışa başlanınca **Hamlebaz** adına geçiş ve alan adı düşünülüyor (aklında tut).
- Motor C'de; kullanıcı aslında Rust istemişti (ortamda Rust hedefleri indirilemedi). İleride Rust'a geçiş aklında tutulacak.
- Kullanıcının bilgisayarları:
  - **Windows 10 masaüstü (i5 11. nesil):** Lichess botu, gece testleri ve veri üretimi burada çalışır, geceleri açık kalabilir.
  - **Mac (Apple M3):** yerel motor maçları (Cute Chess / BanksiaGUI) için. Yeni proje bu Mac'e bağlanacak.
- Eski projede hesabın "güvenilir cihaz" koruması yüzünden bilgisayara bağlanılamıyordu; taşınmanın sebebi bu.

## 1. Hatırlanması istenen işler (Pazar, 6 Aralık 2026)

Kullanıcı bunları özellikle hatırlatmamı istedi:

1. ~~**Çoklu dil (i18n)**~~ **Bitti (6 Ara):** 12 dil (tr, en, de, fr, es, it, pt, nl, pl, ru, zh, ja), arayüz + kural tabanlı koç + AI koç çıktı dili. Ayrıntı §8.
2. **Günlük bulmaca** özelliği.
3. **Bota karşı oyun + ipucu düğmesi:** mantıklı bir hamle önerip *neden* iyi olduğunu açıklayan.
4. **Uygulamada süre modları** (ör. 3+2, 1+0 bullet). Hızlı modlarda motor daha hızlı cevap vermeli: sabit düşünme süresi yerine süreye duyarlı hamle bütçesi.
5. **Süre kontrolüne göre bot ayarı:** Lichess'te gerçek maçlar 3+2'de kalsın; bullet 1+0 ve diğer modlar Mac'te Cute Chess/Banksia ile test edilip ayarlansın. Bot şu an yalnız 3+2 davet ediyor (`BOT_AUTO_MINUTES` / `BOT_AUTO_INC`).

6 Ara: TM maçı bitti (yeni kazandı), PR #2 main'de, bot kayıtları incelendi (189 oyun, 112G 42M 35B, blitz 2326; son 5 kaybın kritik hatası saatte 116–129 sn varken). Veri: `veri-202612012029-0..4.bin` = 31,0 M konum (%92,9 benzersiz), Windows'ta 5 × 480 MB dosya daha var → Net 3 verisi yeterli. Uygulama özellikleri ve çoklu dil ayrı işlerde yürüyor.

## 2. Açık işler (şu anki durum)

| İş | Durum | Ne yapılacak |
|---|---|---|
| **PR #2** (`claude/project-thread-nc4vxb`): oyun sonu mesajı, aynı anda iki oyun, tablo beraberliğinde pasif oyun | **6 Ara'da main'e birleştirildi** | Yeni Windows paketi bu main'den derlendi (yeni TM dahil), kullanıcının kurması gerekiyor. |
| **PR #1** (`claude/project-thread-khl20u`): blog sitesi `docs/` + ilk yazı (TR + EN) | Açık | Birleştirince GitHub Pages: Settings → Pages → `main` / `/docs` → https://yagiz-tyl.github.io/vezir/ |
| **50 hamle / beraberliğe yakın oyun sonu ölçeklemesi** (`DRAWISH_SCALE`, `RULE50_SCALE`, search.h, varsayılan KAPALI) | Kod PR #2 dalında (3b2259d, d69bbdf). İkisi birlikte 760 oyunda −9 ± 19 Elo; yalnız `RULE50_SCALE` 760 oyunda −4 ± 18 (üstünken beraberlik %22 → %16,5 ama puan kazancı yok) | İkisi de kapalı kalsın. Daha uzun süre kontrolünde yeniden denenebilir. Düşük öncelik. |
| **TM eski vs yeni maçı** | **BİTTİ 6 Ara: yeni +159 ± 49 Elo** (Mac'te, Linux VM içinde UCI, 1+0.1, 140 oyun, +76 −16 =48, SPRT [0,10] KABUL; yeni oyun sonunda ~1,9 sn, eski ~3,5 sn bırakıyor; süreden kayıp yok) | Varsayılan artık `new` (botta `BOT_TM`, UCI'de `TimeManager`). Eskisi: `BOT_TM=old`. Maç aracı: Mac `~/Desktop/Vezir-UCI/tm-maci/` (`uci-match.mjs`, `parca.sh`). |
| **Mac UCI motoru** | GitHub Actions hazır | İndirme: https://github.com/Yagiz-Tyl/vezir/releases/download/mac-uci/Vezir-UCI-Mac.zip (her `cengine/**` push'unda otomatik güncellenir, `.github/workflows/mac-uci.yml`). Runner'da doğrulandı, kullanıcının Mac'inde henüz denenmedi. |
| **BanksiaGUI (Mac)** | Kuruldu (`/Applications/banksiagui-0.58`), `~/Desktop/Vezir-UCI/vezir-uci` çalışıyor | Claude'un Mac bağlantısı Mac içindeki bir Linux VM'dir (arm64, 4 çekirdek, 3,9 GB; GitHub/PyPI erişimi yok; gcc ve node var). Mac ikili dosyası orada çalışmaz; motor VM'de kaynaktan derlenir. VM'de arka plan süreci çağrı bitince ölür: uzun maçlar ~150 sn'lik parçalarla (`parca.sh`, kaldığı yerden devam eder). |
| **Mac gece maçı (rakip motorlar)** | **6 Ara kuruldu.** Paket GitHub Actions ile derlenir (`.github/workflows/gece-maci-mac.yml`, `tools/gece-maci/`), sürüm `gece-maci` → `Gece-Maci-Mac.tar.gz`. Rakipler: Patricia, Radiance, Tofiks, Lynx, Eubos, Weiawaga, Pawn; fastchess gauntlet, 8moves_v3 açılışları, 1+1, 4 oyun paralel, en çok 9 saat | Kurulum (Mac Terminal): `curl -L https://github.com/Yagiz-Tyl/vezir/releases/download/gece-maci/Gece-Maci-Mac.tar.gz \| tar xz -C ~/Desktop && ~/Desktop/Gece-Maci/baslat.sh`. Sonraki geceler `Gece-Maci.command`. Oyunlar `~/Desktop/Gece-Maci/oyunlar/`. **İlk gece (7 Ara, 455 oyun):** havuza −75 ± 35; Eubos/Tofiks/Radiance'a 119G 21M 60B, Lynx/Patricia/Pawn/Weiawaga'ya 3G 200M 63B. Kayıplar orta oyunda, derinlik açığı (22 vs 27–30). Rapor + PGN + 148 kritik konum: `notlar/gece-maclari/2026-12-07/`. |
| **Windows UCI .exe** (`vezir-uci-windows.zip`) | Kullanıcı çalıştığını teyit etmedi | Sor. |
| **Son Windows paketi kuruldu mu?** | Teyit yok | Kurulum: zip'teki `Chess Bot` içeriğini mevcut `Masaüstü\vezir-windows\Chess Bot` klasörünün üstüne kopyala, botu yeniden başlat. |
| **Net 3 / Net 4** | Net 3 (143,6 M konum: `veri-202612012029` net 1 etiketli 31,0 M + `veri-202612051050` net 2 etiketli 112,6 M) 6 Ara'da net 2'ye karşı **+178 ± 53 KABUL**; bot/datagen Net 3'te. **7 Ara: `cengine/nets/cv-nnue-3.nnue` repoda** (SHA-256 78B337A7…), `build-uci.sh` varsayılanı net 3; Mac UCI ve gece maçı paketi net 3 ile yeniden derlendi (7 Ara gece maçı net 2 ile oynanmıştı). **Net 4 eğitimi 7 Ara 19:23 Windows'ta başladı:** `net4-egit.ps1` / `Net4-Egit-Baslat.bat`, veri `veri-202612051050` + `veri-202612062223` (net 3 etiketli 56,7 M) = 169,3 M, SK=2.6 LR=0.003 λ0.75 30 epok; bitince `ag-modul.mjs` ile `motorlar\cv-nnue4.mjs`, kuyruğa `nnue-4` (net 4 vs net 3, SPRT [0,10]) ve gece testi otomatik. | **7 Ara:** nnue-4 elle DURDURULDU (1152 oyun −1,8 ± 14,2, net 3'le eşit; motora girmedi). Gece kuyruğu (Windows, `--is 4`, 22:05 başladı): `see-tam` (`SEE_PRUNE=1`), `fut-7` (`FUT_DEPTH=7 FUT_BASE=80 FUT_MUL=80`), ikisi de `cv-nnue3-ana.mjs`'e (main + net 3) karşı SPRT [0,5]; 512 ağ eğitimi (`net512-egit.ps1`, `train512.exe`, aynı 169,3 M veri) bitince `nnue-512` [0,10] kuyruğa kendiliğinden girer. 512 ağ WASM'de yalnız ~%9 yavaş (1,23 M vs 1,34 M nps). Mac gece maçını net 3 ile tekrarla. Analiz: `notlar/gece-maclari/2026-12-07/gece-analizi-2.md`. |
| **Blog / maskot** | Kapaklar Canva'da hazır, indirilmedi | §6'ya bak. |

**10 Ara güncellemesi:** 512 gizli katmanlı ağ (`cengine/nets/cv-nnue-512.nnue`, SHA-256 b5b670b7…c87549c5, 177,7 M konum, doğrulama 0,00788) net 3'e karşı **+47,8 ± 24,3 KABUL** (373 oyun). Tam SEE de varsayılan. `build.sh` / `build-uci.sh` gizli katman boyunu ağ başlığından okuyor (`-DNNUE_H`), `build-uci.sh` varsayılanı artık 512 ağ. Bot dosyası (SEE + 512 + bekçi): `/mnt/project-files/paket/lichess-bot-see-512.mjs`. Bot paketi derlerken ağı ver: `cengine/build.sh cengine/nets/cv-nnue-512.nnue && npm run bot:build`.

**Akışlı eğitici (10 Ara):** `train.c` artık veriyi belleğe tümden almadan eğitebiliyor (`STREAM=1`, ya da veri 200 M konumu aşınca kendiliğinden). Bellekte yalnız karıştırma tamponu (`BUF_M`, varsayılan 32 M konum ≈ 1 GB) ve doğrulama örneği (`VAL_M`, en çok 4 M) durur; her epokta parçaların sırası karışır, tampona 8 rastgele parça dolar. Bellek modunun çıktısı eskisiyle bayt bayt aynı. 22,7 M konumluk denemede akışlı mod 77 MB (bellek modu 866 MB) kullandı, doğrulama kaybı 0,01030 / 0,01028. Windows exe'leri (THREADS=4, x86-64-v3): `/mnt/project-files/egitici-akisli/train.exe` (H=256) ve `train512.exe` (H=512). Derleme: `x86_64-w64-mingw32-gcc -O3 -march=x86-64-v3 -ffast-math -static -DH=512 -DTHREADS=4 cengine/train.c -o train512.exe -lpthread -lm`.

**İş parçacığı sınırı 12 (10 Ara):** WASM SMP ve UCI derlemeleri `SMP_TD_MAX=12` (önceden WASM'de 4 sabitti, `BOT_THREADS=11` verilse de 4 ile oynuyordu); bot `BOT_THREADS` en çok 12. Windows başlatıcı modları: `bot` (1 oyun × 4), `bot2` (`Botu-Baslat-2-Mac.bat`, 2 oyun × 4), `bot11` (`Botu-Baslat-11.bat`, 1 oyun × 11). Gece testi `eskiIs`/`yeniIs` alanlarıyla aynı SMP motorunun iki iş parçacığı sayısını karşılaştırır (tek oyun aynı anda): kuyruk satırı `is-11-vs-4` (500 ms/hamle, SPRT [0,10]). Paket: `/mnt/project-files/paket/is-parcacigi/`. Hangi bot ayarının açılacağını Yağız genelde Claude'a bırakıyor: veri/test geceleri 4, maç gereken gece 2 × 4, Elo yükseltmek için 11.

**Puan farkına göre contempt (aday, 10 Ara, varsayılan KAPALI):** Stockfihbot (2455?) maçında (1+2) bir piyon öndeyken üç kez tekrar: motor konumu 0 ile +25 arası görüyordu, beraberlik puanı 0 olduğundan tekrarı seçti (hata değil, beraberlik değeri). Bot: `BOT_RATING_CONTEMPT` (100 puan fark başına cp, aday 10 → 163 fark = 16 cp; en çok `BOT_RATING_CONTEMPT_MAX` 30; fark < 50 ise 0). Gece testi taraf başına `eskiMs/yeniMs` ve `eskiContempt/yeniContempt` alanları aldı. Ölçüm (paket `/mnt/project-files/paket/contempt/`): `zayifa-karsi-contempt-0` ile `-20` (yeni 200 ms, eski 100 ms, 3000'er oyun; aynı açılışlar) Elo farkı + `esite-karsi-contempt-20` SPRT [−10, 0] (eşite karşı zarar vermesin). Fark ≥ +5 Elo ve SPRT kabulse bot varsayılanı 10 yapılır.

## 3. Motor çalışma sırası (kullanıcıyla anlaşılan)

1. ~~**Süre yönetimi**~~ — 6 Ara'da KABUL edildi (+159 ± 49 Elo, 1+0.1), varsayılan `new`.
2. ~~**Tam SEE budaması.**~~ — 10 Ara'da KABUL (Yağız): gece testi 4000 oyun +8,9 ± 7,5 Elo (SPRT [0,5] sınırına ulaşmadı, LLR 2,22/2,94, ama kullanıcı kabul etti). `SEE_PRUNE` varsayılanı artık 1 (eski davranış `SEE_PRUNE=0`). fut-7 (−7,3 ± 8,9) büyük ihtimalle RED.
3. **Net 3** (oyun sonu / zugzwang verisi ağırlıklı, 30–50 M konum).
4. **Futility budaması SPRT'si** (ileri futility bizde yok).
5. Sonra: geçer piyon hamlelerinde LMR yok SPRT'si, 50 hamle değerlendirme ölçeklemesi SPRT'si, 512 gizli + SCReLU denemesi (WASM hızı kontrol edilmeli).
6. CCRL'ye başvuru daha sonra, motor güçlenince. Kullanıcının önceliği: önce UCI / yerel maçlar.

Fikirler (yapılmadı): botun WASM yerine yerel exe ile oynaması (yerel 2,27 M nps, WASM 1,5 M); Lichess bot takımlarına katılmak (jetonda `team:write` yok, web sitesinden katılınabilir: lichess-bots, lichess-bot-championships, darkonbot); bot için süre rotasyonu (2+1 / 3+2 / 10+5).

Gece testlerinde **işe yaramayanlar** (tekrar denemeye gerek yok): düzeltme geçmişi (corr-history, −5,6 ± 9,1), geçmiş budaması, tekil uzatma, aspirasyon 15, LMR 1,75 / 2,25, güçlü NMP, aynalı (HM) ağ 4,3 M veriyle (−113), çoklu hamle ponder (hesapta tek hamleden kötü).

## 4. Motor ve ölçüm sonuçları

- Motor: C → WebAssembly (libc'siz, clang + wasm-ld) ve yerel (gcc). Kaynak `cengine/`. Perft birebir.
- C/WASM motoru JS motoruna karşı **+253 ± 47**; NNUE el yapımına karşı **+115 ± 55** (150 ms gece testinde +105,7 ± 39,1 KABUL); Lazy SMP 2 iş parçacığı **+83**.
- **Net 2** (`cengine/nets/cv-nnue-2.nnue`, 8,02 M konum) net 1'e karşı **SPRT KABUL +68 ± 29**, 317 oyun. Bot ve bulmaca testi net 2 kullanıyor.
- Ağ mimarisi: (768×kova → 256) × 2 → CReLU → 1, int16 (QA 255, QB 64). **Eğitimde `SK=2.6` şart** (Texel K uyumu; hedef `sigmoid(2,6·puan/400)`, çıkarımda `NNUE_SCALE=154`). Ayrıntı: `notlar/kararlar-ve-durum.md`.
- Eğitim: `gcc -O3 -march=native -ffast-math cengine/train.c -lpthread -lm -o train` → `SK=2.6 LR=0.003 ./train ag.nnue 30 0.75 veri*.bin`. Aday modül için masaüstündeki `motorlar/cv-nnue.mjs` WASM'ini kullan (`make-module.mjs desk.wasm ag.nnue aday.mjs`).
- **Net 3 planı:** Windows'ta geceleri `Veri-Uret-Baslat.bat` ile veri üret (net 2 etiketli), hedef 30–50 M konum, oyun sonu / zugzwang ağırlıklı. Sonra eğitim → SPRT net 2'ye karşı. Mac M3 eğitim için de iyi bir yer.
- **Bulmaca testi** (5000 Lichess bulmacası, 100 bin düğüm): net 2 **%93,5**, net 1 %92,6. Zayıf temalar: zugzwang %76, vezir oyun sonu ~%78, sessiz hamle ~%80, piyon oyun sonu ~%82. Mat ve çatal ~%97–100.
- Rakiplerle karşılaştırma (eski sürüm, 30 Kas–1 Ara): eubos'a 1,5/11, likeawizard-bot'a 1/6; kayıplar = eşit açılıştan sonra orta oyunda yavaş kayma.
- Lichess: 1 Ara gecesi Stockfish seviye 8'e karşı ilk iki galibiyet; blitz ≈2283.

## 5. Lichess botu

- Hesap **CLAUDE_BOT-1** (BOT hesabı). Windows masaüstünde, klasör `Masaüstü\vezir-windows\Chess Bot`. **Bot aynı anda yalnız bir bilgisayarda çalışmalı.**
- Bağlantı OAuth PKCE, jeton `.lichess-token` dosyasında (git'te değil, asla commit etme; kapsamı yalnız `bot:play`).
- Ayarlar: 1 oyun × 4 iş parçacığı, 512 MB hash, otomatik davet puanlı ve süreler sırayla 3+2 / 5+3 / 3+2 / 2+1 (7 Ara, `BOT_AUTO_TCS`; eşleşme aralığı ±350, `BOT_RATING_WINDOW`), saatte 30 / günde 180 davet sınırı, ponder, oyun sonu tablosu (7 taş, Lichess tablebase), usta oyunlarından açılış, sohbet komutları (!help, !eval, !engine, !github), QuickEdit kapalı (konsola tıklayınca donmasın).
- Günlük `bot-gunluk.txt` (tam günlük), `bot-gecmis.pgn` (başlangıçta son 30 oyun), `bot-oyunlar.jsonl` / `bot-oyunlar.pgn`.
- Lichess sınırları: bota davet 25/dk ve 200/gün; botlar arası günde en çok 100 oyun (gelenler dahil).
- **9 Aralık: takılan oyun bekçisi.** KsQKF1GV'de (NanoZeroOrg, bullet) rakip ilk hamlesini hiç yapmadı, Lichess davetle başlayan oyunu kendisi iptal etmedi; bot ~14 saat o oyunda bekleyip tüm davetleri `later` ile reddetti. Artık: rakip ilk hamlesini 30 sn'de (insan rakipte 60 sn) yapmazsa `/abort`; `opponentGone` gelince `/claim-victory`; rakibin saati + 20 sn dolup haber yoksa zafer isteği + akış yenileme; hiçbiri sonuç vermezse 5 dk sonra oyun bırakılır, yer boşalır (aynı oyunun gameStart'ı yeniden açmaz). Oyun akışında 12 sn (10 Ara, duchessAI süre kaybından sonra; önce 60 sn), olay akışında 60 sn hiç veri gelmezse yeniden bağlanılır; oyun akışı oyun bitene kadar kendi kendine yeniden bağlanır. Ayarlar `BOT_FIRST_MOVE_MS`, `BOT_FLAG_GRACE_MS`, `BOT_STALL_GIVEUP_MS`, `BOT_GAME_IDLE_MS`, `BOT_EVENT_IDLE_MS`. Test: `bot/fake-stall.test.mjs`, `stallAction` birim testi.
- **6 Aralık bulguları (PR #2):** Lichess botların link içeren sohbet mesajlarını sessizce siler (GG mesajı artık "GitHub: Yagiz-Tyl/vezir"); 30 sn cevapsız davet geri çekilmiyordu → iki oyun aynı anda başlıyordu (artık `/api/challenge/{id}/cancel`); tablo "beraberlik" deyince motorsuz ilk hamle oynanıyordu (artık motor seçiyor, yalnız kaybettiren hamleler dışlanıyor); tablo galibiyetinde dtm 50 hamle kuralını aşacaksa dtz.
- 5 Aralık düzeltmeleri (main'de): tek hamlede mat önce oynanır, tablo mat bayrağı, tekrardan kaçınma (`d16103e`); aramada yetersiz materyal beraberlik (`0bdf0b4`).
- Paket derleme: `tools/make-windows-package.sh` (esbuild gerekir). `baslat.ps1` modları: bot, gece, veri, bulmaca, topla (analiz toplama), analiz (kayıp analizi).
- Teşhis için kullanıcıdan `bot-gunluk.txt` iste; günlükte bizim hamle, değerlendirme (dNN cp), TB/ponder kaynağı yazar, yeniden başlatmalarda "olarak bağlanıldı".

## 6. Blog sitesi ve maskot

- Site `docs/` içinde düz HTML/CSS (derleme yok), PR #1'de. TR ana sayfa `docs/index.html`, yazılar `docs/yazilar/`, İngilizce `docs/en/`. İznik paleti (kobalt #1d4fa3, turkuaz, mercan kırmızısı, altın #e0a63c), Playfair Display + Inter. Tofiks'in blogundan ilham, ama onun köpek maskotu ve görünümü kopyalanmayacak.
- İlk yazı: "Satranç motoru nasıl yapılır?" / "How to build a chess engine". Sıradakiler: NNUE geçişi ve ölçek hatası; "tutmayan fikirler".
- Maskot: Osmanlı veziri, kullanıcı **minyatür stilini** seçti. SVG maskot logo/favicon olarak kalıyor. Canva'da hazır kapaklar (kullanıcının indirip yüklemesi gerek): ilk yazı `MAHc3K0j0es`, NNUE yazısı `MAHc3GT6EtA`, "tutmayan fikirler" `MAHc3AjfaRQ`. Diğer taslaklar: sevimli vektör `MAHc3B-AmFw`, yarı mekanik `MAHc3Dtu-OE`.
- **Sitede Claude adı geçmeyecek.**

## 7. Rakip araştırması (özet)

- **Tofiks** (likeawizard-bot): yalnız el yapımı değerlendirme, Texel ayarlı.
- **Eubos**: ~2800 CCRL, büyük veriyle Bullet ile eğitilmiş küçük NNUE, futility budaması var.
- **Radiance** (Zig, GPL): gücü NNUE'den geliyor ((768→512)×2→1 SCReLU, ~6 M kendi kendine oyun); araması bizimkinden basit. TM: sert sınır = min(0,95·kalan, kalan/30 + artış), saatini tam kullanıyor. Geçer piyon hamleleri LMR'de azaltılmıyor. 96. hamleden sonra TT kesmeleri kapalı (50 hamle körlüğüne karşı).
- Ana fark: **eğitim verimiz az**. Net 3 ve daha büyük veri öncelikli.

## 8. Uygulama (PWA)

- React 19 + TypeScript PWA, esbuild ile paketlenir; ileride Capacitor ile mağaza paketi. Lisans GPL-3.0-or-later; Pro kolaylık ve ekstra özelliklerle satılacak.
- Cihazda motor (C/WASM, WASM yoksa JS'e düşer) + kural tabanlı Türkçe koç; tamamen çevrimdışı.
- **Çoklu dil (6 Ara 2026, main'de):** 12 dil: tr, en, de, fr, es, it, pt, nl, pl, ru, zh, ja. Ayarlar → Dil (varsayılan "Otomatik" = cihaz dili, desteklenmiyorsa İngilizce; ayar `lang`). Metinler `src/i18n/langs/<dil>.ts` (arayüz `ui` + koç cümle kalıpları `coach`, taş adları her dilin kendi çekimiyle), kayıt `src/i18n/index.ts`, React bağlamı `src/i18n/react.tsx`. Açılış adları kitapta Türkçe; diğer dillerde uluslararası (İngilizce) ad (`src/i18n/openings.ts`, Lichess de böyle yapıyor). AI koç: Türkçe prompt aynen kalır, diğer dillerde yalnız "Çıktı dili" satırı eklenir (`systemPrompt(lang)`). Yeni dil: bir dosya + `LANGS`/`TABLE` kaydı + `Lang` türü; `tests/i18n.test.ts` yapı, boş metin, Türkçe kalıntı ve 3 cümle sınırını otomatik denetler. Eski sohbette yapılan tr/en/de/fr çalışması hiç GitHub'a gönderilmemişti, bu yüzden sıfırdan yazıldı. Ana dili konuşan biri çevirileri gözden geçirmedi (özellikle pl, ru, zh, ja).
- Derleme notu: tarayıcı paketi `node:*` içe aktarımlarını dışarıda bırakır (`scripts/build.mjs`, `external`); motor modülündeki Node'a özgü SMP yolu yüzünden `npm run build` aksi halde kırılıyordu.
- Koç prompt'u: `notlar/koc-prompt.md`. İlk mimari tasarım (Flutter dönemi, artık güncel değil): `notlar/mimari-tasarim.md`.
- Yol haritası: Faz 1 motor gücü → Faz 2 yayın hazırlığı (barındırma, HTTPS, `npm audit`, gizlilik politikası, telefon testleri, Capacitor/Android) → Faz 3 gelir (abonelik, mağaza satın alma, kendi LLM vekil sunucumuz) → Faz 4 Stockfish'i yeniden değerlendirme, bot için 7/24 sunucu.
- Testler: `npm test` (birim), `npm run typecheck`, `npm run e2e`, `npm run bot:test` (sahte Lichess sunucusu testleri). Derleme: `npm run build`, bot: `npm run bot:build`.

## 9. Git'te olmayan büyük dosyalar

Eski projenin paylaşılan klasöründe duruyorlar, git'e girmiyorlar (`.gitignore`). Kullanıcı ne yapmalı:

| Dosya | Boyut | Ne yap |
|---|---|---|
| `veri-202612012029-0..4.bin` (5 dosya) | ~950 MB toplam | Net 2'nin eğitim verisi (8 M konum). Zaten Windows'ta `veri/` klasöründe olmalı. Orada yoksa eski projeden indir ve sakla; net 3 eğitiminde yeni veriyle birleştirilecek. |
| `bot/vezir-windows.zip` | 4,7 MB | En son Windows bot paketi (PR #2 dalından). Henüz kurulmadıysa indir ve kur. Kodu git'ten yeniden derlenebilir. |
| `bot/vezir-uci-windows.zip` | 0,5 MB | Windows UCI motoru + Cute Chess rehberi. Git'ten yeniden derlenebilir; indirmek isteğe bağlı. |
| `bot-oyunlar.pgn` | 0,46 MB | Botun oyunları; Windows'taki bot klasöründe de var. İsteğe bağlı. |
| `.lichess-token` | — | Yalnız Windows bot klasöründe. Asla git'e ya da sohbete koyma. |

## 10. Yeni ortam notları

- Bulut oturumunda lichess.org'a erişim yoktu (proxy). Mac'e bağlı yeni projede bu değişebilir.
- Windows .exe derlemek için `mingw-w64` gerekir; paket derlemek için esbuild.
- Mac'te `tools/Mac-UCI-Derle.command` yerel derler (Xcode komut satırı araçları gerekir; kullanıcıda yoktu, o yüzden GitHub Actions eklendi).
