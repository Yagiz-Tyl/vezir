// Uçtan uca: açılış ekranı, bot seçimi ve oyun (saat, bot cevabı, ipucu, teslim), günlük bulmaca, temalar.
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
  await page.waitForSelector('[data-testid=screen-home]');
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
  const yourTurn = () => page.waitForFunction(() => !!document.querySelector('.screen:not([hidden]) .your-turn'), null, { timeout: 20000 });

  // ---------------- Açılış ekranı ----------------
  check('açılışta mod seçim ekranı (bot, bulmaca, analiz, hazine)', (await page.locator('[data-testid=home-play-btn]').count()) === 1 && (await page.locator('[data-testid=home-puzzle]').count()) === 1 && (await page.locator('[data-testid=home-analysis]').count()) === 1 && (await page.locator('[data-testid=home-treasury]').count()) === 1);
  check('15 bot portresi listelenir', (await page.locator('[data-testid^=home-bot-]').count()) === 15);
  await page.screenshot({ path: `${SHOTS}/${label}-0-acilis.png` });
  // Yeni başlayanlar için "Taşları tanı"
  await page.locator('[data-testid=home-learn]').click();
  await page.waitForSelector('[data-testid=learn-n]');
  check('"Taşları tanı": 6 taş, atın 8 hedef karesi', (await page.locator('[data-testid^=learn-]').count()) === 6 && (await page.locator('[data-testid=learn-n] .mini-dot').count()) === 8);
  await page.locator('[data-testid=sheet-close]').click();
  await page.waitForTimeout(400);

  // ---------------- Bota karşı ----------------
  await page.locator('[data-testid=home-play-btn]').click();
  await page.waitForSelector(S + '[data-testid=bot-setup]');
  check('bot seçim ekranında 15 bot', (await page.locator(S + '.roster-grid [data-testid^=bot-]').count()) === 15);
  await page.locator(S + '[data-testid=bot-acemi]').click();
  check('seçilen botun adı görünür', (await page.locator(S + '[data-testid=bot-name]').innerText()).length > 1);
  await page.locator(S + '[data-testid=color-w]').click();
  check('süre modları: 10 ve üzeri seçenek', (await page.locator(S + '[data-testid^=tc-]').count()) >= 10);
  await page.locator(S + '[data-testid="tc-1+0"]').click();
  await page.waitForFunction(() => !(document.querySelector('.screen:not([hidden]) [data-testid=bot-start]') as HTMLButtonElement)?.disabled, null, { timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/${label}-bot-0-secim.png` });
  await page.locator(S + '[data-testid=bot-start]').click();
  await page.waitForSelector('[data-testid=clock-you]');
  check('saatler 1:00 ile başlar', (await page.locator(S + '[data-testid=clock-you]').innerText()) === '1:00' && (await page.locator(S + '[data-testid=clock-bot]').innerText()) === '1:00');
  check('süreli oyunda geri al kapalı', await page.locator(S + '[data-testid=btn-takeback]').isDisabled());
  check('bot oyun başında selam verir', (await page.locator(S + '[data-testid=bot-speech]').count()) === 1);

  await tap('e2');
  await tap('e4');
  await page.waitForTimeout(300);
  check('oyuncu e2-e4 oynar', (await pieceAt('e4')) === 'wP');
  await page.waitForFunction(() => [...document.querySelectorAll('.screen:not([hidden]) .piece:not(.ghost)[data-piece^=b]')].some((e) => !/[78]$/.test(e.getAttribute('data-sq') ?? '')), null, { timeout: 15000 });
  await yourTurn();
  check('bot cevap verir, sıra göstergesi oyuncuda', true);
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

  // Ana ekrana dönüp gelince oyun ve saat korunur (başka ekrandayken saat durur)
  const piecesBefore = await page.locator(S + '.piece:not(.ghost)').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')).sort().join(','));
  const clockBefore = await page.locator(S + '[data-testid=clock-you]').innerText();
  await page.locator(S + '[data-testid=btn-back]').click();
  await page.waitForSelector('[data-testid=screen-home]');
  await page.waitForTimeout(2500);
  check('ana ekran süren oyunu gösterir', /Oyuna dön/.test(await page.locator('[data-testid=home-play-btn]').innerText()));
  await page.locator('[data-testid=home-play-btn]').click();
  await page.waitForTimeout(150);
  const piecesAfter = await page.locator(S + '.piece:not(.ghost)').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')).sort().join(','));
  const clockAfter = await page.locator(S + '[data-testid=clock-you]').innerText();
  check('ekran değişince bot oyunu korunur', piecesBefore === piecesAfter && (await page.locator(S + '[data-testid=bot-status]').count()) === 1);
  const secs = (t: string) => { const [m, x] = t.split(':'); return Number(m) * 60 + Number(x); };
  check('başka ekrandayken saat durur', secs(clockBefore) - secs(clockAfter) <= 1, `${clockBefore} → ${clockAfter}`);

  // Sayfa yenilense de oyun kaldığı yerden sürer
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=screen-home]');
  check('yenilemeden sonra ana ekran süren oyunu gösterir', /Oyuna dön/.test(await page.locator('[data-testid=home-play-btn]').innerText()));
  await page.locator('[data-testid=home-play-btn]').click();
  await page.waitForSelector(S + '[data-testid=clock-you]');
  await page.waitForTimeout(300);
  const piecesReload = await page.locator(S + '.piece:not(.ghost)').evaluateAll((els: Element[]) => els.map((e) => e.getAttribute('data-sq')).sort().join(','));
  check('yenilemeden sonra taşlar ve hamle listesi yerinde', piecesReload === piecesAfter && (await page.locator(S + '[data-testid=movelist] .mv').count()) >= 2);

  // Erken beraberlik teklifi: bot reddeder, düğme bir süre kapanır
  await page.waitForFunction(() => !(document.querySelector('.screen:not([hidden]) [data-testid=btn-draw]') as HTMLButtonElement)?.disabled, null, { timeout: 15000 });
  await page.locator(S + '[data-testid=btn-draw]').click();
  await page.waitForTimeout(200);
  check('erken beraberlik teklifi reddedilir', (await page.locator(S + '[data-testid=bot-result]').count()) === 0 && /bitmedi/.test(await page.locator(S + '[data-testid=bot-speech]').innerText()) && (await page.locator(S + '[data-testid=btn-draw]').isDisabled()));

  // Teslim ol (iki basış)
  await page.locator(S + '[data-testid=btn-resign]').click();
  check('teslim onay ister', (await page.locator(S + '[data-testid=bot-result]').count()) === 0);
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.waitForSelector('[data-testid=bot-result]');
  check('teslim sonrası sonuç: Kaybettin', (await page.locator(S + '[data-testid=bot-result] .end-title').innerText()) === 'Kaybettin');
  await page.screenshot({ path: `${SHOTS}/${label}-bot-3-sonuc.png` });

  // Süresiz + siyah, en güçlü bot: bot ilk hamleyi yapar, geri al çalışır
  await page.locator(S + '[data-testid=bot-other]').click();
  await page.waitForSelector(S + '[data-testid=bot-setup]');
  await page.locator(S + '[data-testid=bot-sultan]').click();
  await page.locator(S + '[data-testid=color-b]').click();
  await page.locator(S + '[data-testid=tc-none]').click();
  await page.locator(S + '[data-testid=bot-start]').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.screen:not([hidden]) .piece:not(.ghost)[data-piece^=w]')].some((e) => !/[12]$/.test(e.getAttribute('data-sq') ?? '')), null, { timeout: 20000 });
  await yourTurn();
  check('süresiz oyunda saat gösterilmez', (await page.locator(S + '[data-testid=clock-you]').count()) === 0);
  await tap('g8', true);
  await tap('f6', true);
  await page.waitForFunction(() => !!document.querySelector('.screen:not([hidden]) .piece[data-sq=f6]'), null, { timeout: 5000 });
  await page.waitForTimeout(300);
  await yourTurn();
  check('takeback etkin (süresiz)', !(await page.locator(S + '[data-testid=btn-takeback]').isDisabled()));
  await page.locator(S + '[data-testid=btn-takeback]').click();
  await page.waitForTimeout(400);
  check('geri al: at g8e döner', (await pieceAt('g8')) === 'bN' && (await pieceAt('f6')) === null);
  await page.screenshot({ path: `${SHOTS}/${label}-bot-4-siyah.png` });

  // Analize taşı
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.locator(S + '[data-testid=btn-resign]').click();
  await page.locator(S + '[data-testid=bot-analyze]').click();
  await page.waitForSelector(S + '[data-testid=btn-undo]');
  check('"Analizde aç" oyunu analiz ekranına taşır', !(await page.locator(S + '[data-testid=btn-undo]').isDisabled()) && (await page.locator(S + '[data-testid=strip-white]').count()) === 1);
  await page.locator(S + '[data-testid=btn-back]').click();
  await page.waitForSelector('[data-testid=screen-home]');

  // ---------------- Bulmaca ----------------
  await page.locator('[data-testid=home-puzzle]').click();
  await page.waitForSelector(S + '[data-testid=puzzle-head]');
  await page.locator(S + '[data-testid=plevel-kolay]').click();
  await page.waitForFunction(() => /hamleyi bul/.test(document.querySelector('.screen:not([hidden]) [data-testid=puzzle-msg]')?.textContent ?? ''), null, { timeout: 10000 });
  const list = puzzles.kolay;
  const p = list[dailyIndex(list.length, dayNumber(new Date()), 'kolay')];
  const flipped = p.fen.split(' ')[1] === 'b';
  const want = p.fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  await page.waitForFunction((n: number) => document.querySelectorAll('.screen:not([hidden]) .piece:not(.ghost)').length === n, want, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  check('günün kolay bulmacası açılır', (await count()) === want, p.id);
  check('tema etiketi gösterilir', (await page.locator(S + '[data-testid=puzzle-head] .ptag').count()) >= 1);
  await page.screenshot({ path: `${SHOTS}/${label}-puz-1-gunluk.png` });

  for (let i = 0; i < p.moves.length; i += 2) {
    const u = p.moves[i];
    await tap(u.slice(0, 2), flipped);
    await tap(u.slice(2, 4), flipped);
    if (u.length > 4) await page.locator(S + `[data-testid=promo-${u[4]}]`).click();
    await page.waitForTimeout(i + 1 < p.moves.length ? 900 : 300);
  }
  await page.waitForSelector(S + '[data-testid=solved-badge]', { timeout: 5000 }).catch(() => {});
  const msg = await page.locator(S + '[data-testid=puzzle-msg]').innerText();
  check('bulmaca çözülür', (await page.locator(S + '[data-testid=solved-badge]').count()) === 1 && msg.includes('çözüldü'), msg);
  check('seri 1 gün olur', (await page.locator(S + '[data-testid=streak]').innerText()).trim() === '1');
  await page.screenshot({ path: `${SHOTS}/${label}-puz-2-cozuldu.png` });

  // Alıştırma: sıradaki, ipucu, çözümü göster
  await page.locator(S + '[data-testid=puzzle-next]').click();
  await page.waitForTimeout(300);
  check('alıştırma bulmacası açılır', (await page.locator(S + '.appbar-sub').innerText()).includes('Alıştırma'));
  await page.locator(S + '[data-testid=btn-hint]').click();
  check('bulmaca ipucu taş seçer', (await page.locator(S + '.target-dot').count()) > 0);
  await page.locator(S + '[data-testid=btn-solution]').click();
  await page.waitForTimeout(800);
  check('çözüm gösterilir', (await page.locator(S + '[data-testid=puzzle-msg]').innerText()).includes('Çözüm gösterildi'));

  // Temaya göre çalışma
  await page.locator(S + '[data-testid=btn-themes]').click();
  await page.waitForSelector('[data-testid=theme-grid]');
  const themeBtns = page.locator('[data-testid=theme-grid] [data-testid^=theme-]:not([data-testid=theme-mixed])');
  check('tema listesi dolu', (await themeBtns.count()) >= 4);
  await page.screenshot({ path: `${SHOTS}/${label}-puz-3-temalar.png` });
  const label0 = (await themeBtns.first().locator('.ptag').innerText()).trim();
  await themeBtns.first().click();
  await page.waitForTimeout(500);
  check('seçilen temadan bulmaca gelir', (await page.locator(S + '.appbar-sub').innerText()).trim() === label0 && (await page.locator(S + '[data-testid=puzzle-head]').innerText()).includes(label0), label0);

  // Yenileme: ana ekranla açılır, seri korunur
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=screen-home]');
  check('yenilemede ana ekran açılır, seri korunur', (await page.locator('[data-testid=home-streak]').innerText()).includes('1'));

  // Dil: İngilizce seçilince yeni ekranlar da İngilizce
  await page.evaluate(() => {
    const k = 'chess-vision/settings/v1';
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, lang: 'en' }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid=screen-home]');
  check('İngilizce: ana ekran çevrilir', (await page.locator('[data-testid=home-play-btn]').innerText()).includes('Play a bot'));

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
