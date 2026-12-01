import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/chess/position.ts';
import { Searcher } from '../src/engine/search.ts';
import { parseBestMove, parseUciInfo } from '../src/engine/uci.ts';
import { formatScore, whiteCp } from '../src/engine/types.ts';
import { evaluate } from '../src/engine/eval.ts';
import { START_FEN } from '../src/chess/types.ts';

const solve = (fen: string, opts: Partial<{ depth: number; ms: number; multipv: number }> = {}) => {
  const s = new Searcher();
  const lines: Array<{ multipv: number; depth: number; score: { cp?: number; mate?: number }; pv: string[] }> = [];
  const out = s.search(
    Position.fromFen(fen),
    { maxDepth: opts.depth ?? 8, movetimeMs: opts.ms ?? 4000, multipv: opts.multipv ?? 1 },
    (l) => lines.push(l),
  );
  return { out, lines, last: lines.filter((l) => l.multipv === 1).at(-1)! };
};

test('mat tek hamlede: Qh4#', () => {
  const { out, last } = solve('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', { depth: 4 });
  assert.equal(out.bestmove, 'd8h4');
  assert.deepEqual(last.score, { mate: 1 });
});

test('mat tek hamlede: arka sıra Rd8#', () => {
  const { out, last } = solve('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', { depth: 4 });
  assert.equal(out.bestmove, 'd1d8');
  assert.deepEqual(last.score, { mate: 1 });
});

