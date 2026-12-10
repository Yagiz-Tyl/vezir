import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.CV_BOT_NO_MAIN = '1';
const { thinkTime } = await import('../bot/lichess-bot.ts');

test('bot süre yönetimi: makul, sınırlı ve süreyi aşmaz', () => {
  const blitz = thinkTime(180_000, 2_000, 10); // 3+2, açılış
  assert.ok(blitz > 3_000 && blitz < 10_000, String(blitz));
  for (const [rem, inc] of [[1_000, 0], [5_000, 0], [30_000, 0], [600_000, 5_000], [200, 0]]) {
    const t = thinkTime(rem, inc, 60);
    assert.ok(t >= 30, `en az 30 ms: ${t}`);
    assert.ok(t <= Math.max(30, rem * 0.1), `kalan sürenin %10'unu aşmaz: ${rem} → ${t}`);
  }
  assert.ok(thinkTime(600_000, 0, 0) < thinkTime(600_000, 0, 80), 'oyun ilerledikçe hamle başına daha çok süre');
});

test('bot süre yönetimi: 3+2 oyunda 2 sn gecikmeyle bile 90. hamlede saat 15 sn üstünde kalır', () => {
  for (const lat of [300, 1000, 2000]) {
    let R = 180_000;
    for (let mv = 0; mv < 90; mv++) R = R - (mv < 6 ? 0 : thinkTime(R, 2000, mv * 2, lat)) - lat + 2000;
    assert.ok(R > 15_000, `gecikme ${lat}: kalan ${R}`);
  }
});

test('ponder isabetinde ek süre: önceden düşünülen süre düşülür, en az bütçenin %20si', async () => {
  const { ponderHitExtra } = await import('../bot/lichess-bot.ts');
  assert.equal(ponderHitExtra(1000, 0), 1000);
  assert.equal(ponderHitExtra(1000, 300), 700);
  assert.equal(ponderHitExtra(1000, 5000), 200);
  assert.ok(ponderHitExtra(5000, 4500) >= 1000);
});

test('yeni süre planı: yumuşak ≤ sert, sert kalan sürenin %25\'ini aşmaz', async () => {
  const { timePlan, contemptFor } = await import('../bot/lichess-bot.ts');
  const old = timePlan(180_000, 2_000, 10, 300, 'old');
  assert.equal(old.soft, 0);
  const p = timePlan(180_000, 2_000, 10, 300, 'new');
  assert.ok(p.soft > old.hard * 0.9 && p.soft <= p.hard, JSON.stringify([p, old]));
  for (const [rem, inc] of [[1_000, 0], [5_000, 0], [30_000, 0], [600_000, 5_000], [200, 0], [8_000, 2_000]]) {
    const q = timePlan(rem, inc, 60, 300, 'new');
    assert.ok(q.soft >= 20 && q.soft <= q.hard, JSON.stringify(q));
    if (rem > 2_000) assert.ok(q.hard <= Math.max(30, rem * 0.25), `sert sınır ${q.hard} / ${rem}`);
  }
  assert.equal(contemptFor(120_000, 20_000), 40);
  assert.equal(contemptFor(30_000, 20_000), 0);
  assert.equal(contemptFor(120_000, 60_000), 0);
});

test('oyun sonu tablosu: mat eden hamle (dtm boş olsa da) önce, tekrara giden hamle elenir', async () => {
  const { pickTbMove } = await import('../bot/online-data.ts');
  // 2026-12-05 simpleEval maçı: mat 1 hamledeyken bot "mat 2" hamlesini seçip üçlü tekrarla berabere kaldı
  const moves = [
    { uci: 'h1e4', category: 'loss', dtz: -2, dtm: -2 },
    { uci: 'b2b1q', category: 'loss', dtz: 0, dtm: null, checkmate: true },
    { uci: 'h1g2', category: 'loss', dtz: -2, dtm: -2 },
  ];
  assert.equal(pickTbMove(moves)?.uci, 'b2b1q');
  const noMate = moves.filter((m) => !m.checkmate);
  assert.equal(pickTbMove(noMate, null, ['h1e4'])?.uci, 'h1g2');
  assert.equal(pickTbMove(noMate.slice(0, 1), null, ['h1e4'])?.uci, 'h1e4', 'başka seçenek yoksa yine oynar');
});

