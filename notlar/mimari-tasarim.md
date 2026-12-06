# Satranç Asistanı — Mimari Tasarım (v0.1)

## 0. Varsayımlar ve karar noktaları

- **Stack:** Flutter (Dart) — iOS + Android, mobil öncelikli. (Masaüstü/web hedeflenirse Stockfish entegrasyonu değişir: native process / WASM.)
- **Hesaplama %100 Stockfish.** LLM hamle seçmez. LLM kullanılacaksa yalnızca (opsiyonel, Faz 5) motorun verdiği PV/skor verisini insan diline çeviren "koç açıklaması" için kullanılır.
- **Karar 1 — Stack:** Flutter varsayıldı; React Native vb. istenirse §3 ve §4 yeniden yazılır.
- **Karar 2 — Lisans (§6):** Stockfish ve lichess'in `chessground`'u GPL-3.0. Uygulamanın açık kaynak (GPL-3.0) yayınlanması varsayıldı. Kapalı kaynak istenirse mimari değişir.

## 1. Katmanlar (feature-first + clean architecture)

```
presentation  → Widget'lar, ekranlar (sadece state'i okur / olay gönderir)
application   → Controller/Notifier + servisler (iş akışı, debounce, kota kontrolü)
domain        → Saf Dart: entity'ler + soyut arayüzler (ChessEngine, BoardScanner, EntitlementRepository)
data          → Somut uygulamalar (StockfishEngine, RevenueCat, SharedPreferences, TFLite)
```

Kural: `domain` hiçbir pakete bağımlı olmaz (Flutter dahil değil). Motor, tarayıcı ve satın alma **arayüz arkasında** olduğundan test için sahte (fake) uygulamalar yazılır ve sağlayıcı değiştirmek tek dosyalık iştir.

## 2. Klasör yapısı

```
chess_assistant/
├─ pubspec.yaml
├─ analysis_options.yaml
├─ LICENSE                       # GPL-3.0 (bkz. §6)
├─ assets/
│  ├─ l10n/                      # app_tr.arb, app_en.arb
│  └─ sounds/                    # (opsiyonel) hamle sesleri
├─ lib/
│  ├─ main.dart
│  ├─ app.dart                   # MaterialApp.router, tema, l10n
│  ├─ core/
│  │  ├─ constants/              # depth_preset.dart, app_constants.dart
│  │  ├─ theme/                  # app_theme.dart (light/dark), board_palette.dart
│  │  ├─ routing/                # app_router.dart (go_router)
│  │  ├─ utils/                  # throttler.dart, debouncer.dart
│  │  └─ result.dart             # Result<T,E> / hata modeli
│  ├─ features/
│  │  ├─ board/
│  │  │  ├─ domain/              # position_state.dart
│  │  │  ├─ application/         # board_controller.dart (FEN, hamle, flip, reset, undo)
│  │  │  └─ presentation/        # board_screen.dart, interactive_board.dart,
│  │  │                          # arrow_layer.dart, board_toolbar.dart, piece_palette.dart
│  │  ├─ analysis/
│  │  │  ├─ domain/              # chess_engine.dart (abstract), analysis_line.dart,
│  │  │  │                       # engine_score.dart, analysis_budget.dart, analysis_snapshot.dart
│  │  │  ├─ data/                # stockfish_engine.dart, uci_parser.dart, engine_config.dart,
│  │  │  │                       # nnue_manager.dart (opsiyonel güçlü ağ indirme)
│  │  │  ├─ application/         # analysis_controller.dart (debounce, iptal, kota)
│  │  │  └─ presentation/        # analysis_panel.dart, eval_bar.dart, line_tile.dart
│  │  ├─ import_export/
│  │  │  ├─ application/         # position_importer.dart (FEN/PGN çözümleme)
│  │  │  └─ presentation/        # paste_button.dart, import_sheet.dart
│  │  ├─ scanner/                # FAZ 2 — opsiyonel
│  │  │  ├─ domain/              # board_scanner.dart (abstract), scan_result.dart
│  │  │  ├─ data/                # tflite_board_scanner.dart (önce stub)
│  │  │  └─ presentation/        # scan_screen.dart, scan_review_screen.dart (manuel düzeltme)
│  │  ├─ coach/                  # FAZ 5
│  │  │  ├─ domain/              # move_explainer.dart (abstract)
│  │  │  ├─ data/                # rule_based_explainer.dart (offline), llm_explainer.dart (online, opsiyonel)
│  │  │  └─ presentation/        # coach_card.dart
│  │  ├─ settings/
│  │  │  ├─ application/         # settings_controller.dart (tema, derinlik, tahta teması)
│  │  │  └─ presentation/        # settings_screen.dart
│  │  └─ paywall/
│  │     ├─ domain/              # entitlement.dart, feature.dart, usage_quota.dart
│  │     ├─ data/                # revenuecat_entitlement_repository.dart, local_quota_store.dart
│  │     ├─ application/         # entitlement_controller.dart, feature_gate.dart, quota_service.dart
│  │     └─ presentation/        # paywall_screen.dart, pro_badge.dart
│  └─ shared/
│     ├─ providers.dart          # tüm Riverpod provider bağlantıları (DI)
│     └─ widgets/
├─ test/
│  ├─ analysis/uci_parser_test.dart       # gerçek Stockfish log satırlarıyla
│  ├─ analysis/analysis_controller_test.dart  # FakeChessEngine ile
│  └─ board/ ...
├─ integration_test/             # gerçek motorla cihaz testi
├─ android/  ios/
└─ docs/
```

