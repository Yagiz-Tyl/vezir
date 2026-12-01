import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';
import { analyzeMove } from '../src/coach/facts.ts';
import { explainDetailed, explainRuleBased } from '../src/coach/ruleCoach.ts';
import { buildUserPrompt, validateCoachText, SYSTEM_PROMPT } from '../src/coach/llmCoach.ts';
import { START_FEN } from '../src/chess/types.ts';

const explain = (fen: string, uci: string, score: { cp?: number; mate?: number } = { cp: 20 }, extra: object = {}) =>
  explainRuleBased({ fen, bestUci: uci, pv: [uci], score, ...extra })!;

const sentenceCount = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;

test('mat: "mat" kelimesi geçer ve tek hamlelik mat tespit edilir', () => {
  const r = explain('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', 'd8h4', { mate: 1 });
  assert.ok(r.facts.mate && r.facts.check);
  assert.match(r.text, /mat ediyorsun/);
  assert.deepEqual(r.tags, ['Mat']);
});

test('korumasız vezir alma: bedava taş', () => {
  const r = explain('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'd1d5', { cp: 900 });
  assert.equal(r.facts.capture?.free, true);
  assert.match(r.text, /veziri/);
  assert.match(r.text, /korumasız/);
  assert.ok(r.tags.includes('Malzeme'));
});

test('rok: şah güvenliği', () => {
  const r = explain('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1g1');
  assert.equal(r.facts.castle, 'kısa');
  assert.match(r.text, /şahını güvene alıp/);
  assert.match(r.text, /Şah güvenliği/);
});

test('at çatalı: şah + kale', () => {
  const f = analyzeMove(Position.fromFen('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'), 'd5c7')!;
  assert.equal(f.check, true);
  assert.equal(f.fork, true);
  const r = explain('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', { cp: 500 });
  assert.match(r.text, /çatal/);
  assert.match(r.text, /kaleyi/);
});

test('açılış: merkez piyonu', () => {
  const r = explain(START_FEN, 'e2e4', { cp: 30 });
  assert.equal(r.facts.centerPawn, true);
  assert.match(r.text, /merkez/i);
  assert.equal(r.facts.phase, 'açılış');
});

test('geliştirme: at hamlesi', () => {
  const r = explain(START_FEN, 'g1f3', { cp: 25 });
  assert.equal(r.facts.developing, true);
  assert.match(r.text, /atı/);
});

test('açmaz tespiti: Bb5 atı şahın önünde açmaza alır', () => {
  const fen = '4k3/3n4/8/8/8/8/4B3/4K3 w - - 0 1';
  const f = analyzeMove(Position.fromFen(fen), 'e2b5')!;
  assert.ok(f.pin);
  assert.equal(f.pin!.pinnedType, 2);
  assert.equal(f.pin!.behindType, 6);
  assert.match(explain(fen, 'e2b5').text, /açmaza/);
  // Arada başka taş varsa (Ruy Lopez'de d7 piyonu) açmaz yoktur
  const ruy = analyzeMove(Position.fromFen('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'), 'f1b5')!;
  assert.equal(ruy.pin, null);
});

test('terfi ve şah çekmeyen kenar durumlar çökmez', () => {
  const r = explain('8/P7/7k/8/8/8/8/4K3 w - - 0 1', 'a7a8q', { cp: 900 });
  assert.match(r.text, /vezire terfi/);
});

test('rakip hatası: önceki değerlendirmeye göre belirtilir, yoksa hiç söz edilmez', () => {
  const fen = '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1';
  const withPrev = explain(fen, 'd1d5', { cp: 900 }, { prev: { whiteCp: 20, lastMoveSan: 'Qd5' } });
  assert.match(withPrev.text, /Rakibin son hamlesi \(Qd5\)/);
  const without = explain(fen, 'd1d5', { cp: 900 });
  assert.doesNotMatch(without.text, /Rakibin son hamlesi/);
  const noMistake = explain(fen, 'd1d5', { cp: 900 }, { prev: { whiteCp: 880, lastMoveSan: 'a6' } });
  assert.doesNotMatch(noMistake.text, /Rakibin son hamlesi/);
});

test('çıktı biçimi: düz metin, en fazla 3 cümle', () => {
  const cases: Array<[string, string]> = [
    [START_FEN, 'e2e4'],
    [START_FEN, 'g1f3'],
    ['r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1g1'],
    ['4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'd1d5'],
  ];
  for (const [fen, uci] of cases) {
    const r = explain(fen, uci);
    assert.ok(sentenceCount(r.text) <= 3, r.text);
    assert.doesNotMatch(r.text, /[#*`]|^\s*-/m);
    assert.ok(r.text.length < 400);
  }
});

test('LLM prompt şablonu doğrulanmış gerçekleri içerir; rakip hatası bilinmiyor', () => {
  const pos = Position.fromFen(START_FEN);
  const input = { fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4', 'e7e5', 'g1f3'], score: { cp: 30 } };
  const facts = analyzeMove(pos, 'e2e4', input.pv)!;
  const prompt = buildUserPrompt(input, facts, pos);
  assert.match(prompt, /Motorun en iyi hamlesi: e4 \(e2e4\)/);
  assert.match(prompt, /Ana hat: 1\. e4 e5 2\. Nf3/);
  assert.match(prompt, /Rakip hatası: bilinmiyor/);
  assert.match(prompt, /Gerçekler:/);
  assert.match(SYSTEM_PROMPT, /3 cümleyi aşma/);
});

test('LLM çıktısı doğrulaması: markdown ve uzun metin reddedilir', () => {
  assert.ok(validateCoachText('e4 ile merkezi alıyorsun. Bu iyi bir ilke.'));
  assert.equal(validateCoachText('**e4** ile merkezi alıyorsun.'), null);
  assert.equal(validateCoachText('Bir. İki. Üç. Dört.'), null);
  assert.equal(validateCoachText('- madde'), null);
});

test('ayrıntılı açıklama: aynı hamle, daha uzun ve öğretici; PV ve faz ipucu içerir', () => {
  const input = { fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'], score: { cp: 28 } };
  const quick = explainRuleBased(input)!;
  const long = explainDetailed(input)!;
  assert.equal(long.facts.uci, quick.facts.uci, 'hamle değişmemeli');
  assert.ok(long.text.length > quick.text.length + 80);
  assert.match(long.text, /Motorun beklediği devam: 1\. e4 e5 2\. Nf3 Nc6 3\. Bb5/);
  assert.match(long.text, /merkez|geliştir|rok/i);
  assert.ok(long.text.startsWith(quick.text), 'ilk paragraf kısa açıklama olmalı');
});

test('ayrıntılı açıklama: kitap bilgisi açılış adını ve alternatifleri içerir', () => {
  const input = {
    fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4'], score: {}, noScore: true,
    book: { name: 'Kral Piyonu Açılışı (1.e4)', eco: 'B00', alternatives: ['d4', 'c4'] },
  };
  const quick = explainRuleBased(input)!;
  assert.match(quick.text, /Kral Piyonu Açılışı/);
  assert.doesNotMatch(quick.text, /Genel durum/, 'skor yokken değerlendirme cümlesi eklenmez');
  const long = explainDetailed(input)!;
  assert.match(long.text, /d4, c4/);
});
