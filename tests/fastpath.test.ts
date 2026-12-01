import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';

// Hızlı yasallık (notInCheck) ve lastMoveGivesCheck yolları, tam kontrolle aynı sonucu vermeli.
function perftFast(pos: Position, depth: number, stats: { mismatch: number }): number {
  if (depth === 0) return 1;
  const moves = new Int32Array(256);
  const n = pos.generate(moves);
  const inCheck = pos.inCheck();
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (!pos.makeMove(moves[i], !inCheck)) continue;
    if (pos.lastMoveGivesCheck() !== pos.inCheck()) stats.mismatch++;
    total += perftFast(pos, depth - 1, stats);
    pos.unmakeMove();
  }
  return total;
}

const CASES: [string, number, number][] = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];

test('hızlı yasallık + şah çekme süzgeci perft ile birebir', () => {
  for (const [fen, d, expected] of CASES) {
    const stats = { mismatch: 0 };
    assert.equal(perftFast(Position.fromFen(fen), d, stats), expected, fen);
    assert.equal(stats.mismatch, 0, 'şah çekme uyuşmazlığı: ' + fen);
  }
});
