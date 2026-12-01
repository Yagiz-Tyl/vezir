import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpeningBook, hash01 } from '../src/book/book.ts';
import { BOOK_LINES } from '../src/book/lines.ts';
import { Position } from '../src/chess/position.ts';
import { START_FEN } from '../src/chess/types.ts';
import { parseUciMove } from '../src/chess/notation.ts';

test('kitaptaki her hat yasaldır', () => {
  const book = new OpeningBook();
  assert.deepEqual(book.errors, []);
  assert.ok(book.size > 400, 'kitap ağacı beklenenden küçük: ' + book.size);
});

test('her hattın adı, ECO kodu ve ağırlığı var', () => {
  for (const l of BOOK_LINES) {
    assert.ok(l.name.length > 3 && /^[A-E]\d\d$/.test(l.eco) && l.weight >= 1 && l.weight <= 5, l.name);
  }
});

test('başlangıçta hem 1.e4 hem 1.d4 hem 1.c4 hem 1.Nf3 mümkün', () => {
  const book = new OpeningBook();
  const n = book.node(Position.fromFen(START_FEN))!;
  const sans = n.moves.map((m) => m.san).sort();
  assert.deepEqual(sans, ['Nf3', 'b3', 'c4', 'd4', 'e4']);
});

test('tohumsuz seçim kararlıdır: en yüksek ağırlıklı hamle', () => {
  const book = new OpeningBook();
  const a = book.pick(Position.fromFen(START_FEN))!;
  const b = book.pick(Position.fromFen(START_FEN))!;
  assert.equal(a.uci, b.uci);
  const top = book.node(Position.fromFen(START_FEN))!.moves.reduce((x, y) => (y.weight > x.weight ? y : x));
  assert.equal(a.uci, top.uci);
});

test('tohumlu seçim: aynı tohum+konum → aynı hamle; farklı tohumlar çeşitlilik verir', () => {
  const book = new OpeningBook();
  const pos = Position.fromFen(START_FEN);
  const seen = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) {
    const m1 = book.pick(pos, seed)!.uci;
    const m2 = book.pick(pos, seed)!.uci;
    assert.equal(m1, m2);
    seen.add(m1);
  }
  assert.ok(seen.size >= 4, 'yeterli çeşitlilik yok: ' + [...seen].join(','));
});

test('rastgele oyunlar boyunca kitap hamleleri yasal ve çeşitli açılış adları üretir', () => {
  const book = new OpeningBook();
  const names = new Set<string>();
  const firstMoves = new Set<string>();
  for (let seed = 1; seed <= 300; seed++) {
    const pos = Position.fromFen(START_FEN);
    const history: Position[] = [pos.clone()];
    for (let ply = 0; ply < 40; ply++) {
      const p = book.pick(pos, seed * 7919 + 13);
      if (!p) break;
      const m = parseUciMove(pos, p.uci);
      assert.ok(m !== null, 'yasadışı kitap hamlesi ' + p.uci);
      if (ply === 0) firstMoves.add(p.san);
      pos.makeMove(m!);
      history.push(pos.clone());
    }
    const n = book.nameForGame(history);
    if (n) names.add(n.name);
  }
  assert.ok(firstMoves.size >= 4, 'ilk hamle çeşitliliği: ' + [...firstMoves].join(','));
  assert.ok(names.size >= 25, 'açılış adı çeşitliliği: ' + names.size);
});

test('hash01 [0,1) aralığında ve yaklaşık düzgün', () => {
  let sum = 0;
  for (let i = 0; i < 5000; i++) {
    const h = hash01(i, 'x' + i);
    assert.ok(h >= 0 && h < 1);
    sum += h;
  }
  assert.ok(Math.abs(sum / 5000 - 0.5) < 0.03);
});