test('oyun sonu tablosu: mat 50 hamle sayacı dolmadan gelmiyorsa sayacı sıfırlayan yol (dtz) seçilir', async () => {
  const { pickTbMove } = await import('../bot/online-data.ts');
  const moves = [
    { uci: 'a1a2', category: 'loss', dtz: -30, dtm: -41 }, // en kısa mat ama sayacı sıfırlamıyor
    { uci: 'b5c6', category: 'loss', dtz: -1, dtm: -55 },  // taş alıyor / piyon sürüyor
  ];
  assert.equal(pickTbMove(moves, null, [], 0)?.uci, 'a1a2', 'sayaç boşken en kısa mat');
  assert.equal(pickTbMove(moves, null, [], 70)?.uci, 'b5c6', 'sayaç 70 iken 41 yarım hamlelik mat yetişmez');
  assert.equal(pickTbMove([{ uci: 'x', category: 'loss', dtz: -9, dtm: null }, { uci: 'y', category: 'loss', dtz: -3, dtm: null }])?.uci, 'y', 'dtm yoksa dtz');
});

test('bot sohbeti: Lichess botların link içeren mesajlarını attığı için hiçbir mesajda link yok', async () => {
  const { GOODBYE, chatReply, hasLichessLink } = await import('../bot/lichess-bot.ts');
  // lila RawHtml.urlPattern davranışı
  assert.ok(hasLichessLink('github.com/Yagiz-Tyl/vezir'));
  assert.ok(hasLichessLink('see https://example.net'));
  assert.ok(hasLichessLink('lichess.org'));
  assert.ok(!hasLichessLink('GitHub: Yagiz-Tyl/vezir'));
  assert.ok(GOODBYE.length <= 140, String(GOODBYE.length));
  assert.ok(!hasLichessLink(GOODBYE), GOODBYE);
  const ctx = { engine: 'C/WASM + NNUE', version: 'Vezir 1.0', evalCp: 35, depth: 20 };
  for (const c of ['!help', '!eval', '!engine', '!github', '!source']) {
    const r = chatReply(c, ctx);
    assert.ok(r && r.length <= 140 && !hasLichessLink(r), `${c}: ${r}`);
  }
});

test('takılan oyun bekçisi: rakip ilk hamleyi yapmazsa iptal, saat bitip haber yoksa yenile, sonunda bırak', async () => {
  const { stallAction } = await import('../bot/lichess-bot.ts');
  const base = { now: 0, oppToMove: true, plies: 1, lastChangeAt: 0, oppClockMs: 60_000, firstMoveMs: 30_000, claimAt: null, flagGraceMs: 20_000, giveUpMs: 300_000 };
  // Sıra bizdeyse bekçi hiçbir şey yapmaz (motor düşünüyor olabilir)
  assert.equal(stallAction({ ...base, oppToMove: false, now: 10 * 3_600_000 }), 'none');
  // İlk hamle: 30 sn'ye kadar bekle, sonra iptal; iptal de işe yaramazsa 5 dk sonra bırak (KsQKF1GV: 14 saat beklemişti)
  assert.equal(stallAction({ ...base, now: 29_000 }), 'none');
  assert.equal(stallAction({ ...base, now: 30_000 }), 'abort');
  assert.equal(stallAction({ ...base, plies: 0, now: 31_000 }), 'abort');
  assert.equal(stallAction({ ...base, now: 330_000 }), 'giveup');
  assert.equal(stallAction({ ...base, now: 14 * 3_600_000 }), 'giveup');
  // Oyun başladıktan sonra iptal yok; rakibin saati + 20 sn dolmadan bir şey yapılmaz
  assert.equal(stallAction({ ...base, plies: 10, now: 79_000 }), 'none');
  assert.equal(stallAction({ ...base, plies: 10, now: 80_000 }), 'refresh');
  assert.equal(stallAction({ ...base, plies: 10, now: 380_000 }), 'giveup');
  // Uzun süreli oyunda rakip saatini kullanabilir: 10 dk'sı varken 5 dk beklemek takılma değildir
  assert.equal(stallAction({ ...base, plies: 10, oppClockMs: 600_000, now: 300_000 }), 'none');
  // Lichess "rakip ayrıldı" dediyse süre gelince zafer istenir
  assert.equal(stallAction({ ...base, plies: 10, claimAt: 15_000, now: 14_000 }), 'none');
  assert.equal(stallAction({ ...base, plies: 10, claimAt: 15_000, now: 15_000 }), 'claim');
});

test('puan farkına göre contempt: varsayılan kapalı, açıkken farkla orantılı ve sınırlı', async () => {
  const { contemptFor, ratingContempt } = await import('../bot/lichess-bot.ts');
  assert.equal(contemptFor(60_000, 60_000, 163), 0, 'varsayılan kapalı');
  assert.equal(ratingContempt(163, 10), 16);
  assert.equal(ratingContempt(40, 10), 0, '50 puandan az fark: yok');
  assert.equal(ratingContempt(-200, 10), 0, 'rakip güçlüyse yok');
  assert.equal(ratingContempt(900, 10), 30, 'en çok 30');
  assert.equal(contemptFor(60_000, 60_000, 163, 10), 16);
  assert.equal(contemptFor(120_000, 20_000, 163, 10), 40, 'süre baskısı önce gelir');
});
