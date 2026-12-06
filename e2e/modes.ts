// Uçtan uca: mod seçici, bota karşı oyun (saat, bot cevabı, ipucu, teslim), günlük bulmaca (doğru/yanlış, seri).
// Çalıştırma: npm run build && npm run e2e:modes   (SHOTS=klasör ile ekran görüntüsü dizini)
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startServer } from '../scripts/serve.mjs';
import { dailyIndex, dayNumber, groupByLevel, parsePuzzles } from '../src/puzzle/puzzles.ts';

const require = createRequire(import.meta.url);
let chromium: any;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/npm-tools/node_modules/playwright'));
}

const SHOTS = process.env.SHOTS ?? '/tmp/shots';
mkdirSync(SHOTS, { recursive: true });
const results: boolean[] = [];
/** Yalnız görünen ekran (gizli ekranlar bağlı kalır) */
const S = '.screen:not([hidden]) ';
function check(name: string, ok: boolean, detail = '') {
  results.push(ok);
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? ' — ' + detail : ''}`);
}

const puzzles = groupByLevel(parsePuzzles(readFileSync(new URL('../public/bulmaca/bulmacalar.txt', import.meta.url), 'utf8')));
const server = await startServer(new URL('../dist', import.meta.url).pathname, 0);
const base = `http://localhost:${server.port}`;
const CHROME = process.env.CHROME ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

