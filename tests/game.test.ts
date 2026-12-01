import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/state/game.ts';
import { parseUciMove } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';

const play = (g: Game, uci: string) => g.play(parseUciMove(g.pos, uci)!);

test('taş kimlikleri hamlelerle birlikte taşınır, almada kaybolur', () => {
  const g = new Game();
  const idOf = (idx: number) => g.pieces().find((p) => p.idx === idx)?.id;
  const knight = idOf(6); // g1 atı
  play(g, 'g1f3');
  assert.equal(idOf(21), knight); // f3
  assert.equal(g.pieces().length, 32);
  play(g, 'e7e5');
  play(g, 'f3e5'); // piyon alındı
  assert.equal(g.pieces().length, 31);
  assert.equal(idOf(36), knight); // e5
});

test('rok: şah ve kale kimlikleri birlikte hareket eder', () => {
  const g = new Game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const rook = g.pieces().find((p) => p.idx === 7)!.id; // h1 kalesi
  const r = play(g, 'e1g1');
  assert.equal(r.castle, true);
  assert.equal(r.san, 'O-O');
  assert.equal(g.pieces().find((p) => p.idx === 5)!.id, rook); // f1
});

test('geçerken alma: alınan piyon tahtadan kalkar', () => {
  const g = new Game('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
  const before = g.pieces().length;
  const r = play(g, 'd4e3');
  assert.equal(r.capture, true);
  assert.equal(g.pieces().length, before - 1);
  assert.equal(g.pieces().some((p) => p.idx === 28), false); // e4 boş
});

test('geri alma: pozisyon, kimlikler ve son hamle geri gelir', () => {
  const g = new Game();
  const ids = g.pieces().map((p) => `${p.id}@${p.idx}`).join();
  play(g, 'e2e4');
  play(g, 'e7e5');
  assert.equal(g.moveCount, 2);
  assert.ok(g.undo());
  assert.ok(g.undo());
  assert.equal(g.fen, START_FEN);
  assert.equal(g.pieces().map((p) => `${p.id}@${p.idx}`).join(), ids);
  assert.equal(g.lastMove, null);
  assert.equal(g.undo(), false);
});

test('terfi, şah ve mat bilgisi', () => {
  const g = new Game('8/P7/7k/8/8/8/8/4K3 w - - 0 1');
  const r = play(g, 'a7a8q');
  assert.equal(r.promotion, 5);
  assert.equal(r.san, 'a8=Q');
  const mate = new Game('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2');
  const m = play(mate, 'd8h4');
  assert.equal(m.check, true);
  assert.deepEqual(m.status, { kind: 'checkmate', winner: 1 });
});

test('üçlü tekrar berabere sayılır', () => {
  const g = new Game();
  for (let i = 0; i < 2; i++) {
    play(g, 'g1f3'); play(g, 'g8f6'); play(g, 'f3g1'); play(g, 'f6g8');
  }
  assert.deepEqual(g.status(), { kind: 'draw', reason: 'repetition' });
});

test('geçersiz FEN mevcut oyunu bozmaz', () => {
  const g = new Game();
  play(g, 'e2e4');
  const fen = g.fen;
  assert.equal(g.load('saçma'), 'format');
  assert.equal(g.fen, fen);
  assert.equal(g.load('8/8/8/4k3/8/8/4K3/8 w - - 0 1'), null);
  assert.equal(g.canUndo, false);
});
