// Uygulamadaki bot seviyelerini birbirine karşı oynatır: Kolay < Orta < Zor < Tam sıralaması doğru mu?
// (Motor değişikliği değil; yalnız uygulamanın zorluk ayarının kontrolü.)
//   npx tsx tools/seviye-maci.ts [oyun-sayısı=20] [tam-ms=300]
import { Position } from '../src/chess/position.ts';
import { moveToUci, parseUciMove } from '../src/chess/notation.ts';
import { Searcher, START_FEN } from '../cengine/dist/cv-engine.mjs';
import { chooseMove, searchLimits, type BotLevel } from '../src/play/botLevel.ts';
import type { EngineInfo } from '../src/engine/types.ts';

const N = Number(process.argv[2] ?? 20);
const TAM_MS = Number(process.argv[3] ?? 300);
const s = new Searcher();

function pick(fen: string, moves: string[], level: BotLevel): string | null {
  const lim = searchLimits(level, level === 'tam' ? TAM_MS : 2000);
  const lines = new Map<number, EngineInfo>();
  s.clear();
  const out = s.search({ fen: START_FEN, moves }, { movetimeMs: lim.movetimeMs, maxNodes: lim.maxNodes, multipv: lim.multipv, maxDepth: 64 }, (l: any) => {
    const prev = lines.get(l.multipv);
    if (!prev || l.depth >= prev.depth) lines.set(l.multipv, { ...l, id: 0 });
  });
  const ls = [...lines.values()].sort((a, b) => a.multipv - b.multipv);
  return (ls.length ? chooseMove(ls, level) : null) ?? out.bestmove;
}

function play(white: BotLevel, black: BotLevel, seed: number): number {
  const pos = Position.fromFen(START_FEN);
  const moves: string[] = [];
  const keys = new Map<string, number>();
  // çeşitlilik: 2 rastgele açılış hamlesi
  let r = seed * 9301 + 49297;
  for (let i = 0; i < 2; i++) {
    const legal = pos.legalMoves();
    r = (r * 9301 + 49297) % 233280;
    const m = legal[r % legal.length];
    pos.makeMove(m);
    moves.push(moveToUci(m));
  }
  for (let ply = 0; ply < 300; ply++) {
    const st = pos.status();
    if (st.kind === 'checkmate') return st.winner === 0 ? 1 : 0;
    if (st.kind !== 'ongoing') return 0.5;
    const k = pos.key();
    keys.set(k, (keys.get(k) ?? 0) + 1);
    if (keys.get(k)! >= 3) return 0.5;
    const lvl = pos.turn === 0 ? white : black;
    const u = pick(pos.toFen(), moves, lvl);
    const m = u ? parseUciMove(pos, u) : null;
    if (m === null) return pos.turn === 0 ? 0 : 1;
    pos.makeMove(m);
    moves.push(u!);
  }
  return 0.5;
}

const pairs: [BotLevel, BotLevel][] = [['kolay', 'orta'], ['orta', 'zor'], ['zor', 'tam']];
for (const [a, b] of pairs) {
  let pa = 0;
  const t0 = Date.now();
  for (let g = 0; g < N; g++) {
    const res = g % 2 === 0 ? play(a, b, g >> 1) : 1 - play(b, a, g >> 1);
    pa += res;
  }
  const score = pa / N;
  const elo = score <= 0 ? -999 : score >= 1 ? 999 : Math.round(-400 * Math.log10(1 / score - 1));
  console.log(`${a} – ${b}: ${pa}/${N} (${(score * 100).toFixed(0)}%, ≈${elo} Elo) ${(Date.now() - t0) / 1000}s`);
}
