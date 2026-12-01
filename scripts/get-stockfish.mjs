// Stockfish (WASM) dosyalarını public/engine/ içine kurar.
//   npm run get-stockfish            → hafif tek iş parçacıklı sürüm (önerilen; özel HTTP başlığı gerekmez)
//   npm run get-stockfish -- --full  → tam güçlü tek iş parçacıklı sürüm (~75 MB; daha derin analiz)
//
// Stockfish ve stockfish npm paketi GPL-3.0'dır; uygulama da GPL-3.0-or-later olduğu için uyumludur.
// Betik paketi geçici bir klasöre indirir, uygun .js/.wasm çiftini bulur ve public/engine/manifest.json yazar.
// Uygulama açılışta bu manifest'i okur; yoksa dahili (JS) motora düşer.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'public', 'engine');
const full = process.argv.includes('--full');
const variant = full ? /single/ : /lite-single/;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

const tmp = mkdtempSync(path.join(tmpdir(), 'sf-'));
try {
  console.log('stockfish paketi indiriliyor…');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const init = spawnSync(npm, ['init', '-y'], { cwd: tmp, stdio: 'ignore' });
  const inst = spawnSync(npm, ['install', '--no-audit', '--no-fund', 'stockfish'], { cwd: tmp, stdio: 'inherit' });
  if (init.status !== 0 || inst.status !== 0) throw new Error('npm install stockfish başarısız (ağ erişimi var mı?)');

  const pkg = path.join(tmp, 'node_modules', 'stockfish');
  const files = walk(pkg).filter((f) => !f.endsWith('.map'));
  const wasms = files.filter((f) => f.endsWith('.wasm') && variant.test(path.basename(f)));
  if (wasms.length === 0) throw new Error('Uygun .wasm dosyası paketin içinde bulunamadı.');
  // Aynı adlı .js dosyası ile eşleşen .wasm'ı seç (en yeni/son sürüm adı sona sıralanır).
  const pairs = wasms
    .map((w) => ({ wasm: w, js: w.replace(/\.wasm$/, '.js') }))
    .filter((p) => existsSync(p.js))
    .sort((a, b) => a.js.localeCompare(b.js));
  if (pairs.length === 0) throw new Error('.wasm ile eşleşen .js dosyası bulunamadı.');
  const pick = pairs[pairs.length - 1];

  mkdirSync(target, { recursive: true });
  for (const f of readdirSync(target)) {
    if (/\.(js|wasm)$/.test(f) || f === 'manifest.json') rmSync(path.join(target, f));
  }
  const jsName = path.basename(pick.js);
  const wasmName = path.basename(pick.wasm);
  copyFileSync(pick.js, path.join(target, jsName));
  copyFileSync(pick.wasm, path.join(target, wasmName));
  const license = path.join(pkg, 'LICENSE');
  if (existsSync(license)) copyFileSync(license, path.join(target, 'STOCKFISH-LICENSE.txt'));

  writeFileSync(path.join(target, 'manifest.json'), JSON.stringify({ script: jsName, name: `Stockfish (${full ? 'tam' : 'hafif'})` }, null, 2) + '\n');
  console.log(`✔ ${jsName} + ${wasmName} → public/engine/`);
  console.log('  Şimdi `npm run build` ile derleyin; uygulama Stockfish ile açılacaktır.');
} catch (err) {
  console.error('✘', err instanceof Error ? err.message : err);
  console.error('  Uygulama dahili motorla çalışmaya devam eder. Elle kurulum için public/engine/README.txt dosyasına bakın.');
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
