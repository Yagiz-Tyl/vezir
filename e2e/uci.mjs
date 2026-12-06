// Stockfish (UCI) adaptörünü sahte bir UCI motoruyla sınar: gerçek Stockfish indirmeden
// durum makinesini (başlatma, MultiPV, iptal yarışları, `stop`a yanıt vermeyen motorun yeniden başlatılması) doğrular.
// Çalıştırma: node scripts/build.mjs && node e2e/uci.mjs
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startServer } from '../scripts/serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/npm-tools/node_modules/playwright'));
}

// Sahte motor. Beyaz sırasında normal çalışır; siyah sırasında `stop`u yok sayar ve aramayı 60 sn sürdürür (takılma simülasyonu).
const FAKE = String.raw`
let multipv = 1, timer = null, searching = false, pos = '';
const emit = (l) => postMessage(l);
const side = () => pos.split(' ')[1];
const BEST = { w: ['e2e4', 'd2d4', 'g1f3'], b: ['e7e5', 'c7c5', 'e7e6'] };
function finish() { clearInterval(timer); searching = false; emit('bestmove ' + BEST[side()][0]); }
function search() {
  searching = true;
  const hang = side() === 'b';
  let d = 0;
  timer = setInterval(() => {
    d++;
    for (let i = 1; i <= multipv; i++) {
      emit('info depth ' + d + ' seldepth ' + (d + 2) + ' multipv ' + i + ' score cp ' + (30 - i * 10 + d) + ' nodes ' + d * 1000 + ' nps 100000 time ' + d * 10 + ' pv ' + BEST[side()][i - 1]);
    }
    if (d >= (hang ? 600 : 4)) finish();
  }, hang ? 100 : 120);
}
onmessage = (e) => {
  const cmd = String(e.data);
  if (cmd === 'uci') { emit('id name FakeFish'); emit('uciok'); }
  else if (cmd === 'isready') emit('readyok');
  else if (cmd.startsWith('setoption name MultiPV value')) multipv = Number(cmd.split(' ').pop());
  else if (cmd.startsWith('position fen ')) {
    const [f, m] = cmd.slice(13).split(' moves ');
    pos = f;
    if (m && m.trim().split(' ').length % 2 === 1) pos = pos.replace(/ [wb] /, (x) => (x === ' w ' ? ' b ' : ' w '));
  }
  else if (cmd.startsWith('go')) search();
  else if (cmd === 'stop') { if (searching && side() !== 'b') finish(); }
};
`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? ' — ' + detail : ''}`);
};

const srv = await startServer(new URL('../dist', import.meta.url).pathname, 0);
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined,
  args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--no-first-run'],
});
// Service worker'ı kapat: aksi halde Playwright'ın route() yakalaması worker betiği isteklerini göremez.
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'tr-TR' });
await context.addInitScript(() => {
  try {
    localStorage.setItem('chess-vision/settings/v1', JSON.stringify({ strength: 'fast', book: false }));
  } catch {}
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let spawns = 0;
let breakAfter = Infinity;
await page.route('**/engine/manifest.json', (r) => r.fulfill({ json: { script: 'fake-sf.js', name: 'FakeFish' } }));
await page.route('**/engine/fake-sf.js', (r) => {
  if (r.request().method() !== 'HEAD') spawns++;
  const body = spawns > breakAfter && r.request().method() !== 'HEAD' ? "throw new Error('boom');" : FAKE;
  return r.fulfill({ status: 200, contentType: 'text/javascript', body });
});

await page.goto(`http://localhost:${srv.port}`, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-testid=board]');

const chip = page.locator('[data-testid=engine-chip]');
await page.waitForFunction(() => document.querySelector('[data-testid=engine-chip]')?.textContent?.includes('FakeFish'), null, { timeout: 15000 });
check('UCI motoru seçilir (Stockfish yolu)', (await chip.getAttribute('class')).includes('stockfish'), await chip.innerText());

await page.waitForSelector('[data-testid=best-san]', { timeout: 10000 });
check('en iyi hamle UCI çıktısından gelir', (await page.locator('[data-testid=best-san]').innerText()) === 'e4');
await page.waitForSelector('[data-testid=second-best]', { timeout: 5000 });
check('MultiPV: ikinci hat görünür', (await page.locator('[data-testid=second-best]').innerText()).includes('d4'));
await page.waitForTimeout(800);
check('analiz tamamlanınca düşünme göstergesi söner', (await page.locator('.think.on').count()) === 0);

const box = await page.locator('[data-testid=board]').boundingBox();
const xy = (n) => ({ x: box.x + ((n.charCodeAt(0) - 96.5) / 8) * box.width, y: box.y + ((8 - Number(n[1]) + 0.5) / 8) * box.height });
const tap = (n) => page.mouse.click(xy(n).x, xy(n).y);
const undo = page.locator('[data-testid=btn-undo]');

// Yarış: analiz sürerken hızlıca hamle / geri al / hamle
await tap('d2'); await tap('d4');
await undo.click();
await tap('e2'); await tap('e4');
await undo.click();
await tap('g1'); await tap('f3');
await page.waitForTimeout(500);
check('hızlı hamle/geri al sonrası arayüz tutarlı', (await page.locator('.piece:not(.ghost)[data-sq=f3]').count()) === 1);

// Takılma: siyah sırasında sahte motor `stop`u yok sayar → 500 ms sonra yeniden başlatılmalı
const spawnsBefore = spawns;
await undo.click(); // başlangıç pozisyonuna dön (beyaz sırası)
await tap('e2'); await tap('e4'); // siyah sırası: motor takılır
await page.waitForTimeout(700);
await undo.click(); // stop gönderilir, yanıt gelmez
await page.waitForSelector('[data-testid=best-san]', { timeout: 10000 });
await page.waitForFunction(() => document.querySelector('[data-testid=best-san]')?.textContent === 'e4', null, { timeout: 10000 });
check('takılan motor yeniden başlatılır ve analiz devam eder', spawns > spawnsBefore, `işçi sayısı ${spawnsBefore} → ${spawns}`);

// Yeniden başlatma da başarısız olursa dahili motora geçilmeli
breakAfter = spawns;
await tap('e2'); await tap('e4'); // siyah sırası → sahte motor takılır
await page.waitForTimeout(700);
await undo.click(); // stop yanıtsız → yeniden başlat → betik hata verir → yedek motor
await page.waitForFunction(() => document.querySelector('[data-testid=engine-chip]')?.classList.contains('builtin'), null, { timeout: 15000 });
check('yeniden başlatma başarısızsa dahili motora geçilir', true, await chip.innerText());
await page.waitForSelector('[data-testid=best-san]', { timeout: 15000 });
check('yedek motor analizi sürdürür', (await page.locator('[data-testid=best-san]').innerText()).length > 1);

check('konsol hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
srv.server.close();
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} kontrol geçti`);
process.exit(failed ? 1 : 0);
