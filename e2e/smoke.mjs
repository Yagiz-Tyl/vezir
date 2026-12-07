// Uçtan uca duman testi: derlenmiş uygulamayı gerçek Chromium'da açar, tahtayı sürer, ekran görüntüsü alır.
// Çalıştırma: node scripts/build.mjs && node e2e/smoke.mjs   (SHOTS=klasör ile görüntü dizini seçilir)
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startServer } from '../scripts/serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/npm-tools/node_modules/playwright'));
}

const SHOTS = process.env.SHOTS ?? '/tmp/shots';
mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? ' — ' + detail : ''}`);
}

const server = await startServer(new URL('../dist', import.meta.url).pathname, 0);
const base = `http://localhost:${server.port}`;
const CHROME = process.env.CHROME ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--no-first-run', '--disable-component-update', '--disable-default-apps', '--no-default-browser-check'],
});

async function run(label, viewport, touch) {
  console.log(`\n▶ ${label} ${viewport.width}x${viewport.height}`);
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2, locale: 'tr-TR' });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('chess-vision/settings/v1', JSON.stringify({ strength: 'fast' }));
    } catch {}
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(base, { waitUntil: 'networkidle' });
  // Açılış ekranı: önce mod seçilir (üstte uygulama adı yazmaz)
  await page.waitForSelector('[data-testid=home-analysis]');
  check('açılışta mod seçim ekranı gelir', (await page.locator('[data-testid=home-play-btn]').count()) === 1);
  check('üstte uygulama adı/motor yazısı yok', !/Vezir|dahili motor/i.test(await page.locator('.home-top, header').first().innerText().catch(() => '')));
  await page.locator('[data-testid=home-analysis]').click();
  await page.waitForSelector('[data-testid=board]');

  const box = async () => (await page.locator('[data-testid=board]').boundingBox());
  const sqXY = async (name, flipped = false) => {
    const b = await box();
    const file = name.charCodeAt(0) - 97;
    const rank = Number(name[1]) - 1;
    const col = flipped ? 7 - file : file;
    const row = flipped ? rank : 7 - rank;
    return { x: b.x + ((col + 0.5) / 8) * b.width, y: b.y + ((row + 0.5) / 8) * b.height };
  };
  const tap = async (name, flipped = false) => {
    const p = await sqXY(name, flipped);
    if (touch) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  };
  const pieceAt = (sq) => page.locator(`.piece:not(.ghost)[data-sq=${sq}]`).getAttribute('data-piece').catch(() => null);
  const count = () => page.locator('.piece:not(.ghost)').count();

  check('tahta 32 taşla açılır', (await count()) === 32);
  await page.screenshot({ path: `${SHOTS}/${label}-1-acilis.png` });

  // İlk hamleden önce koç yorum yapmaz ("pozisyon dengede" yok), kısa bir davet gösterir
  await page.waitForTimeout(1500);
  check('ilk hamleden önce koç boşta', (await page.locator('.coach.idle').count()) === 1 && (await page.locator('[data-testid=best-san]').count()) === 0);
  check('ilk hamleden önce "dengede" yorumu yok', !/denge/i.test(await page.locator('[data-testid=coach-card]').innerText()));
  await page.screenshot({ path: `${SHOTS}/${label}-2-analiz.png` });

  // Hamle: e2-e4 (dokun-dokun)
  await tap('e2');
  check('seçilince yasal hedefler görünür', (await page.locator('.target-dot').count()) === 2);
  await page.screenshot({ path: `${SHOTS}/${label}-3-secili.png` });
  await tap('e4');
  await page.waitForTimeout(350);
  check('e2-e4 oynanır', (await pieceAt('e4')) === 'wP' && (await pieceAt('e2')) === null);
  await page.waitForSelector('[data-testid=best-san]', { timeout: 15000 });
  await page.waitForTimeout(2600);
  const san2 = await page.locator('[data-testid=best-san]').innerText();
  check('ilk hamleden sonra motor en iyi hamleyi bulur', /^[a-hNBRQKO]/.test(san2), san2);
  const coach1 = await page.locator('[data-testid=coach-text]').innerText();
  check('koç kısa bir cümle yazar', coach1.length > 10 && coach1.length < 260, coach1);
  check('ok çizilir', (await page.locator('.arrow-best').count()) === 1);
  check('açılış kitabı rozeti görünür', (await page.locator('[data-testid=book-badge]').count()) === 1);
  await page.screenshot({ path: `${SHOTS}/${label}-4-e4-sonrasi.png` });
  check('açılış adı gösterilir', ((await page.locator('[data-testid=opening-name]').innerText().catch(() => '')) || '').includes('Açılış:'));

  // Sürükle-bırak: e7-e5
  {
    const a = await sqXY('e7');
    const b = await sqXY('e5');
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
    await page.mouse.move(b.x, b.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(350);
    check('sürükle-bırak e7-e5 çalışır', (await pieceAt('e5')) === 'bP');
  }

  // Hamle listesinde gezinme: 1.e4'e dön (e5 soluk kalır), sonra e5'e ilerle
  {
    await page.locator('[data-testid=movelist] .mv button').first().click();
    await page.waitForTimeout(300);
    const back = (await pieceAt('e7')) === 'bP' && (await page.locator('[data-testid=movelist] .mv.ahead').count()) === 1;
    await page.locator('[data-testid=movelist] .mv button').last().click();
    await page.waitForTimeout(300);
    check('hamle listesinde geri/ileri gidilir', back && (await pieceAt('e5')) === 'bP' && (await page.locator('[data-testid=movelist] .mv.ahead').count()) === 0);
  }

  // Yasadışı hamle reddedilir
  await tap('a1');
  await tap('a5'); // sıra beyazda ama a1 kalesi önünde piyon var → hedef yok
  check('yasadışı hamle oynanmaz', (await pieceAt('a5')) === null);

  // Geri al ×2
  await page.locator('[data-testid=btn-undo]').click();
  await page.locator('[data-testid=btn-undo]').click();
  await page.waitForTimeout(350);
  check('geri alma başlangıca döner', (await pieceAt('e2')) === 'wP' && (await count()) === 32);
  check('başlangıçta geri al devre dışı', await page.locator('[data-testid=btn-undo]').isDisabled());

  // Çevir
  const before = await page.locator('.piece[data-sq=e1]').evaluate((e) => e.style.transform);
  await page.locator('[data-testid=btn-flip]').click();
  await page.waitForTimeout(400);
  const after = await page.locator('.piece[data-sq=e1]').evaluate((e) => e.style.transform);
  check('tahta çevrilir', before !== after);
  await page.screenshot({ path: `${SHOTS}/${label}-5-cevrik.png` });
  await page.locator('[data-testid=btn-flip]').click();

  // Ayarlar + FEN yükleme (mat-in-1 pozisyonu)
  await page.locator('[data-testid=btn-settings]').click();
  await page.waitForSelector('[data-testid=fen-input]');
  await page.screenshot({ path: `${SHOTS}/${label}-6-ayarlar.png` });
  await page.locator('[data-testid=fen-input]').fill('saçma');
  await page.locator('[data-testid=fen-load]').click();
  check('geçersiz FEN hata gösterir', (await page.locator('[data-testid=fen-msg]').innerText()).includes('FEN'));
  await page.locator('[data-testid=fen-input]').fill('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  await page.locator('[data-testid=fen-load]').click();
  await page.waitForTimeout(900);
  check('geçerli FEN yüklenir ve panel kapanır', (await page.locator('[data-testid=fen-input]').count()) === 0 && (await pieceAt('a1')) === 'wR');
  await page.waitForSelector('[data-testid=best-san]', { timeout: 15000 });
  await page.waitForTimeout(2500);
  const mate = await page.locator('[data-testid=best-san]').innerText();
  check('mat-in-1: Ra8# bulunur', mate === 'Ra8#', mate);
  await page.screenshot({ path: `${SHOTS}/${label}-7-mat.png` });

  // Mat oyna → oyun biter
  await tap('a1');
  await tap('a8');
  await page.waitForTimeout(500);
  check('şah mat kartı gösterilir', (await page.locator('.end-title').innerText()) === 'Şah mat');
  await page.screenshot({ path: `${SHOTS}/${label}-8-matbitti.png` });
  await page.locator('[data-testid=btn-undo]').click();

  // Terfi
  await page.locator('[data-testid=btn-settings]').click();
  await page.locator('[data-testid=fen-input]').fill('8/P6k/8/8/8/8/8/4K3 w - - 0 1');
  await page.locator('[data-testid=fen-load]').click();
  await page.waitForTimeout(900);
  await tap('a7');
  await tap('a8');
  await page.waitForSelector('[data-testid=promo]');
  await page.screenshot({ path: `${SHOTS}/${label}-9-terfi.png` });
  await page.locator('[data-testid=promo-q]').click();
  await page.waitForTimeout(350);
  check('terfi vezir olur', (await pieceAt('a8')) === 'wQ');

  // Karar kararlılığı: motor kararını verene kadar hamle/ok yok; karar sonra DEĞİŞMEZ; "Koça Sor" aynı hamleyi korur
  await page.locator('[data-testid=btn-settings]').click();
  await page.locator('[data-testid=fen-input]').fill('r2q1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9');
  await page.locator('[data-testid=fen-load]').click();
  await page.waitForTimeout(450);
  let leaked = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 600) {
    // Sızıntı: motor hâlâ düşünürken (gösterge açıkken) ok veya hamle görünmesi — aynı anda, tek seferde ölçülür
    const leak = await page.evaluate(() => !!document.querySelector('.think.on') &&
      (!!document.querySelector('.arrow-best') || !!document.querySelector('[data-testid=best-san]')));
    if (leak) leaked++;
    await page.waitForTimeout(40);
  }
  await page.waitForSelector('[data-testid=best-san]', { timeout: 20000 });
  check('karar verilmeden ok/hamle gösterilmez', leaked === 0 || (await page.locator('[data-testid=book-badge]').count()) === 1, `sızıntı=${leaked}`);
  const decidedSan = await page.locator('[data-testid=best-san]').innerText();
  const samples = new Set([decidedSan]);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(400);
    samples.add(await page.locator('[data-testid=best-san]').innerText().catch(() => '?'));
  }
  check('karar sonrası hamle değişmez', samples.size === 1, [...samples].join(','));
  const textBefore = await page.locator('[data-testid=coach-text]').innerText();
  await page.locator('[data-testid=btn-ask]').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=btn-ask]')?.disabled, null, { timeout: 30000 });
  const sanAfterAsk = await page.locator('[data-testid=best-san]').innerText();
  const textAfter = await page.locator('[data-testid=coach-text]').innerText();
  check('Koça Sor hamleyi değiştirmez', sanAfterAsk === decidedSan, `${decidedSan} → ${sanAfterAsk}`);
  check('Koça Sor açıklamayı genişletir', textAfter.length > textBefore.length + 40, `${textBefore.length} → ${textAfter.length}`);

  // Her oyun farklı açılış: yeni oyunlarda ilk hamle çeşitlenir
  {
    const firsts = new Set();
    // Başlangıçta koç susar; 1.e4 sonrası önerilen cevap oyundan oyuna çeşitlenir
    for (let i = 0; i < 8; i++) {
      await page.locator('[data-testid=btn-reset]').click();
      await page.waitForTimeout(250);
      if (i === 0) check('yeni oyunda koç ilk hamleyi bekler', (await page.locator('.coach.idle').count()) === 1);
      await tap('e2');
      await tap('e4');
      await page.waitForSelector('[data-testid=best-san]', { timeout: 10000 }).catch(() => {});
      firsts.add(await page.locator('[data-testid=best-san]').innerText({ timeout: 2000 }).catch(() => '?'));
    }
    check('yeni oyunlarda farklı açılış önerilir', firsts.size >= 2, [...firsts].join(','));
  }

  // Tahta düzenle
  await page.locator('[data-testid=btn-edit]').click();
  await page.waitForSelector('[data-testid=editor-panel]');
  await page.locator('[data-testid=edit-clear]').click();
  check('temizle tahtayı boşaltır', (await count()) === 0);
  await page.locator('[data-testid=pal-wK]').click();
  await tap('e1');
  await page.locator('[data-testid=pal-bK]').click();
  await tap('e8');
  await page.locator('[data-testid=pal-wQ]').click();
  await tap('d1');
  await page.locator('[data-testid=pal-bP]').click();
  await tap('a8'); // 8. sıraya piyon konamaz
  check('8. sıraya piyon konamaz', (await page.locator('[data-testid=edit-error]').count()) === 1 && (await count()) === 3);
  await tap('a7');
  check('düzenlemede taşlar yerleşir', (await count()) === 4);
  await page.screenshot({ path: `${SHOTS}/${label}-10-duzenle.png` });
  // taşı sürükleyerek taşı + dışarı sürükleyip sil
  {
    const a = await sqXY('d1');
    const b = await sqXY('d4');
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    check('düzenlemede sürükleyerek taşıma', (await pieceAt('d4')) === 'wQ');
    const bb = await box();
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2, bb.y - 40, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    check('tahta dışına bırakınca taş silinir', (await pieceAt('d4')) === null);
  }
  await page.locator('[data-testid=edit-start]').click();
  check('başlangıç düğmesi 32 taş koyar', (await count()) === 32);
  await page.locator('[data-testid=edit-clear]').click();
  await page.locator('[data-testid=edit-done]').click();
  check('geçersiz düzenleme (şahsız) hata verir', (await page.locator('[data-testid=edit-error]').count()) === 1);
  await page.locator('[data-testid=edit-start]').click();
  await page.locator('[data-testid=edit-done]').click();
  await page.waitForSelector('[data-testid=btn-ask]');
  check('geçerli düzenleme oyuna döner', (await count()) === 32);

  // AI Koça Sor (anahtarsız): derin analiz + kural tabanlı
  await page.locator('[data-testid=btn-ask]').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=btn-ask]')?.disabled, null, { timeout: 30000 });
  const note = await page.locator('.ask-note').innerText().catch(() => '');
  check('AI Koça Sor anahtarsız da tamamlanır', note.includes('anahtar'), note);
  await page.screenshot({ path: `${SHOTS}/${label}-11-koca-sor.png` });

  // Dil: Almancaya geç, arayüz ve koç değişsin; "Otomatik" ile cihaz diline (tr-TR) dön
  {
    const trCoach = await page.locator('[data-testid=coach-text]').innerText();
    await page.locator('[data-testid=btn-settings]').click();
    await page.locator('[data-testid=lang-select]').selectOption('de');
    await page.waitForTimeout(300);
    check('dil seçimi: ayarlar başlığı Almanca', (await page.locator('.sheet-root').getAttribute('aria-label')) === 'Einstellungen');
    check('dil seçimi: <html lang> güncellenir', (await page.evaluate(() => document.documentElement.lang)) === 'de');
    await page.screenshot({ path: `${SHOTS}/${label}-12-dil.png` });
    await page.locator('[data-testid=sheet-close]').click();
    await page.waitForTimeout(400);
    const deCoach = await page.locator('[data-testid=coach-text]').innerText();
    check('dil seçimi: koç yorumu Almanca', deCoach !== trCoach && !/[ığş]/.test(deCoach), deCoach);
    check('dil seçimi: düğmeler Almanca', (await page.locator('[data-testid=btn-undo]').getAttribute('aria-label')) === 'Zug zurücknehmen');
    await page.locator('[data-testid=btn-settings]').click();
    await page.locator('[data-testid=lang-select]').selectOption('auto');
    await page.waitForTimeout(300);
    check('dil seçimi: otomatik = cihaz dili (Türkçe)', (await page.locator('.sheet-root').getAttribute('aria-label')) === 'Ayarlar');
    await page.locator('[data-testid=sheet-close]').click();
    await page.waitForTimeout(400);
  }

  // Taşma / kayma denetimi
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    y: document.documentElement.scrollHeight - window.innerHeight,
  }));
  check('yatay taşma yok', overflow.x <= 1, `x=${overflow.x}`);
  console.log(`  ℹ dikey kaydırma payı: ${overflow.y}px`);

  check('konsol hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

const ONLY = process.env.ONLY; // ör. ONLY=mobil
try {
  if (!ONLY || ONLY === 'mobil') await run('mobil', { width: 390, height: 844 }, true);
  if (!ONLY || ONLY === 'kucuk') await run('kucuk', { width: 360, height: 640 }, true);
  if (!ONLY || ONLY === 'masaustu') await run('masaustu', { width: 1280, height: 800 }, false);
} finally {
  await browser.close();
  server.server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} kontrol geçti`);
process.exit(failed.length ? 1 : 0);
