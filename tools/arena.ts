// Motor arenası: iki motor sürümünü (iki src klasörü) aynı açılışlardan, renk değiştirerek oynatır.
//   tsx tools/arena.ts --a /tmp/engines/v1 --b ./src --ms 100 --shard 0/2 --out /tmp/arena/x.json
// Her sürüm kendi Position/Searcher'ını yükler; taraflar yalnızca FEN ve UCI hamle metni ile konuşur.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OPENING_LINES } from './openings.ts';

interface Eng {
  parse(fen: string): unknown;
  newSearcher(): { search(root: unknown, limits: unknown, onLine: (l: any) => void): { bestmove: string | null } };
}

async function loadMod(dir: string): Promise<any> {
  const abs = path.resolve(dir);
  if (abs.endsWith('.mjs')) return import(pathToFileURL(abs).href); // paketlenmiş motor (hızlı)
  const pos = await import(pathToFileURL(path.join(abs, 'chess/position.ts')).href);
  const srch = await import(pathToFileURL(path.join(abs, 'engine/search.ts')).href);
  const nota = await import(pathToFileURL(path.join(abs, 'chess/notation.ts')).href);
  const types = await import(pathToFileURL(path.join(abs, 'chess/types.ts')).href);
  return { Position: pos.Position, Searcher: srch.Searcher, parseUciMove: nota.parseUciMove, moveToUci: nota.moveToUci, START_FEN: types.START_FEN };
}
async function load(dir: string): Promise<Eng> {
  const m = await loadMod(dir);
  return {
    parse: (fen) => {
      const r = m.Position.parseFen(fen);
      if (!r.ok) throw new Error('FEN ' + fen);
      return r.position;
    },
    newSearcher: () => new m.Searcher(),
  };
}

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
const A = await load(args.get('a')!);
const B = await load(args.get('b')!);
const ms = Number(args.get('ms') ?? 100);
const nodes = args.has('nodes') ? Number(args.get('nodes')) : undefined;
const [shardK, shardN] = (args.get('shard') ?? '0/1').split('/').map(Number);
const maxGames = Number(args.get('games') ?? 1e9);
const out = args.get('out');

// Tarafsız kural denetçisi: B'nin kuralları (perft ile doğrulanmış)
const BM = await loadMod(args.get('b')!);
const { Position, parseUciMove, moveToUci, START_FEN } = BM;

interface GameResult {
  idx: number;
  aWhite: boolean;
  result: 'a' | 'b' | 'draw';
  plies: number;
  reason: string;
  moves: string[];
  opening: string;
}

function playGame(idx: number, line: string[], aWhite: boolean): GameResult {
  const pos = Position.fromFen(START_FEN);
  const moves: string[] = [];
  const seen = new Map<string, number>();
  const bump = () => {
    const k = pos.key();
    seen.set(k, (seen.get(k) ?? 0) + 1);
    return seen.get(k)!;
  };
  bump();
  for (const u of line) {
    const m = parseUciMove(pos, u);
    if (m == null || !pos.makeMove(m)) throw new Error('açılış hamlesi yasadışı: ' + u);
    moves.push(u);
    bump();
  }
  const sa = A.newSearcher();
  const sb = B.newSearcher();
  const finish = (result: 'a' | 'b' | 'draw', reason: string): GameResult => ({ idx, aWhite, result, plies: moves.length, reason, moves, opening: line.join(' ') });
  let winStreak = 0;
  let winSign = 0;
  let drawStreak = 0;

  for (let ply = moves.length; ply < 240; ply++) {
    const st = pos.status();
    if (st.kind === 'checkmate') {
      const winnerIsWhite = st.winner === 0;
      return finish(winnerIsWhite === aWhite ? 'a' : 'b', 'mat');
    }
    if (st.kind !== 'ongoing') return finish('draw', st.kind === 'draw' ? st.reason : st.kind);
    if (seen.get(pos.key())! >= 3) return finish('draw', 'tekrar');

    const whiteToMove = pos.turn === 0;
    const aToMove = whiteToMove === aWhite;
    const eng = aToMove ? A : B;
    const searcher = aToMove ? sa : sb;
    const root = eng.parse(pos.toFen());
    let lastScore = 0;
    let lastDepth = -1;
    const res = searcher.search(root, { maxDepth: 40, movetimeMs: nodes ? 1e9 : ms, multipv: 1, maxNodes: nodes }, (l) => {
      if (l.multipv === 1 && l.depth >= lastDepth) {
        lastDepth = l.depth;
        lastScore = l.score.mate !== undefined ? (l.score.mate > 0 ? 30000 : -30000) : l.score.cp;
      }
    });
    if (!res.bestmove) return finish('draw', 'hamle yok');
    const m = parseUciMove(pos, res.bestmove);
    if (m == null || !pos.makeMove(m)) {
      // Yasadışı hamle üreten motor maçı kaybeder (ciddi hata göstergesi)
      return finish(aToMove ? 'b' : 'a', 'YASADIŞI ' + res.bestmove);
    }
    moves.push(res.bestmove);
    bump();

    // Sonuç ilanı (hız için): iki taraf da uzun süre büyük üstünlük gösteriyorsa
    const whiteScore = whiteToMove ? lastScore : -lastScore;
    const sign = whiteScore > 900 ? 1 : whiteScore < -900 ? -1 : 0;
    if (sign !== 0 && sign === winSign) winStreak++;
    else {
      winStreak = sign !== 0 ? 1 : 0;
      winSign = sign;
    }
    if (winStreak >= 6) return finish(winSign === 1 === aWhite ? 'a' : 'b', 'ilan-üstünlük');
    drawStreak = Math.abs(whiteScore) < 12 && ply > 70 ? drawStreak + 1 : 0;
    if (drawStreak >= 16) return finish('draw', 'ilan-denge');
  }
  return finish('draw', 'uzun');
}

