import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, botById } from '../src/bots/roster.ts';
import { newChatMemory, nextLine, pickEvent } from '../src/bots/chat.ts';
import { beatenCount, nextChallenger, recordGame, sanitizeBotProgress, DEFAULT_BOT_PROGRESS } from '../src/state/progress.ts';
import { ALL_BOT_IDS, BOARDS, PIECES, REWARD_BOTS, isUnlocked, unlockProgress, rewardsOfBot } from '../src/ui/cosmetics.ts';
import { TC_GROUPS, TIME_CONTROLS, timeControlById } from '../src/play/timeControl.ts';
import { ARENA, BOT_IDS, LINE_EVENTS } from '../src/i18n/arena/index.ts';

test('botlar: benzersiz kimlik, artan puan, her dilde ad/ünvan/biyografi ve her olay için replik', () => {
  const ids = BOTS.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...BOT_IDS].sort(), [...ids].sort());
  for (let i = 1; i < BOTS.length; i++) assert.ok(BOTS[i].rating > BOTS[i - 1].rating, BOTS[i].id);
  for (const [lang, m] of Object.entries(ARENA)) {
    for (const id of ids) {
      for (const f of ['names', 'titles', 'bios', 'greet'] as const) {
        assert.ok((m.bots[f] as Record<string, string>)[id]?.trim(), `${lang} ${f}.${id}`);
      }
    }
    for (const arch of ['cirak', 'asker', 'alim', 'saray'] as const) {
      for (const ev of LINE_EVENTS) assert.ok(m.bots.lines[arch][ev].length > 0, `${lang} ${arch}.${ev}`);
    }
  }
  assert.equal(botById('yok').id, botById('yeniceri').id);
});

test('ödüller: bota bağlı kilitler var olan botlara işaret eder, ücretsiz set var', () => {
  for (const b of REWARD_BOTS) assert.ok(ALL_BOT_IDS.has(b), b);
  assert.ok(BOARDS.some((b) => b.unlock.kind === 'free'));
  assert.ok(PIECES.some((p) => p.unlock.kind === 'free'));
  assert.ok(rewardsOfBot('sultan').boards.length > 0);
  const ctx = { beaten: new Set(['kadi']), solved: 5, bestStreak: 2 };
  assert.equal(isUnlocked({ kind: 'bot', bot: 'kadi' }, ctx), true);
  assert.equal(isUnlocked({ kind: 'bot', bot: 'sultan' }, ctx), false);
  assert.equal(isUnlocked({ kind: 'puzzles', n: 10 }, ctx), false);
  assert.equal(unlockProgress({ kind: 'puzzles', n: 10 }, ctx), 0.5);
  assert.equal(unlockProgress({ kind: 'streak', n: 3 }, { ...ctx, bestStreak: 9 }), 1);
});

test('ilerleme: kayıt tutulur, bozuk veri temizlenir, sıradaki rakip yenilmemiş en zayıf bot', () => {
  let p = DEFAULT_BOT_PROGRESS;
  assert.equal(nextChallenger(p), BOTS[0].id);
  p = recordGame(p, BOTS[0].id, 'loss', 1);
  p = recordGame(p, BOTS[0].id, 'win', 2);
  p = recordGame(p, BOTS[0].id, 'win', 3);
  assert.deepEqual(p.records[BOTS[0].id], { played: 3, won: 2, drawn: 0, firstWin: 2 });
  assert.equal(beatenCount(p), 1);
  assert.equal(nextChallenger(p), BOTS[1].id);
  const s = sanitizeBotProgress({ last: 'yok', records: { [BOTS[2].id]: { played: 2, won: 5, drawn: -1, firstWin: 'x' }, hile: { won: 9 } } });
  assert.deepEqual(s.records, { [BOTS[2].id]: { played: 2, won: 2, drawn: 0, firstWin: 0 } });
  assert.equal(s.last, DEFAULT_BOT_PROGRESS.last);
  assert.deepEqual(sanitizeBotProgress('çöp').records, {});
});