## 3. Temel kütüphaneler

| Amaç | Paket | Not |
|---|---|---|
| State / DI | `flutter_riverpod` | `Notifier` tabanlı, kod üretimi olmadan başla |
| Navigasyon | `go_router` | |
| Satranç mantığı | `dartchess` | Yasal hamleler, FEN, PGN, SAN. `chessground` bunu bağımlılık olarak kullanır |
| Tahta UI | `chessground` (lichess) | Sürükle-bırak, tahta editörü, tema/taş setleri, ok/şekil çizimi, terfi seçici. Satranç mantığı içermez |
| Motor | `multistockfish` (öncelikli aday) | lichess yayıncılı, Android+iOS. `StockfishFlavor.light` ~1 MB ağ gömülü → indirmesiz offline. Alternatif: `stockfish` (GPL-3.0, FFI) veya `stockfish_flutter_plus` (16 KB sayfa uyumu) |
| Satın alma | `purchases_flutter` (RevenueCat) | `EntitlementRepository` arkasında; `in_app_purchase` ile değiştirilebilir |
| Ayarlar | `shared_preferences` | |
| Görüntü (Faz 2) | `image_picker`, `camera`, `tflite_flutter`, `image` | Tarayıcı katmanı |
| Çoklu dil | `flutter_localizations`, `intl` | tr + en |
| Test | `flutter_test`, `mocktail`, `integration_test` | |

Motor paketini seçmeden önce doğrulanacaklar: (1) 16 KB sayfa boyutu uyumu (Google Play zorunluluğu), (2) iOS deployment target ≥ 12, (3) bir cihazda `go depth 18` süresi ve ısınma.

## 4. Stockfish entegrasyon mimarisi

### 4.1 Veri akışı

```
BoardScreen ──hamle/FEN──▶ BoardController (dartchess: doğrulama, FEN üretimi)
                                   │ fen
                                   ▼
                       AnalysisController  (debounce ~300 ms, istek-id, kota/FeatureGate)
                                   │ analyze(fen, budget)
                                   ▼
                       ChessEngine  (domain arayüzü)
                                   │
                                   ▼
                       StockfishEngine (data) ── komut kuyruğu / durum makinesi
                                   │ UCI (stdin/stdout)
                                   ▼
                       Stockfish plugin (FFI, kendi native thread'i)
```

