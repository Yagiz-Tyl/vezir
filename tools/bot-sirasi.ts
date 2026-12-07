// Bot kadrosunun sırası doğru mu? Komşu botları birbirine karşı oynatır (her bot bir öncekini yenmeli).
// (Motor değişikliği değil; yalnız uygulamanın zorluk ayarının kontrolü.)
//   npx tsx tools/bot-sirasi.ts [oyun-sayısı=16] [en-çok-ms=800] [başlangıç-botu]
import { Position } from '../src/chess/position.ts';
import { moveToUci, parseUciMove } from '../src/chess/notation.ts';
import { Searcher, START_FEN } from '../cengine/dist/cv-engine.mjs';
import { chooseMove, searchLimits } from '../src/play/botLevel.ts';
import { BOTS, type BotDef } from '../src/bots/roster.ts';
import type { EngineInfo } from '../src/engine/types.ts';

const N = Number(process.argv[2] ?? 16);
const MAX_MS = Number(process.argv[3] ?? 800);
const FROM = process.argv[4] ?? BOTS[0].id;
const s = new Searcher();

function pick(moves: string[], bot: BotDef): string | null {
  const lim = searchLimits(bot.spec, Math.min(bot.spec.untimedMs, MAX_MS));
  const lines = new Map<number, EngineInfo>();
  s.clear();
  const out = s.search({ fen: START_FEN, moves }, { movetimeMs: lim.movetimeMs, maxNodes: lim.maxNodes, multipv: lim.multipv, maxDepth: 64 }, (l: any) => {
    const prev = lines.get(l.multipv);
    if (!prev || l.depth >= prev.depth) lines.set(l.multipv, { ...l, id: 0 });
  });
  const ls = [...lines.values()].sort((a, b) => a.multipv - b.multipv);
  return (ls.length ? chooseMove(ls, bot.spec) : null) ?? out.bestmove;
}

function play(white: BotDef, black: BotDef, seed: number): number {
  const pos = Position.fromFen(START_FEN);
  const moves: string[] = [];
  const keys = new Map<string, number>();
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
    const u = pick(moves, pos.turn === 0 ? white : black);
    const m = u ? parseUciMove(pos, u) : null;
    if (m === null) return pos.turn === 0 ? 0 : 1;
    pos.makeMove(m);
    moves.push(u!);
  }
  return 0.5;
}

const start = Math.max(0, BOTS.findIndex((b) => b.id === FROM));
for (let i = start; i + 1 < BOTS.length; i++) {
  const a = BOTS[i];
  const b = BOTS[i + 1];
  let pb = 0;
  const t0 = Date.now();
  for (let g = 0; g < N; g++) pb += g % 2 === 0 ? play(b, a, g >> 1) : 1 - play(a, b, g >> 1);
  const score = pb / N;
  const elo = score <= 0 ? -999 : score >= 1 ? 999 : Math.round(-400 * Math.log10(1 / score - 1));
  console.log(`${b.id} – ${a.id}: ${pb}/${N} (%${(score * 100).toFixed(0)}, ≈${elo > 0 ? '+' : ''}${elo} Elo) ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
}
