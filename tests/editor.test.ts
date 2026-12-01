import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellsToFen, FEN_ERROR_TEXT } from '../src/state/editor.ts';
import { Position } from '../src/chess/position.ts';
import { START_FEN, from64 } from '../src/chess/types.ts';

function cellsOf(fen: string): number[] {
  const p = Position.fromFen(fen);
  const cells = new Array<number>(64).fill(0);
  for (let i = 0; i < 64; i++) cells[i] = p.board[from64(i)];
  return cells;
}

test('başlangıç pozisyonu kare dizisinden geri üretilir', () => {
  const fen = cellsToFen(cellsOf(START_FEN), 'w', { K: true, Q: true, k: true, q: true });
  assert.equal(fen, START_FEN);
});

test('rok hakkı yoksa "-" yazılır; hamle sırası korunur', () => {
  const fen = cellsToFen(cellsOf('4k3/8/8/8/8/8/8/4K2R b - - 0 1'), 'b', { K: false, Q: false, k: false, q: false });
  assert.equal(fen, '4k3/8/8/8/8/8/8/4K2R b - - 0 1');
});

test('üretilen FEN ayrıştırılır; geçersiz kadro hata kodu verir', () => {
  const ok = Position.parseFen(cellsToFen(cellsOf('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), 'w', { K: false, Q: false, k: false, q: false }));
  assert.equal(ok.ok, true);
  const noKing = cellsOf('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  noKing[4] = 0; // e1 şahı kaldırıldı
  const bad = Position.parseFen(cellsToFen(noKing, 'w', { K: false, Q: false, k: false, q: false }));
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.ok(FEN_ERROR_TEXT[bad.error].length > 5);
});
