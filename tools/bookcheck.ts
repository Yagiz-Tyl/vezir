// Kitap doğrulaması: her kitap hamlesi, motorun (MultiPV=6) en iyi hamlesinden en fazla `tol` cp geride olmalı.
// Kitap konumlarının bir kısmı tamamen "teorik" olup motor sığ derinlikte farklı sıralayabilir; bu yüzden uyarıları gözle incele.
import { OpeningBook } from '../src/book/book.ts';
import { Position } from '../src/chess/position.ts';
import { Searcher } from '../src/engine/search.ts';
import { START_FEN } from '../src/chess/types.ts';
import { parseSan, moveToUci } from '../src/chess/notation.ts';
import { BOOK_LINES } from '../src/book/lines.ts';

const nodesLimit = Number(process.env.NODES ?? 150000);
const tol = Number(process.env.TOL ?? 70);
const book = new OpeningBook();
const seen = new Set<string>();
const bad: string[] = [];
let checked = 0;
const s = new Searcher();
for (const line of BOOK_LINES) {
  const pos = Position.fromFen(START_FEN);
  for (const san of line.san.split(/\s+/)) {
    const key = pos.key();
    const m = parseSan(pos, san)!;
    const id = key + moveToUci(m);
    if (!seen.has(id)) {
      seen.add(id);
      const lines = new Map<number, { cp: number; mv: string }>();
      s.clear();
      s.search(pos.clone(), { maxDepth: 30, movetimeMs: 1e9, multipv: 8, maxNodes: nodesLimit }, (l) => {
        const cp = l.score.mate !== undefined ? (l.score.mate > 0 ? 9000 : -9000) : l.score.cp!;
        lines.set(l.multipv, { cp, mv: l.pv[0] });
      });
      const arr = [...lines.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      const best = arr[0]?.cp ?? 0;
      const mine = arr.find((x) => x.mv === moveToUci(m));
      checked++;
      let gap: number;
      if (mine) gap = best - mine.cp;
      else {
        // İlk 8'de değil: hamleyi yap, çocuk konumu ara (rakip gözünden), gerçek skoru bul
        const child = pos.clone();
        child.makeMove(m);
        let ccp = 0;
        const s2 = new Searcher();
        s2.search(child, { maxDepth: 30, movetimeMs: 1e9, multipv: 1, maxNodes: nodesLimit }, (l) => {
          if (l.multipv === 1) ccp = l.score.mate !== undefined ? (l.score.mate > 0 ? 9000 : -9000) : l.score.cp!;
        });
        gap = best - -ccp;
      }
      if (gap > tol) bad.push(`${line.name} | ${san} gap=${gap} fen=${pos.toFen()}`);
    }
    pos.makeMove(m);
  }
  // Hattın son konumu dengeli mi?
  s.clear();
  let cp = 0;
  s.search(pos.clone(), { maxDepth: 30, movetimeMs: 1e9, multipv: 1, maxNodes: nodesLimit }, (l) => { if (l.multipv === 1) cp = l.score.mate !== undefined ? (l.score.mate > 0 ? 9000 : -9000) : l.score.cp!; });
  const white = pos.turn === 0 ? cp : -cp;
  if (Math.abs(white) > 90) bad.push(`SON DENGE ${line.name} → ${white >= 0 ? '+' : ''}${white} cp  fen=${pos.toFen()}`);
}
console.log(`konum+hamle kontrol: ${checked}, uyarı: ${bad.length}`);
for (const b of bad) console.log(b);