test('sohbet: art arda konuşmaz, büyük alışta konuşur, değerlendirme eşiğini geçince yorum yapar', () => {
  const mem = newChatMemory();
  const always = () => 0;
  assert.equal(pickEvent({ ply: 5, byBot: true, captured: 5, check: false, botEval: 0 }, mem, always), 'takes');
  nextLine(['a', 'b'], 'takes', mem, 5, always);
  assert.equal(pickEvent({ ply: 6, byBot: false, captured: 5, check: false, botEval: 0 }, mem, always), null);
  assert.equal(pickEvent({ ply: 9, byBot: false, captured: 4, check: false, botEval: 0 }, mem, always), 'lost');
  mem.lastEval = 100;
  assert.equal(pickEvent({ ply: 9, byBot: true, captured: 0, check: false, botEval: 350 }, mem, always), 'ahead');
  // replikler sırayla döner, aynısı iki kez üst üste gelmez
  const m2 = newChatMemory();
  const said = [0, 1, 2, 3].map((i) => nextLine(['x', 'y', 'z'], 'idle', m2, i * 10, always));
  assert.deepEqual(said, ['x', 'y', 'z', 'x']);
});

test('süre modları: her grupta en az bir mod, bilinmeyen kimlik 3+2', () => {
  for (const g of TC_GROUPS) assert.ok(TIME_CONTROLS.some((t) => t.group === g), g);
  assert.ok(TIME_CONTROLS.length >= 10);
  assert.equal(timeControlById('yok').id, '3+2');
});

test('kayıtlı bot oyunu: geçerli kayıt yeniden kurulur, bozuk/bitmiş kayıt reddedilir', async () => {
  const { parseSavedGame } = await import('../src/play/savedGame.ts');
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const ok = parseSavedGame({ bot: 'kadi', human: 0, tc: '3+2', startFen: START, moves: ['e2e4', 'e7e5', 'g1f3'], left: [170000, 175000], hintsUsed: 1 });
  assert.ok(ok);
  assert.equal(ok!.game.moveCount, 3);
  assert.deepEqual(ok!.game.moveList.sans, ['e4', 'e5', 'Nf3']);
  assert.equal(parseSavedGame({ bot: 'yok', human: 0, tc: '3+2', startFen: START, moves: [], left: [1, 1] }), null);
  assert.equal(parseSavedGame({ bot: 'kadi', human: 0, tc: '3+2', startFen: START, moves: ['e2e5'], left: [1, 1] }), null);
  // Bitmiş oyun (çoban matı) geri yüklenmez
  const mate = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];
  assert.equal(parseSavedGame({ bot: 'kadi', human: 0, tc: '3+2', startFen: START, moves: mate, left: [1, 1] }), null);
  assert.equal(parseSavedGame('çöp'), null);
});

test('hamle listesi: taş simgeleri ve siyahla başlayan konumda numara', async () => {
  const { figurine } = await import('../src/ui/MoveList.tsx');
  assert.equal(figurine('Nf3'), '♞f3');
  assert.equal(figurine('exd8=Q+'), 'exd8=♛+');
  assert.equal(figurine('O-O'), 'O-O');
  const { Game } = await import('../src/state/game.ts');
  const g = new Game('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  assert.equal(g.moveList.firstPly, 1);
});

test('uygulama metinlerinde Claude adı geçmez', async () => {
  const { messages } = await import('../src/i18n/index.ts');
  for (const id of ['tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'ru', 'zh', 'ja'] as const) {
    const flat = JSON.stringify(messages(id), (_, v) => (typeof v === 'function' ? String(v) : v));
    assert.doesNotMatch(flat, /Claude/, id);
  }
});

test('beraberlik teklifi: bot önde ya da oyun çok erkense reddeder, kaybediyorsa kabul eder', async () => {
  const { botAcceptsDraw } = await import('../src/bots/draw.ts');
  assert.equal(botAcceptsDraw(-400, 24, 2000), true);
  assert.equal(botAcceptsDraw(300, 60, 400), false);
  assert.equal(botAcceptsDraw(0, 10, 400), false);
  assert.equal(botAcceptsDraw(0, 24, 400), true);
  assert.equal(botAcceptsDraw(0, 24, 2000), false);
  assert.equal(botAcceptsDraw(10, 44, 2000), true);
  assert.equal(botAcceptsDraw(null, 60, 400), false);
});
