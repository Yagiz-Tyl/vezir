// C/WASM motorunun doğrulaması: kural (perft) ve JS değerlendirmesiyle birebir eşitlik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../cengine/dist/cv-engine.mjs';
import { Position } from '../src/chess/position.ts';
import { parseUciMove } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';
import { evaluate } from '../src/engine/eval.ts';

test('C motoru: perft (başlangıç, kiwipete, son oyun)', () => {
  const e = new Engine();
  e.loadNet(null);
  const cases: [string, number, number][] = [
    [START_FEN, 4, 197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ];
  for (const [fen, d, n] of cases) { assert.ok(e.setPosition(fen)); assert.equal(e.perft(d), n, fen); }
});

test('C motoru: el yapımı değerlendirme JS ile birebir aynı', () => {
  const e = new Engine();
  e.loadNet(null);
  const lines = ['e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4',
    'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5 e1g1 d5c4 d3c4 b8d7 a2a3 b4a5 d1d3 c5d4 e3d4',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3 c8e6 f2f3 f8e7 d1d2 e8g8 e1c1 b8d7 g2g4 b7b5'];
  let n = 0;
  for (const l of lines) {
    const pos = Position.fromFen(START_FEN);
    for (const u of l.split(' ')) {
      pos.makeMove(parseUciMove(pos, u)!);
      assert.ok(e.setPosition(pos.toFen()));
      assert.equal(e.evalHce(), evaluate(pos), pos.toFen());
      n++;
    }
  }
  assert.ok(n > 50);
});

test('C motoru: aramada yasal hamle, mat bulur, kökten hamle hariç tutar', () => {
  const e = new Engine();
  e.loadNet(null);
  e.setPosition('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  assert.equal(e.search({ movetimeMs: 500 }).bestmove, 'd1d8');
  e.setPosition('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  assert.notEqual(e.search({ movetimeMs: 200, excludeRoot: ['d1d8'] }).bestmove, 'd1d8');
  e.setPosition('7k/5p2/5Pp1/p5P1/2p5/P1K5/5P2/7R b - - 3 40');
  assert.equal(e.search({ movetimeMs: 300 }).bestmove, 'h8g8');
});

test('C motoru: NNUE ağı yüklü (dağıtım modülü) — makul değerlendirme, mat bulur, yasal hamle', async () => {
  const { hasNet } = await import('../cengine/dist/cv-engine.mjs');
  const e = new Engine();
  if (!hasNet()) return; // ağsız derlemede atla
  e.setPosition(START_FEN);
  assert.ok(Math.abs(e.evalNet()) < 80, 'başlangıç dengeli: ' + e.evalNet());
  e.setPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN1 w Qkq - 0 1'); // beyaz kalesiz
  assert.ok(e.evalNet() < -200, 'kale eksik: ' + e.evalNet());
  e.setPosition('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  assert.equal(e.search({ movetimeMs: 500 }).bestmove, 'd1d8');
  e.setPosition('r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/P3BPPP/R2QKB1R w KQ - 0 9');
  const best = e.search({ movetimeMs: 300 }).bestmove!;
  assert.ok(e.legal().includes(best));
});