test('mat tek hamlede: Qxf7# (çoban matı)', () => {
  const { out } = solve('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { depth: 4 });
  assert.equal(out.bestmove, 'h5f7');
});

test('iki hamlede mat bulur (K+R vs K)', () => {
  const { last } = solve('7k/8/5K2/8/8/8/8/6R1 w - - 0 1', { depth: 8 });
  assert.deepEqual(last.score, { mate: 2 });
});

test('bedavaya vezir alır', () => {
  const { out } = solve('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', { depth: 5 });
  assert.equal(out.bestmove, 'd1d5');
});

test('korunan piyonu vezirle almaz (taş kaybetmez)', () => {
  // Vezir d5'te korunan piyonu almak yerine kötü bir hamle yapmamalı
  const { out } = solve('rnb1kbnr/ppp1pppp/8/3p4/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 3', { depth: 6 });
  assert.notEqual(out.bestmove, 'd1d5');
});

test('MultiPV: farklı hamleler ve azalan skor', () => {
  const { lines } = solve(START_FEN, { depth: 6, multipv: 3 });
  const atDepth6 = lines.filter((l) => l.depth === 6).sort((a, b) => a.multipv - b.multipv);
  assert.equal(atDepth6.length, 3);
  const firsts = atDepth6.map((l) => l.pv[0]);
  assert.equal(new Set(firsts).size, 3);
  assert.ok((atDepth6[0].score.cp ?? 0) >= (atDepth6[2].score.cp ?? 0) - 1);
});

test('zaman sınırına uyar ve en az 1. derinliği tamamlar', () => {
  const t0 = performance.now();
  const { out, lines } = solve(START_FEN, { depth: 30, ms: 300 });
  const dt = performance.now() - t0;
  assert.ok(dt < 900, `süre ${dt.toFixed(0)} ms`);
  assert.ok(out.bestmove);
  assert.ok(lines.length >= 1);
});

test('pozisyonun yasal hamlesi yoksa bestmove null', () => {
  const { out } = solve('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(out.bestmove, null);
});

test('arama sonrası pozisyon bozulmaz ve hız makul', () => {
  const pos = Position.fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  const before = pos.toFen();
  const s = new Searcher();
  const t0 = performance.now();
  const out = s.search(pos, { maxDepth: 6, movetimeMs: 3000, multipv: 1 });
  const dt = (performance.now() - t0) / 1000;
  assert.equal(pos.toFen(), before);
  console.log(`  kiwipete: derinlik ${out.depth}, ${out.nodes} düğüm, ~${Math.round(out.nodes / dt / 1000)}k düğüm/sn`);
  assert.ok(out.depth >= 4);
});

test('değerlendirme: simetri ve malzeme', () => {
  const w = Position.fromFen(START_FEN);
  const b = Position.fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1');
  assert.equal(evaluate(w), evaluate(b)); // başlangıç simetrik
  const up = Position.fromFen('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.ok(evaluate(up) > 700);
});

test('UCI ayrıştırıcı', () => {
  const info = parseUciInfo(
    'info depth 18 seldepth 25 multipv 2 score cp 34 nodes 1234567 nps 1500000 hashfull 120 tbhits 0 time 823 pv e2e4 e7e5 g1f3',
  );
  assert.deepEqual(info, {
    depth: 18, multipv: 2, score: { cp: 34 }, pv: ['e2e4', 'e7e5', 'g1f3'], nodes: 1234567, nps: 1500000, timeMs: 823,
  });
  assert.deepEqual(parseUciInfo('info depth 20 multipv 1 score mate -3 nodes 5 nps 5 time 5 pv e7e5')?.score, { mate: -3 });
  assert.equal(parseUciInfo('info depth 12 score cp 40 lowerbound nodes 1 pv e2e4'), null);
  assert.equal(parseUciInfo('info string NNUE evaluation using nn-1111.nnue'), null);
  assert.equal(parseUciInfo('info depth 5 currmove e2e4 currmovenumber 1'), null);
  assert.equal(parseBestMove('bestmove e2e4 ponder e7e5'), 'e2e4');
  assert.equal(parseBestMove('bestmove (none)'), null);
});

test('skor biçimlendirme ve beyaz perspektifi', () => {
  assert.equal(formatScore({ cp: 35 }, true), '+0.35');
  assert.equal(formatScore({ cp: 35 }, false), '-0.35');
  assert.equal(formatScore({ mate: 3 }, false), '-M3');
  assert.equal(formatScore({ mate: -2 }, false), 'M2');
  assert.ok(whiteCp({ mate: 1 }, true) > 29000);
  assert.ok(whiteCp({ mate: 1 }, false) < -29000);
});

test('karar deterministiktir: aynı pozisyon + bütçe → aynı hamle ve skor', async () => {
  const { Position } = await import('../src/chess/position.ts');
  const { Searcher } = await import('../src/engine/search.ts');
  const fens = [
    'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
    '2r2rk1/1p2qppp/p2pbn2/4p3/4P3/1NN1BP2/PPPQ2PP/2KR3R w - - 0 15',
    'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9',
  ];
  const shared = new Searcher(); // aynı örnek (TT önceden kirli) — worker'ın gerçek durumu
  for (const fen of fens) {
    const outs: string[] = [];
    for (let i = 0; i < 3; i++) {
      const pos = Position.fromFen(fen);
      shared.clear();
      let sc = '';
      const o = shared.search(pos, { maxDepth: 30, movetimeMs: 1e9, multipv: 1, maxNodes: 60_000 }, (l) => { sc = JSON.stringify(l.score); });
      outs.push(o.bestmove + '|' + sc + '|' + o.nodes);
      // aralara başka bir arama sok (TT/geçmiş kirlensin)
      shared.search(Position.fromFen(fens[(i + 1) % fens.length]), { maxDepth: 30, movetimeMs: 1e9, multipv: 1, maxNodes: 20_000 });
    }
    assert.equal(new Set(outs).size, 1, `kararsız: ${outs.join(' / ')}`);
  }
});

test('oyun geçmişindeki tekrar aramaya yansır (tekrardan kaçınır / yaklaşır)', async () => {
  const { Position } = await import('../src/chess/position.ts');
  const { parseUciMove } = await import('../src/chess/notation.ts');
  const { Searcher } = await import('../src/engine/search.ts');
  // Beyaz bir kale önde; a1-a2-a1 gidip gelirken siyah da tekrarlıyor. Pozisyon tekrarında 0 değerlenmeli.
  const pos = Position.fromFen('6k1/8/8/8/8/8/R7/K7 w - - 0 1');
  for (const u of ['a2b2', 'g8f8', 'b2a2', 'f8g8']) pos.makeMove(parseUciMove(pos, u)!);
  const s = new Searcher();
  let cp = 0;
  s.search(pos, { maxDepth: 6, movetimeMs: 1e9, multipv: 1, maxNodes: 50_000 }, (l) => { cp = l.score.cp ?? 99999; });
  // tekrar bilinirse a2b2 (4. plydeki konumu tekrar eder) 0 puan olur; motor başka bir hamleyi tercih etmeli ve skor pozitif kalmalı
  assert.ok(cp > 300, 'avantaj korunmalı: ' + cp);
  const out = s.search(pos, { maxDepth: 6, movetimeMs: 1e9, multipv: 1, maxNodes: 50_000 });
  assert.notEqual(out.bestmove, 'a2b2', 'tekrar yaratan hamleden kaçınmalı');
});

test('şahtayken arama her zaman yasal hamle döndürür (Lichess oyunundaki a5a4 hatası)', () => {
  // Siyah şah h8'de, h1'deki kaleyle şah altında: tek yasal hamle Kg8. Eski sürüm a5a4 (yasadışı) oynamıştı.
  const fen = '7k/5p2/5Pp1/p5P1/2p5/P1K5/5P2/7R b - - 3 40';
  const s = new Searcher();
  for (const nodes of [300, 3000, 20000, 60000, 300, 3000]) {
    const o = s.search(Position.fromFen(fen), { maxDepth: 64, movetimeMs: 1e9, multipv: 1, maxNodes: nodes });
    assert.equal(o.bestmove, 'h8g8', `bütçe ${nodes}`);
  }
});
