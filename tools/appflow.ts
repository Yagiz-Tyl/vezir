// Uygulama akışı simülasyonu: iki taraf da uygulamanın gösterdiği hamleyi oynar.
//   - Kitapta olan konumlarda: kitap (oyun başına tohumlu çeşitlilik, oyun içinde kararlı)
//   - Aksi halde: tek motor örneği (iki renk için ortak, uygulamadaki gibi), düğüm bütçeli, her kararda temiz tablo,
//     oyun geçmişi motora verilir (tekrar farkındalığı).
//   tsx tools/appflow.ts --games 40 --nodes 100000 --seed 1 --shard 0/2 --out /tmp/appflow/a.json
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OpeningBook } from '../src/book/book.ts';
import { Position } from '../src/chess/position.ts';
import { moveToSan, moveToUci, parseUciMove } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';
import { Searcher } from '../src/engine/search.ts';

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const games = Number(args.get('games') ?? 20);
const nodes = Number(args.get('nodes') ?? 100000);
const seed0 = Number(args.get('seed') ?? 1);
const [shardK, shardN] = (args.get('shard') ?? '0/1').split('/').map(Number);
const out = args.get('out');
const noBook = args.get('book') === '0';

const book = new OpeningBook();
const searcher = new Searcher();

interface Rec { ply: number; uci: string; san: string; src: 'kitap' | 'motor'; cp?: number; depth?: number }
interface Game { id: number; seed: number; result: '1-0' | '0-1' | '1/2-1/2'; reason: string; moves: string[]; recs: Rec[]; opening: string | null }

function play(id: number, seed: number): Game {
  const pos = Position.fromFen(START_FEN);
  const recs: Rec[] = [];
  const moves: string[] = [];
  let winStreak = 0, winSign = 0;
  const finish = (result: Game['result'], reason: string): Game => {
    const positions: Position[] = [];
    const p = Position.fromFen(START_FEN);
    positions.push(p.clone());
    for (const u of moves) { p.makeMove(parseUciMove(p, u)!); positions.push(p.clone()); }
    return { id, seed, result, reason, moves, recs, opening: book.nameForGame(positions)?.name ?? null };
  };
  for (let ply = 0; ply < 400; ply++) {
    const st = pos.status();
    if (st.kind === 'checkmate') return finish(st.winner === 0 ? '1-0' : '0-1', 'mat');
    if (st.kind !== 'ongoing') return finish('1/2-1/2', st.kind === 'draw' ? st.reason : st.kind);
    // üç tekrar (uygulamadaki gibi)
    let reps = 0;
    const key = pos.key();
    {
      const q = Position.fromFen(START_FEN);
      if (q.key() === key) reps++;
      for (const u of moves) { q.makeMove(parseUciMove(q, u)!); if (q.key() === key) reps++; }
    }
    if (reps >= 3) return finish('1/2-1/2', 'tekrar');

    let uci: string | null = null;
    let src: Rec['src'] = 'motor';
    let cp: number | undefined;
    let depth: number | undefined;
    const bp = noBook ? null : book.pick(pos, seed);
    if (bp) { uci = bp.uci; src = 'kitap'; }
    else {
      searcher.clear();
      const o = searcher.search(pos, { maxDepth: 40, movetimeMs: 1e9, multipv: 1, maxNodes: nodes }, (l) => {
        if (l.multipv === 1) { depth = l.depth; cp = l.score.mate !== undefined ? (l.score.mate > 0 ? 30000 : -30000) : l.score.cp; }
      });
      uci = o.bestmove;
    }
    if (!uci) return finish('1/2-1/2', 'hamle yok');
    const m = parseUciMove(pos, uci);
    if (m === null) return finish(pos.turn === 0 ? '0-1' : '1-0', 'YASADIŞI ' + uci);
    recs.push({ ply, uci, san: moveToSan(pos, m), src, cp, depth });
    pos.makeMove(m);
    moves.push(moveToUci(m));

    if (cp !== undefined) {
      const whiteScore = pos.turn === 1 ? cp : -cp; // hamleyi yapan beyazsa (şimdi sıra siyahta) cp beyaz açısından
      const sign = whiteScore > 900 ? 1 : whiteScore < -900 ? -1 : 0;
      if (sign !== 0 && sign === winSign) winStreak++; else { winStreak = sign !== 0 ? 1 : 0; winSign = sign; }
      if (winStreak >= 8) return finish(winSign === 1 ? '1-0' : '0-1', 'ilan-üstünlük');
    }
  }
  return finish('1/2-1/2', 'uzun');
}

const results: Game[] = [];
for (let g = 0; g < games * shardN; g++) {
  if (g % shardN !== shardK) continue;
  const r = play(g, seed0 * 1000 + g);
  results.push(r);
  const w = results.filter((x) => x.result === '1-0').length, b = results.filter((x) => x.result === '0-1').length;
  process.stderr.write(`\r[${shardK}/${shardN}] ${results.length}/${games}  1-0:${w} 0-1:${b} ½:${results.length - w - b}   `);
}
process.stderr.write('\n');
const w = results.filter((x) => x.result === '1-0').length, b = results.filter((x) => x.result === '0-1').length;
console.log(JSON.stringify({ games: results.length, white: w, black: b, draw: results.length - w - b }));
if (out) { mkdirSync(path.dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify({ nodes, games: results })); }
