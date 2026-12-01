// Değerlendirme renk-simetrik olmalı: tahtayı dikey çevirip renkleri değiştirince skor aynı kalmalı.
// Aksi halde bir taraf sistematik olarak avantajlı/dezavantajlı oynar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';
import { evaluate } from '../src/engine/eval.ts';
import { START_FEN } from '../src/chess/types.ts';

export function mirrorFen(fen: string): string {
  const [board, turn, castling, ep, half, full] = fen.split(' ');
  const swap = (c: string) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
  const b = board.split('/').reverse().map((r) => [...r].map((c) => (/[a-z]/i.test(c) ? swap(c) : c)).join('')).join('/');
  const t = turn === 'w' ? 'b' : 'w';
  const c = castling === '-' ? '-' : [...castling].map(swap).sort((x, y) => 'KQkq'.indexOf(x) - 'KQkq'.indexOf(y)).join('');
  const e = ep === '-' ? '-' : ep[0] + (ep[1] === '3' ? '6' : '3');
  return `${b} ${t} ${c} ${e} ${half} ${full}`;
}

// Çeşitli orta oyun / son oyun pozisyonları (kendi kaleme alınmış, farklı yapılar)
export const SAMPLE_FENS = [
  START_FEN,
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  '8/8/8/3k4/8/8/4Q3/4K3 w - - 0 1',
  '7k/8/5K2/8/8/8/8/6R1 w - - 0 1',
  '8/8/8/3k4/8/2B5/8/4K3 w - - 0 1',
  '8/5k2/8/8/2N5/8/3K4/5b2 w - - 0 1',
  '8/8/3k4/8/8/2K5/4R3/5r2 b - - 0 1',
  '8/8/3k4/8/8/2K2P2/8/8 w - - 0 1',
  '4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1',
  'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
  'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9',
  '2r2rk1/1p2qppp/p2pbn2/4p3/4P3/1NN1BP2/PPPQ2PP/2KR3R w - - 0 15',
  'r3k2r/pb1nbppp/1p2pn2/q1pp4/2PP4/2NBPN2/PP3PPP/R1BQ1RK1 b kq - 2 9',
  '8/5pk1/6p1/3P4/2P2P2/6K1/8/8 w - - 0 1',
  '8/8/4k3/8/2P5/3K4/8/8 b - - 0 1',
  '4r1k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1',
  '6k1/pp3ppp/2p5/8/3P4/2P2N2/PP3PPP/6K1 w - - 0 1',
  'rnbqk2r/pppp1ppp/5n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  'r1bqk2r/ppp2ppp/2n2n2/3pp3/1bP5/2N2NP1/PP1PPPBP/R1BQK2R w KQkq d6 0 6',
  '3rr1k1/1b3ppp/p1n1pn2/1p6/3P4/P1NBBN2/1P3PPP/2RR2K1 b - - 1 18',
  '8/2k5/3p4/p2P1p2/P2P1P2/8/3K4/8 w - - 0 1',
  'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
  '2kr3r/ppp2ppp/2n1bn2/3q4/3P4/2N1BN2/PPP2PPP/R2QR1K1 w - - 0 11',
];

test('değerlendirme renk-simetriktir', () => {
  for (const fen of SAMPLE_FENS) {
    const a = evaluate(Position.fromFen(fen));
    const b = evaluate(Position.fromFen(mirrorFen(fen)));
    assert.equal(a, b, `asimetri: ${fen} → ${a} ≠ ${b}`);
  }
});