Arayüz (domain):

```dart
abstract interface class ChessEngine {
  Future<void> init(EngineConfig config);
  /// Derinlik arttıkça büyüyen anlık görüntüler yayar; bestmove gelince tamamlanır.
  Stream<AnalysisSnapshot> analyze(String fen, AnalysisBudget budget);
  Future<void> stop();
  Future<void> dispose();
}
```

### 4.2 UCI oturumu

```
uci                           → uciok
setoption name MultiPV value 3
setoption name Threads value <clamp(çekirdek/2, 1, 4)>
setoption name Hash value <32–64 MB; düşük RAM'de 16>
isready                       → readyok
ucinewgame                    (yalnızca yeni oyun/sıfırlamada)
position fen <FEN>
go depth <D> movetime <T>     (hangisi önce dolarsa durur)
  ← info depth .. multipv k score cp|mate N nodes .. nps .. pv e2e4 e7e5 ..
  ← bestmove e2e4 ponder e7e5
stop                          (iptal için; bestmove gelene kadar bekle)
```

### 4.3 Kritik tasarım kararları

1. **Seri komut kuyruğu / durum makinesi** (`idle → searching → stopping → idle`). `stop` asenkrondur; eski aramanın `bestmove`'u gelmeden yeni `position/go` gönderilmez. Aksi halde eski pozisyonun sonuçları yeni pozisyona karışır. Her istek bir `requestId` taşır, eski id'li çıktılar atılır.
2. **Skor perspektifi:** UCI skoru *hamle sırası olanın* açısındandır. Değerlendirme çubuğu için Beyaz perspektifine çevir (siyah oynuyorsa cp ve mat işaretini ters çevir). `score mate N` → N hamlede mat (negatifse mat yeme), "M3" olarak göster.
3. **MultiPV birleştirme:** Her `multipv k` için en yüksek derinlikteki son `info` satırını tut. `lowerbound/upperbound` işaretli satırları kesin skor sayma.
4. **Yayın hızı:** UI'a en fazla ~10 Hz akıt (throttle); "anlık" his için her derinlik artışında snapshot ver.
5. **PV doğrulama ve gösterim:** UCI hamlelerini (`e2e4`, `e7e8q`) `dartchess` ile oynatıp SAN'a çevir; geçersiz PV'yi at.
6. **Giriş doğrulama:** Motoru çağırmadan önce FEN'i `dartchess` ile doğrula (yasadışı pozisyon motorda tanımsız davranış/çökme riski). Mat/pat pozisyonlarda motoru hiç çağırma (`bestmove (none)`).
7. **Derinlik ön ayarları** (başlangıç değerleri, cihazda ölçüp ayarlanır):
   - Hızlı: depth 12, ≤ 800 ms
   - Dengeli: depth 18, ≤ 3 s
   - Derin Analiz: depth 26, ≤ 12 s (Pro / günlük sınırlı)
8. **Yaşam döngüsü:** Uygulama arka plana geçince `stop`; kapanışta `quit` + `dispose`. Isınma ve pil için thread sayısını sınırla, `go infinite` kullanma.
9. **Ağ (NNUE) stratejisi:** İlk açılışta gömülü hafif ağ → internetsiz anında çalışır. İsteğe bağlı "Güçlü Motor Paketi" tek seferlik indirilir (onlarca MB), sağlama toplamı doğrulanır, uygulama destek dizinine kaydedilir ve `EvalFile` ile yüklenir. Bu paket Pro özelliği olabilir.
10. **Oklar:** `lines[0].pv.first` → opak, belirgin renk; `lines[1..2]` → aynı renk ailesinde %35–50 opaklık. `chessground` şekilleri (`Arrow`) ile çizilir.

### 4.4 Test stratejisi