// Tohumlu çeşitlendirme: kitap hattının sonuna, B motorunun en iyi 4 hamlesi arasından (≤60 cp fark) rastgele birkaç ply ekler.
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function diversify(line: string[], seed: number, plies: number): string[] {
  const rnd = mulberry(seed);
  const pos = Position.fromFen(START_FEN);
  const out = [...line];
  for (const u of line) pos.makeMove(parseUciMove(pos, u)!);
  const s = B.newSearcher();
  for (let i = 0; i < plies; i++) {
    if (pos.status().kind !== 'ongoing') break;
    const best = new Map<number, { cp: number; mv: string }>();
    s.search(B.parse(pos.toFen()), { maxDepth: 12, movetimeMs: 1e9, multipv: 4, maxNodes: 4000 }, (l: any) => {
      best.set(l.multipv, { cp: l.score.mate !== undefined ? (l.score.mate > 0 ? 9999 : -9999) : l.score.cp, mv: l.pv[0] });
    });
    const arr = [...best.entries()].sort((x, y) => x[0] - y[0]).map((e) => e[1]);
    if (!arr.length) break;
    const top = arr[0].cp;
    const ok = arr.filter((e) => Math.abs(e.cp) < 400 && top - e.cp <= 60);
    const pick = (ok.length ? ok : [arr[0]])[Math.floor(rnd() * (ok.length ? ok.length : 1))];
    const m = parseUciMove(pos, pick.mv)!;
    pos.makeMove(m);
    out.push(pick.mv);
  }
  return out;
}

const games: GameResult[] = [];
const rounds = Number(args.get('rounds') ?? 1);
const divPlies = Number(args.get('divplies') ?? 4);
let n = 0;
outer: for (let round = Number(args.get('roundstart') ?? 0); round < rounds; round++) {
  for (let i = 0; i < OPENING_LINES.length; i++) {
    const line = round === 0 && !args.has('alwaysdiv') ? OPENING_LINES[i] : diversify(OPENING_LINES[i], round * 1000 + i + 17, divPlies);
    for (const aWhite of [true, false]) {
      const gi = n++;
      if (gi % shardN !== shardK) continue;
      if (games.length >= maxGames) break outer;
      const g = playGame(gi, line, aWhite);
      games.push(g);
      const aw = games.filter((x) => x.result === 'a').length;
      const bw = games.filter((x) => x.result === 'b').length;
      const dr = games.length - aw - bw;
      process.stderr.write(`\r[${shardK}/${shardN}] ${games.length} oyun  A:${aw} B:${bw} =:${dr}   `);
    }
  }
}
const aw = games.filter((x) => x.result === 'a').length;
const bw = games.filter((x) => x.result === 'b').length;
const dr = games.length - aw - bw;
process.stderr.write('\n');
console.log(JSON.stringify({ a: aw, b: bw, draw: dr, games: games.length }));
if (out) {
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ a: aw, b: bw, draw: dr, games }, null, 0));
}
