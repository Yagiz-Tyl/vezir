// Renk simetrisi: bir konum ile aynalanmışı (renkler ve satırlar ters) aynı skoru/hamleyi vermeli.
import { readFileSync } from 'node:fs';
import { Position } from '../src/chess/position.ts';
import { parseUciMove, moveToUci } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';
import { Searcher } from '../src/engine/search.ts';

function mirrorFen(fen: string): string {
  const [pl, tn, ca, ep, hm, fm] = fen.split(' ');
  const rows = pl.split('/').reverse().map((r) => r.split('').map((c) => (c >= 'a' && c <= 'z' ? c.toUpperCase() : c >= 'A' && c <= 'Z' ? c.toLowerCase() : c)).join(''));
  const t = tn === 'w' ? 'b' : 'w';
  let c = ca === '-' ? '-' : ca.split('').map((x) => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase())).sort((a, b) => 'KQkq'.indexOf(a) - 'KQkq'.indexOf(b)).join('');
  const e = ep === '-' ? '-' : ep[0] + String(9 - Number(ep[1]));
  return [rows.join('/'), t, c, e, hm, fm].join(' ');
}
function flipUci(u: string) { return u[0] + (9 - Number(u[1])) + u[2] + (9 - Number(u[3])) + (u[4] ?? ''); }

const files = process.argv.slice(2);
const fens: string[] = [];
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const g of d.games.slice(0, 12)) {
    const p = Position.fromFen(START_FEN);
    for (let i = 0; i < g.moves.length; i++) {
      p.makeMove(parseUciMove(p, g.moves[i])!);
      if (i > 20 && i % 12 === 0 && p.status().kind === 'ongoing') fens.push(p.toFen());
    }
  }
}
const s = new Searcher();
let n = 0, scoreDiff = 0, moveDiff = 0, big = 0;
const bigs: string[] = [];
for (const fen of fens.slice(0, 80)) {
  const a = Position.fromFen(fen), b = Position.fromFen(mirrorFen(fen));
  const sc = (p: Position) => { s.clear(); let cp = 0; const o = s.search(p, { maxDepth: 40, movetimeMs: 1e9, multipv: 1, maxNodes: 60000 }, (l) => { if (l.multipv === 1) cp = l.score.mate !== undefined ? (l.score.mate > 0 ? 30000 : -30000) : l.score.cp; }); return { cp, mv: o.bestmove }; };
  const ra = sc(a), rb = sc(b);
  n++;
  const d = Math.abs(ra.cp - rb.cp);
  scoreDiff += d;
  if (ra.mv && rb.mv && flipUci(ra.mv) !== rb.mv) moveDiff++;
  if (d > 60) { big++; bigs.push(`${fen} | ${ra.cp} vs ${rb.cp} | ${ra.mv} / ${rb.mv}`); }
}
console.log({ n, avgScoreDiff: (scoreDiff / n).toFixed(1), moveDiff, bigDiff60: big });
console.log(bigs.slice(0, 6).join('\n'));