- `UciParser`: gerçek Stockfish log satırlarıyla birim test (cp, mate, multipv, bound).
- `AnalysisController`: `FakeChessEngine` ile (iptal, yarış durumu, kota).
- `integration_test`: gerçek motorla başlangıç pozisyonunda 3 hat döndüğünü doğrula.

## 5. Freemium altyapısı

```dart
enum Feature { deepAnalysis, coachExplanation, boardScanner, strongEngine }

abstract interface class EntitlementRepository {
  Stream<Entitlement> watch();        // free | pro
  Future<void> purchase(Package p);
  Future<void> restore();             // Apple için zorunlu
}

class FeatureGate {
  GateResult check(Feature f);        // allowed | quotaLeft(n) | requiresPro
}
```

- Ücretsiz: Hızlı/Dengeli sınırsız; Derin Analiz ve Koç açıklaması günde N kez (`QuotaService`, günlük sayaç).
- Pro: sınırsız derin analiz + koç + tarayıcı + güçlü motor paketi.
- `AnalysisController` derin analiz başlatmadan önce `FeatureGate.check` çağırır; reddedilirse `PaywallScreen` açılır. UI'daki hiçbir widget satın alma SDK'sını doğrudan bilmez.
- Not: Yerel günlük sayaç saat değiştirilerek aşılabilir. Başlangıç için yeterli; sertleştirme sonraya.

## 6. Lisans uyarısı (karar gerektirir)

- Stockfish, GPL-3.0'dır. `stockfish` Flutter paketi ve lichess `chessground` da GPL-3.0'dır.
- Motor uygulamaya aynı süreçte bağlandığı için uygulamanın tamamı fiilen GPL kapsamına girer: kaynak kodu kullanıcılara sunulmalıdır.
- Apple App Store koşulları GPL ile uyumsuz sayılır; uygulama, hak sahiplerinden biri şikâyet ederse mağazadan kaldırılabilir (VLC, GNU Go örnekleri). Pratikte lichess gibi açık kaynak uygulamalar mağazalarda yer alır.
- Seçenekler: (A) uygulamayı GPL-3.0 ile açık kaynak yayınla, Pro'yu hizmet/içerik/kolaylık üzerinden sat (önerilen); (B) kapalı kaynak istiyorsan Stockfish bu mimaride kullanılamaz — farklı motor + lisans araştırması gerekir.
- Bu hukuki tavsiye değildir; yayın öncesi bir avukata danış.

## 7. Yol haritası

| Faz | İçerik |
|---|---|
| 0 | Proje iskeleti, tema (açık/koyu), routing, l10n, Riverpod kurulumu |
| 1 | Etkileşimli tahta (chessground + dartchess), Tahtayı Çevir/Sıfırla, geri al, FEN yapıştır |
| 2 | `ChessEngine` + `StockfishEngine` + `UciParser`, MultiPV=3, oklar, değerlendirme çubuğu, derinlik ayarı |
| 3 | PGN içe aktarma, ayarlar ekranı, tahta temaları, cila |
| 4 | Freemium: FeatureGate, kota, paywall, RevenueCat |
| 5 | Koç açıklaması (kural tabanlı; opsiyonel LLM yalnızca anlatım için) |
| 6 | Board Scanner (tahta tespiti → perspektif düzeltme → 64 kare sınıflandırma → manuel düzeltme ekranı) |
| 7 | Mağaza hazırlığı |

## 8. Mağaza hazırlık kontrol listesi

- Google Play: 16 KB sayfa boyutu uyumu, hedef SDK, AAB + ABI ayrımı (APK boyutu), veri güvenliği formu.
- Apple: abonelik açıklamaları, "Satın alımları geri yükle" düğmesi, kamera izin metni (`NSCameraUsageDescription`), gizlilik beyanı.
- Her iki mağaza: gizlilik politikası, açık kaynak lisansları ekranı + kaynak kod bağlantısı, ikon/ekran görüntüleri, çökme raporlama.
