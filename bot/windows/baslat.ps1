# Vezir — Windows başlatıcısı (tüm *-Baslat.bat dosyaları bunu çağırır).
# Node.js yoksa resmî taşınabilir sürümü bu klasöre indirir, SHA-256 ile doğrular; sistem kurulumu ve yönetici izni gerekmez.
param([string]$Mod = 'bot')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
Set-Location -LiteralPath $PSScriptRoot
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# Pencereye tıklanınca Windows "Seç" (QuickEdit) moduna geçer ve program yazamadığı için donar; bot süreden kaybeder.
# Bu pencere için QuickEdit kapatılır (yazı seçmek için sağ tık > Düzen > İşaretle hâlâ çalışır).
try {
  Add-Type -Namespace Vezir -Name Konsol -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int n);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m);
'@
  $h = [Vezir.Konsol]::GetStdHandle(-10); $m = [uint32]0
  if ([Vezir.Konsol]::GetConsoleMode($h, [ref]$m)) { if ($m -band 0x40) { $m = $m - 0x40 }; [void][Vezir.Konsol]::SetConsoleMode($h, [uint32]($m -bor 0x80)) }
} catch {}

function Bekle([string]$Mesaj) { Write-Host ''; [void](Read-Host $Mesaj) }

$node = $null
$local = Join-Path $PSScriptRoot '.node\node.exe'
if (Test-Path -LiteralPath $local) { $node = $local }
else {
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($cmd) {
    try { $v = & $cmd.Source -p "process.versions.node.split('.')[0]"; if ([int]$v -ge 18) { $node = $cmd.Source } } catch {}
  }
}

# Bulmaca indirme zstd ister (Node 22.15+); eski bir sistem Node.js'i varsa taşınabilir güncel sürüm indirilir
if ($node -and $Mod -eq 'bulmaca' -and $node -ne $local) {
  & $node -e "process.exit(require('zlib').createZstdDecompress ? 0 : 1)"
  if ($LASTEXITCODE -ne 0) { Write-Host 'Bulmaca testi daha yeni bir Node.js istiyor; taşınabilir sürüm bu klasöre indirilecek.'; $node = $null }
}

if (-not $node) {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $base = 'https://nodejs.org/dist/latest-v22.x/'
  Write-Host 'Node.js bulunamadı; resmî taşınabilir sürüm bu klasöre indiriliyor (yaklaşık 30 MB)...'
  try {
    $sums = (Invoke-WebRequest -UseBasicParsing -Uri ($base + 'SHASUMS256.txt')).Content
    if ($sums -is [byte[]]) { $sums = [Text.Encoding]::ASCII.GetString($sums) }
  } catch { Write-Host "nodejs.org'a ulaşılamadı. İnternet bağlantısını kontrol et."; Bekle "Kapatmak için Enter'a bas"; exit 1 }
  $line = ($sums -split "`n") | Where-Object { $_ -match "^[0-9a-f]{64}\s+node-v[0-9.]+-win-$arch\.zip\s*$" } | Select-Object -First 1
  if (-not $line) { Write-Host 'Uygun Node.js dosyası bulunamadı.'; Bekle "Kapatmak için Enter'a bas"; exit 1 }
  $parts = $line.Trim() -split '\s+'
  $sum = $parts[0]; $file = $parts[1]
  $zip = Join-Path $PSScriptRoot '.node-indirme.zip'
  $tmp = Join-Path $PSScriptRoot '.node-acilis'
  try { Invoke-WebRequest -UseBasicParsing -Uri ($base + $file) -OutFile $zip }
  catch { Write-Host 'İndirme başarısız.'; Bekle "Kapatmak için Enter'a bas"; exit 1 }
  $got = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($got -ne $sum) {
    Remove-Item -LiteralPath $zip -Force
    Write-Host 'Doğrulama başarısız (SHA-256 uyuşmuyor); dosya kullanılmadı.'
    Bekle "Kapatmak için Enter'a bas"; exit 1
  }
  Write-Host "✔ SHA-256 doğrulandı: $file"
  if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
  Expand-Archive -LiteralPath $zip -DestinationPath $tmp
  $inner = Get-ChildItem -LiteralPath $tmp -Directory | Select-Object -First 1
  Move-Item -LiteralPath $inner.FullName -Destination (Join-Path $PSScriptRoot '.node')
  Remove-Item -LiteralPath $tmp -Recurse -Force
  Remove-Item -LiteralPath $zip -Force
  $node = $local
}

