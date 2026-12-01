import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';
import { evaluate } from '../src/engine/eval.ts';
import { Searcher } from '../src/engine/search.ts';
import { kpkWins } from '../src/engine/kpk.ts';

const sq = (s: string) => (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);

test('KPK klasikleri', () => {
  // Muhalefet: Be6 piyonu, Kd6 vs Ke8, beyaz oynar → kazanır; siyah oynar → Kd8 ile beraberlik? (Kd6 e6 vs Ke8 siyah oynar: Kd8 → beyaz kazanır da değil) kontrolü: bilinen sonuçlar
  assert.equal(kpkWins(true, sq('d6'), sq('d8'), sq('e5'), true), true);   // Kd6 Pe5 vs Kd8: beyaz oynar kazanır
  assert.equal(kpkWins(true, sq('g6'), sq('h8'), sq('h6'), true), false);  // kenar piyonu, şah köşede: beraberlik
  assert.equal(kpkWins(true, sq('b6'), sq('a8'), sq('a6'), false), false); // a piyonu, köşedeki şah beraberliği (siyah oynar da)
  assert.equal(kpkWins(true, sq('c7'), sq('a1'), sq('c6'), true), true);   // uzak savunma
  // siyah piyon: aynalanmış durum aynı sonucu vermeli
  assert.equal(kpkWins(false, sq('d3'), sq('d1'), sq('e4'), true), true);
  assert.equal(kpkWins(false, sq('g3'), sq('h1'), sq('h3'), true), false); // h piyonu köşe beraberliği (aynalanmış)
});

test('eval ve arama KPK tablosunu kullanır', () => {
  const win = Position.fromFen('3k4/8/3K4/4P3/8/8/8/8 w - - 0 1');
  const draw = Position.fromFen('7k/8/6KP/8/8/8/8/8 w - - 0 1');
  assert.ok(evaluate(win) > 400, String(evaluate(win)));
  assert.ok(Math.abs(evaluate(draw)) < 20, String(evaluate(draw)));
  // renk simetrisi: aynalanmış konum aynı değeri verir (beyaz: Kd6 Pe5 vs Kd8; siyah: Kd3 Pe4 vs Kd1, siyah oynar)
  const w = Position.fromFen('3k4/8/3K4/4P3/8/8/8/8 w - - 0 1');
  const bl = Position.fromFen('8/8/8/8/4p3/3k4/8/3K4 b - - 0 1');
  assert.equal(evaluate(w), evaluate(bl));
  // taban: terfi yarışı
  const s = new Searcher();
  const o = s.search(Position.fromFen('8/4P3/8/8/8/8/k1K5/8 w - - 0 1'), { maxDepth: 12, movetimeMs: 1e9, multipv: 1, maxNodes: 50000 });
  assert.equal(o.bestmove, 'e7e8q');
});
