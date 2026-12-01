Vezir — Satranç Koçu — motor klasörü
====================================

Bu klasör boşsa uygulama, içine gömülü JavaScript motoruyla (alfa-beta, ~orta kulüp seviyesi) çalışır.
Gerçek Stockfish (WASM) için proje kökünden:

    npm run get-stockfish          # hafif sürüm (önerilen)
    npm run get-stockfish -- --full  # tam sürüm (daha büyük indirme)
    npm run build

Betik `stockfish` npm paketinden .js ve .wasm dosyalarını buraya kopyalar ve manifest.json'u yazar:

    { "script": "stockfish-xx-lite-single.js", "name": "Stockfish (hafif)" }

Elle kurulum: kendi stockfish.js/WASM derlemenizi (UCI'yi postMessage ile konuşan bir Web Worker betiği)
ve .wasm dosyasını buraya koyup manifest.json içindeki "script" alanını betiğin dosya adına ayarlayın.

Lisans: Stockfish GPL-3.0'dır. Uygulama da GPL-3.0-or-later olduğundan birlikte dağıtım uyumludur;
dağıtırken bu klasördeki lisans dosyasını ve kaynak koduna erişim bilgisini koruyun.