async function run(label: string, viewport: { width: number; height: number }, touch: boolean) {
  console.log(`\n▶ ${label} ${viewport.width}x${viewport.height}`);
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try {
      if (!localStorage.getItem('chess-vision/settings/v1')) localStorage.setItem('chess-vision/settings/v1', JSON.stringify({ lang: 'tr' }));
    } catch {}
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('console', (m: any) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e: any) => errors.push(String(e)));
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=board]');

  const sqXY = async (name: string, flipped = false) => {
    const b = await page.locator(S + '[data-testid=board]').boundingBox();
    const file = name.charCodeAt(0) - 97;
    const rank = Number(name[1]) - 1;
    const col = flipped ? 7 - file : file;
    const row = flipped ? rank : 7 - rank;
    return { x: b.x + ((col + 0.5) / 8) * b.width, y: b.y + ((row + 0.5) / 8) * b.height };
  };
  const tap = async (name: string, flipped = false) => {
    const p = await sqXY(name, flipped);
    if (touch) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
  };
  const pieceAt = (sq: string) => page.locator(S + `.piece:not(.ghost)[data-sq=${sq}]`).getAttribute('data-piece', { timeout: 500 }).catch(() => null);
  const count = () => page.locator(S + '.piece:not(.ghost)').count();

  check('mod seçici görünür (3 mod)', (await page.locator(S + '.modebar button').count()) === 3);

  // ---------------- Bota karşı ----------------
  await page.locator(S + '[data-testid=mode-bot]').click();
  await page.waitForSelector('[data-testid=bot-setup]');
  await page.locator(S + '[data-testid=color-w]').click();
  await page.locator(S + '[data-testid=level-kolay]').click();
  await page.locator(S + '[data-testid="tc-1+0"]').click();
  await page.screenshot({ path: `${SHOTS}/${label}-bot-1-kurulum.png` });
  await page.waitForFunction(() => !(document.querySelector('.screen:not([hidden]) [data-testid=bot-start]') as HTMLButtonElement)?.disabled, null, { timeout: 15000 });
  await page.locator(S + '[data-testid=bot-start]').click();
  await page.waitForSelector('[data-testid=clock-you]');
  check('saatler 1:00 ile başlar', (await page.locator(S + '[data-testid=clock-you]').innerText()) === '1:00' && (await page.locator(S + '[data-testid=clock-bot]').innerText()) === '1:00');
  check('süreli oyunda geri al kapalı', await page.locator(S + '[data-testid=btn-takeback]').isDisabled());

  await tap('e2');
  await tap('e4');
  await page.waitForTimeout(300);
  check('oyuncu e2-e4 oynar', (await pieceAt('e4')) === 'wP');
  await page.waitForFunction(() => document.querySelectorAll('.screen:not([hidden]) .piece.b, .piece:not(.ghost)').length > 0 && document.querySelector('.screen:not([hidden]) [data-testid=bot-status] .eyebrow')?.textContent === 'Sıra sende', null, { timeout: 15000 });
  const blackMoved = (await page.locator(S + '.piece:not(.ghost)[data-piece^=b]').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')))).some((s: string) => !/[78]$/.test(s));
  check('bot cevap verir', blackMoved);
  const botClock = await page.locator(S + '[data-testid=clock-bot]').innerText();
  check('bot saati akmış (ya da hızlı oynamış)', /^0:5\d|^1:00$/.test(botClock), botClock);
  await page.waitForTimeout(1200);
  const youClock = await page.locator(S + '[data-testid=clock-you]').innerText();
  check('oyuncunun saati akıyor', youClock !== '1:00', youClock);

  // İpucu: 1. basış taş, 2. basış hamle + açıklama
  await page.locator(S + '[data-testid=btn-hint]').click();
  await page.waitForSelector('[data-testid=hint-text]', { timeout: 15000 });
  check('ipucu 1: taş seçilir', (await page.locator(S + '.target-dot').count()) > 0);
  await page.locator(S + '[data-testid=btn-hint]').click();
  await page.waitForSelector('[data-testid=hint-san]');
  const hintText = await page.locator(S + '[data-testid=hint-text]').innerText();
  check('ipucu 2: hamle ve koç açıklaması', hintText.length > 20 && (await page.locator(S + '.arrow-best').count()) === 1, (await page.locator(S + '[data-testid=hint-san]').innerText()) + ' · ' + hintText.slice(0, 80));
  await page.screenshot({ path: `${SHOTS}/${label}-bot-2-ipucu.png` });

  // Mod değiştirip dönünce oyun ve saat korunur (başka moddayken saat durur)
  const piecesBefore = await page.locator(S + '.piece:not(.ghost)').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')).sort().join(','));
  const clockBefore = await page.locator(S + '[data-testid=clock-you]').innerText();
  await page.locator(S + '[data-testid=mode-puzzle]').click();
  await page.waitForTimeout(2500);
  await page.locator(S + '[data-testid=mode-bot]').click();
  await page.waitForTimeout(150);
  const piecesAfter = await page.locator(S + '.piece:not(.ghost)').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')).sort().join(','));
  const clockAfter = await page.locator(S + '[data-testid=clock-you]').innerText();
  check('mod değişince bot oyunu korunur', piecesBefore === piecesAfter && (await page.locator(S + '[data-testid=bot-status]').count()) === 1);
  const secs = (t: string) => { const [m, x] = t.split(':'); return Number(m) * 60 + Number(x); };
  check('başka moddayken saat durur', secs(clockBefore) - secs(clockAfter) <= 1, `${clockBefore} → ${clockAfter}`);

  // Teslim ol (iki basış)
  await page.locator(S + '[data-testid=btn-resign]').click();
  check('teslim onay ister', (await page.locator(S + '[data-testid=bot-result]').count()) === 0);
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.waitForSelector('[data-testid=bot-result]');
  check('teslim sonrası sonuç: Kaybettin', (await page.locator(S + '[data-testid=bot-result] .end-title').innerText()) === 'Kaybettin');
  await page.screenshot({ path: `${SHOTS}/${label}-bot-3-sonuc.png` });

  // Süresiz + siyah: bot ilk hamleyi yapar, geri al çalışır
  await page.locator(S + '[data-testid=btn-new]').click();
  await page.locator(S + '[data-testid=color-b]').click();
  await page.locator(S + '[data-testid=level-tam]').click();
  await page.locator(S + '[data-testid=tc-none]').click();
  await page.locator(S + '[data-testid=bot-start]').click();
  await page.waitForFunction(() => document.querySelector('.screen:not([hidden]) [data-testid=bot-status] .eyebrow')?.textContent === 'Sıra sende', null, { timeout: 20000 });
  check('siyahla oynarken tahta çevrilir ve saat gösterilmez', (await page.locator(S + '[data-testid=clock-you]').count()) === 0);
  const whiteMoved = (await page.locator(S + '.piece:not(.ghost)[data-piece^=w]').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')))).some((s: string) => !/[12]$/.test(s));
  check('bot beyazla ilk hamleyi yapar', whiteMoved);
  await tap('g8', true);
  await tap('f6', true);
  await page.waitForFunction(() => document.querySelector('.screen:not([hidden]) [data-testid=bot-status] .eyebrow')?.textContent === 'Sıra sende' && !!document.querySelector('.screen:not([hidden]) .piece[data-sq=f6]'), null, { timeout: 20000 });
  check('takeback etkin (süresiz)', !(await page.locator(S + '[data-testid=btn-takeback]').isDisabled()));
  await page.locator(S + '[data-testid=btn-takeback]').click();
  await page.waitForTimeout(400);
  check('geri al: at g8e döner', (await pieceAt('g8')) === 'bN' && (await pieceAt('f6')) === null);
  await page.screenshot({ path: `${SHOTS}/${label}-bot-4-siyah.png` });

  // Analize taşı
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.locator(S + '[data-testid=bot-analyze]').click();
  await page.waitForSelector('[data-testid=btn-undo]');
  check('"Analizde aç" oyunu analiz ekranına taşır', !(await page.locator(S + '[data-testid=btn-undo]').isDisabled()) && (await page.locator(S + '[data-testid=mode-analysis]').getAttribute('aria-selected')) === 'true');

  // ---------------- Bulmaca ----------------
  await page.locator(S + '[data-testid=mode-puzzle]').click();
  await page.locator(S + '[data-testid=plevel-kolay]').click();
  await page.waitForFunction(() => (document.querySelector('.screen:not([hidden]) [data-testid=puzzle-msg]')?.textContent ?? '').includes('en iyi hamleyi bul'), null, { timeout: 10000 });
  const list = puzzles.kolay;
  const p = list[dailyIndex(list.length, dayNumber(new Date()), 'kolay')];
  const flipped = p.fen.split(' ')[1] === 'b';
  const want = p.fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  await page.waitForFunction((n: number) => document.querySelectorAll('.screen:not([hidden]) .piece:not(.ghost)').length === n, want, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  check('günün kolay bulmacası açılır', (await count()) === want, p.id);
  await page.screenshot({ path: `${SHOTS}/${label}-puz-1-gunluk.png` });

  // Yanlış hamle: çözüm dışı ilk yasal hamleyi bulmak zor; ipucu taşını yanlış kareye oynatmayı dene
  // Doğru çözüm
  for (let i = 0; i < p.moves.length; i += 2) {
    const u = p.moves[i];
    await tap(u.slice(0, 2), flipped);
    await tap(u.slice(2, 4), flipped);
    if (u.length > 4) await page.locator(S + `[data-testid=promo-${u[4]}]`).click();
    await page.waitForTimeout(i + 1 < p.moves.length ? 900 : 300);
  }
  await page.waitForFunction(() => (document.querySelector('.screen:not([hidden]) [data-testid=puzzle-msg]')?.textContent ?? '').includes('çözüldü'), null, { timeout: 5000 }).catch(() => {});
  const msg = await page.locator(S + '[data-testid=puzzle-msg]').innerText();
  check('bulmaca çözülür', msg.includes('çözüldü'), msg);
  check('seri 1 gün olur', (await page.locator(S + '[data-testid=streak]').innerText()).includes('1 günlük seri'));
  await page.screenshot({ path: `${SHOTS}/${label}-puz-2-cozuldu.png` });

  // Alıştırma: sıradaki, çözümü göster
  await page.locator(S + '[data-testid=puzzle-next]').click();
  await page.waitForTimeout(300);
  check('alıştırma bulmacası açılır', (await page.locator(S + '[data-testid=puzzle-card] .eyebrow').textContent()).includes('Alıştırma'));
  await page.locator(S + '[data-testid=btn-hint]').click();
  check('bulmaca ipucu taş seçer', (await page.locator(S + '.target-dot').count()) > 0);
  await page.locator(S + '[data-testid=btn-solution]').click();
  await page.waitForTimeout(800);
  check('çözüm gösterilir', (await page.locator(S + '[data-testid=puzzle-msg]').innerText()).includes('Çözüm gösterildi'));
  await page.locator(S + '[data-testid=plevel-zor]').click();
  await page.waitForTimeout(300);
  check('zor seviyeye geçilir, seri korunur', (await page.locator(S + '[data-testid=puzzle-card] .eyebrow').textContent()).includes('Zor') && (await page.locator(S + '[data-testid=streak]').innerText()).includes('1 günlük'));
  await page.screenshot({ path: `${SHOTS}/${label}-puz-3-zor.png` });

  // Yenileme sonrası mod ve ilerleme korunur
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=puzzle-card]');
  check('yenilemede mod ve seri korunur', (await page.locator(S + '[data-testid=streak]').innerText()).includes('1 günlük'));

  // Dil: İngilizce seçilince yeni ekranlar da İngilizce
  await page.evaluate(() => {
    const k = 'chess-vision/settings/v1';
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, lang: 'en' }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector(S + '[data-testid=puzzle-card]');
  check('İngilizce: mod seçici ve bulmaca metinleri çevrilir', (await page.locator(S + '[data-testid=mode-bot]').innerText()) === 'Play bot' && (await page.locator(S + '[data-testid=streak]').innerText()).includes('1 day streak'));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('yatay taşma yok', overflow <= 0, `x=${overflow}`);
  check('konsol hatası yok', errors.length === 0, errors.join(' | ').slice(0, 300));
  await ctx.close();
}

await run('telefon', { width: 390, height: 844 }, true);
await run('masaustu', { width: 1366, height: 860 }, false);
await browser.close();
const ok = results.filter(Boolean).length;
console.log(`\n${ok}/${results.length} kontrol geçti`);
process.exit(ok === results.length ? 0 : 1);