# Bu pencere açık kaldıkça bilgisayar uyku moduna geçmesin (ekran yine kapanabilir). Pencere kapanınca kendiliğinden kalkar.
try {
  Add-Type -Namespace ChessVision -Name Uyku -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
  [void][ChessVision.Uyku]::SetThreadExecutionState([uint32]2147483649)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
  Write-Host 'Bu pencere açıkken bilgisayar uyku moduna geçmeyecek (ekran kapanabilir).'
} catch { Write-Host 'Uyku engellenemedi; Ayarlar > Sistem > Güç bölümünden uykuyu kapatabilirsin.' }

# Bot + gece testi + veri üretimi aynı anda çalışabilsin diye varsayılan iş parçacığı sayısı 5 (elle --is ile değişir)
$ekle = @()
if (($Mod -eq 'gece' -or $Mod -eq 'veri') -and -not ($args -contains '--is')) { $ekle = @('--is', '5') }
if ($Mod -eq 'gece') {
  & $node gece-test.mjs @ekle @args
  Bekle "Gece testi bitti. Pencereyi kapatmak için Enter'a bas"
} elseif ($Mod -eq 'analiz') {
  if (-not ($args -contains '--is')) { $ekle = @('--is', '2') }
  & $node kayip-analiz.mjs bot-oyunlar.pgn @ekle @args
  Write-Host "Rapor: kayip-analiz.md (Not Defteri ile açılabilir)"
  Bekle "Analiz bitti. Pencereyi kapatmak için Enter'a bas"
} elseif ($Mod -eq 'bulmaca') {
  & $node bulmaca-test.mjs @args
  Bekle "Bulmaca testi bitti. Pencereyi kapatmak için Enter'a bas"
} elseif ($Mod -eq 'topla') {
  & $node analiz-topla.mjs @args
  Bekle "Analiz toplama bitti. Pencereyi kapatmak için Enter'a bas"
} elseif ($Mod -eq 'veri') {
  & $node veri-uret.mjs @ekle @args
  Bekle "Veri üretimi bitti. Pencereyi kapatmak için Enter'a bas"
} else {
  # Üç bot ayarı (i5 11. nesil: 6 çekirdek, 12 iş parçacığı):
  #   bot    → 1 oyun × 4 iş parçacığı: veri üretimi / gece testi da çalışacaksa (Botu-Baslat.bat)
  #   bot2   → 2 oyun × 4 iş parçacığı: çok maç gereken geceler (Botu-Baslat-2-Mac.bat)
  #   bot11  → 1 oyun × 11 iş parçacığı: en güçlü hâl, bilgisayar yalnız bota ayrılınca (Botu-Baslat-11.bat)
  # Ortam değişkeni önceden verilmişse (BOT_MAX_GAMES, BOT_THREADS) o kullanılır.
  $oyun = '1'; $is = '4'
  if ($Mod -eq 'bot2') { $oyun = '2'; $is = '4' }
  elseif ($Mod -eq 'bot11') { $oyun = '1'; $is = '11' }
  if (-not $env:BOT_MAX_GAMES) { $env:BOT_MAX_GAMES = $oyun }
  if (-not $env:BOT_THREADS) { $env:BOT_THREADS = $is }
  Write-Host "Bot ayarı: aynı anda $($env:BOT_MAX_GAMES) oyun × $($env:BOT_THREADS) iş parçacığı"
  & $node lichess-bot.mjs --setup --auto @args
  Bekle "Bot durdu. Pencereyi kapatmak için Enter'a bas"
}
