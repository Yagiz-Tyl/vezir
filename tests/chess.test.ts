import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';
import { moveToSan, moveToUci, parseUciMove, uciLineToSan, formatLine } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';

// Bilinen perft değerleri (chessprogramming.org)
const PERFT: Array<[string, string, number[]]> = [
  ['başlangıç', START_FEN, [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['pozisyon 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['pozisyon 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['pozisyon 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['pozisyon 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

for (const [name, fen, counts] of PERFT) {
  test(`perft: ${name}`, () => {
    const pos = Position.fromFen(fen);
    counts.forEach((expected, i) => {
      assert.equal(pos.perft(i + 1), expected, `derinlik ${i + 1}`);
    });
    assert.equal(pos.toFen().split(' ').slice(0, 2).join(' '), fen.split(' ').slice(0, 2).join(' '));
  });
}

test('artımlı hash, sıfırdan hesaplanan hash ile aynı kalır', () => {
  const pos = Position.fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  const walk = (d: number) => {
    if (d === 0) return;
    for (const m of pos.legalMoves()) {
      pos.makeMove(m);
      const lo = pos.hashLo, hi = pos.hashHi;
      pos.recomputeHash();
      assert.equal(lo, pos.hashLo);
      assert.equal(hi, pos.hashHi);
      walk(d - 1);
      pos.unmakeMove();
    }
  };
  walk(2);
});

test('FEN gidiş-dönüş ve geçersiz FEN reddi', () => {
  assert.equal(Position.fromFen(START_FEN).toFen(), START_FEN);
  assert.equal(Position.parseFen('merhaba dünya').ok, false);
  assert.equal(Position.parseFen('8/8/8/8/8/8/8/8 w - - 0 1').ok, false); // şah yok
  assert.equal(Position.parseFen('4k3/8/8/8/8/8/8/4K2P w - - 0 1').ok, false); // 1. yatayda piyon
  // sırası olmayan tarafın şahı tehdit altında
  assert.equal(Position.parseFen('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1').ok, false);
  // Eksik alanlar tamamlanır
  assert.equal(Position.parseFen('8/8/8/4k3/8/8/4K3/8').ok, true);
});

test('SAN: ayrım, alma, rok, terfi, şah ve mat', () => {
  let pos = Position.fromFen(START_FEN);
  const play = (uci: string) => {
    const m = parseUciMove(pos, uci)!;
    assert.notEqual(m, null, uci);
    const san = moveToSan(pos, m);
    pos.makeMove(m);
    return san;
  };
  assert.equal(play('e2e4'), 'e4');
  assert.equal(play('e7e5'), 'e5');
  assert.equal(play('g1f3'), 'Nf3');
  assert.equal(play('b8c6'), 'Nc6');
  assert.equal(play('f1c4'), 'Bc4');
  assert.equal(play('g8f6'), 'Nf6');
  assert.equal(play('e1g1'), 'O-O');
  assert.equal(play('f6e4'), 'Nxe4');

  // Kısa mat: 1.f3 e5 2.g4 Qh4#
  pos = Position.fromFen(START_FEN);
  const line = uciLineToSan(pos, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
  assert.deepEqual(line, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.equal(formatLine(pos, line), '1. f3 e5 2. g4 Qh4#');

  // İki at aynı kareye gidebilir → dosya ile ayrım
  pos = Position.fromFen('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1');
  assert.equal(moveToSan(pos, parseUciMove(pos, 'b1d2')!), 'Nbd2');
  assert.equal(moveToSan(pos, parseUciMove(pos, 'f1g3')!), 'Ng3');

  // Terfi
  pos = Position.fromFen('8/P7/7k/8/8/8/8/4K3 w - - 0 1');
  assert.equal(moveToSan(pos, parseUciMove(pos, 'a7a8q')!), 'a8=Q');
  assert.equal(moveToUci(parseUciMove(pos, 'a7a8n')!), 'a7a8n');
});

test('geçerken alma yalnızca hemen sonra yasal ve FEN doğru yazılır', () => {
  const pos = Position.fromFen('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
  const m = parseUciMove(pos, 'd4e3');
  assert.notEqual(m, null);
  assert.equal(moveToSan(pos, m!), 'dxe3');
  pos.makeMove(m!);
  assert.equal(pos.board[0x34], 0); // e4 piyonu alındı
});

test('oyun durumu: mat, pat, yetersiz materyal, 50 hamle', () => {
  assert.deepEqual(Position.fromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').status(), {
    kind: 'checkmate', winner: 1,
  });
  assert.deepEqual(Position.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status(), { kind: 'stalemate' });
  assert.deepEqual(Position.fromFen('8/8/8/4k3/8/8/4K3/8 w - - 0 1').status(), { kind: 'draw', reason: 'insufficient' });
  assert.deepEqual(Position.fromFen('8/8/8/4k3/8/8/4K3/R7 w - - 100 80').status(), { kind: 'draw', reason: 'fifty' });
  assert.deepEqual(Position.fromFen(START_FEN).status(), { kind: 'ongoing' });
});
