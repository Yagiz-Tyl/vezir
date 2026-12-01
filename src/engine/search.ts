// Dahili motor: yinelemeli derinleşen negamax (PVS) + aspirasyon pencereleri, transpozisyon tablosu,
// SEE'li sakin arama (şah kaçışlarıyla), boş hamle, ters vadeli/vadeli budama, LMR/LMP, MultiPV.
// Stockfish bulunamazsa yedek olarak kullanılır.
import { Position } from '../chess/position.ts';
import { moveToUci } from '../chess/notation.ts';
import {
  BISHOP, FLAG_CAPTURE, FLAG_EP, KING, KNIGHT, PAWN, QUEEN, ROOK,
  moveFlags, moveFrom, movePromo, moveTo, to64,
} from '../chess/types.ts';
import { evaluate } from './eval.ts';
import type { Score } from './types.ts';

export const INF = 32000;
export const MATE = 30000;
const MAX_PLY = 96;
const TT_BITS = 20;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const EXACT = 0;
const LOWER = 1;
const UPPER = 2;
const NO_EVAL = -32768;
const SINGULAR = false;

const SEE_VAL = [0, 100, 320, 330, 500, 900, 20000];
const KN = [33, 31, 18, 14, -33, -31, -18, -14];
const KG = [1, -1, 16, -16, 17, 15, -17, -15];
const DIAG = [17, 15, -17, -15];
const ORTH = [1, -1, 16, -16];

// LMR tablosu: [derinlik][hamle sırası]
const LMR: Int8Array[] = [];
for (let d = 0; d < 64; d++) {
  const row = new Int8Array(256);
  for (let i = 1; i < 256; i++) row[i] = d < 1 ? 0 : Math.max(0, Math.floor(0.6 + (Math.log(d) * Math.log(i)) / 2.0));
  LMR.push(row);
}

export interface SearchLimits {
  maxDepth: number;
  movetimeMs: number;
  multipv: number;
  /** Yalnızca test/arena için: bu kadar düğümden sonra dur (tekrarlanabilir karşılaştırma). */
  maxNodes?: number;
  /** Kökte aranmayacak hamleler (UCI). Alternatif hatları ana karardan ayrı aramak için. */
  excludeRoot?: string[];
}

export interface SearchLine {
  depth: number;
  multipv: number;
  score: Score;
  pv: string[];
  nodes: number;
  nps: number;
  timeMs: number;
}

export interface SearchOutcome {
  bestmove: string | null;
  depth: number;
  nodes: number;
}

export function scoreFromInternal(s: number): Score {
  if (s > MATE - MAX_PLY) return { mate: Math.ceil((MATE - s) / 2) };
  if (s < -MATE + MAX_PLY) return { mate: -Math.ceil((MATE + s) / 2) };
  return { cp: s };
}

export class Searcher {
  private pos!: Position;
  private nodes = 0;
  private stopped = false;
  private deadline = Infinity;
  private startTime = 0;
  private completedDepth = 0;
  private excluded: number[] = [];
  private excludedUci: string[] = [];
  private nodeLimit = Infinity;

  private readonly killers = new Int32Array(MAX_PLY * 2);
  private readonly history = new Int32Array(2 * 64 * 64);
  private readonly pvTable = new Int32Array(MAX_PLY * MAX_PLY);
  private readonly pvLen = new Int32Array(MAX_PLY);
  private readonly bufs = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(256));
  private readonly scoreBufs = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(256));
  private readonly evalStack = new Int16Array(MAX_PLY + 4);
  private readonly triedQuiets = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(64));

  private readonly ttHi = new Int32Array(TT_SIZE);
  private readonly ttMove = new Int32Array(TT_SIZE);
  private readonly ttScore = new Int16Array(TT_SIZE);
  private readonly ttDepth = new Int8Array(TT_SIZE).fill(-1);
  private readonly ttFlag = new Int8Array(TT_SIZE);
  private readonly ttEval = new Int16Array(TT_SIZE).fill(NO_EVAL);

  // Karşı hamle + devam (continuation) geçmişi: bir önceki hamleye göre sakin hamle sıralaması
  private readonly counter = new Int32Array(16 * 64);
  private readonly cont = new Int16Array(16 * 64 * 16 * 64);
  private readonly skipMove = new Int32Array(MAX_PLY + 4);
  /** Çağıranın zaten bildiği şah durumu (-1 bilinmiyor, 0/1): aynı konumda inCheck'i iki kez hesaplamamak için. */
  private kc = -1;
  private readonly mvPc = new Uint8Array(MAX_PLY + 4);
  // Değerlendirme önbelleği (konum anahtarı → statik değer)
  private readonly ecLo = new Int32Array(1 << 16);
  private readonly ecHi = new Int32Array(1 << 16);
  private readonly ecVal = new Int16Array(1 << 16);
  // Yakalama geçmişi: [taş 16][hedef 64][kurban 8]
  private readonly capHist = new Int16Array(16 * 64 * 8);
  private readonly triedCap = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(32));
  private readonly mvTo = new Uint8Array(MAX_PLY + 4);
  private readonly triedCont = Array.from({ length: MAX_PLY + 4 }, () => new Int32Array(64));

  private readonly scratch = new Int8Array(128);
  private readonly seeGain = new Int32Array(40);

  constructor(private readonly now: () => number = () => performance.now()) {}

  clear(): void {
    this.ttDepth.fill(-1);
    this.history.fill(0);
    this.killers.fill(0);
    this.counter.fill(0);
    this.ecLo.fill(0); this.ecHi.fill(0);
    this.capHist.fill(0);
    this.cont.fill(0);
  }

  search(root: Position, limits: SearchLimits, onLine: (line: SearchLine) => void = () => {}): SearchOutcome {
    this.pos = root.cloneWithHistory();
    this.nodes = 0;
    this.stopped = false;
    this.completedDepth = 0;
    this.startTime = this.now();
    this.deadline = this.startTime + limits.movetimeMs;
    this.nodeLimit = limits.maxNodes ?? Infinity;
    this.excludedUci = limits.excludeRoot ?? [];
    this.killers.fill(0);
    // Geçmiş tablosu aramalar arasında yumuşakça sönümlenir (tamamen silmek yerine)
    for (let i = 0; i < this.history.length; i++) this.history[i] >>= 2;
    for (let i = 0; i < this.cont.length; i++) this.cont[i] >>= 2;
    this.mvPc[0] = 0;
    this.skipMove.fill(0);
    this.kc = -1;

    const legal = this.pos.legalMoves().filter((m) => !this.excludedUci.includes(moveToUci(m)));
    if (legal.length === 0) return { bestmove: null, depth: 0, nodes: 0 };
    const lineCount = Math.max(1, Math.min(limits.multipv, legal.length));

    let bestmove: number = legal[0];
    let prevScore = 0;
    for (let depth = 1; depth <= limits.maxDepth && depth < MAX_PLY - 8; depth++) {
      const chosen: number[] = [];
      for (let k = 0; k < lineCount; k++) {
        this.excluded = chosen;
        let alpha = -INF;
        let beta = INF;
        let delta = 20;
        const useWindow = k === 0 && lineCount === 1 && depth >= 5 && Math.abs(prevScore) < MATE - 400;
        if (useWindow) {
          alpha = Math.max(-INF, prevScore - delta);
          beta = Math.min(INF, prevScore + delta);
        }
        let score = 0;
        for (;;) {
          score = this.negamax(depth, alpha, beta, 0, false);
          if (this.stopped) break;
          if (!useWindow || (score > alpha && score < beta)) break;
          if (score <= alpha) {
            beta = (alpha + beta) >> 1;
            alpha = Math.max(-INF, alpha - delta);
          } else {
            beta = Math.min(INF, beta + delta);
          }
          delta += delta >> 1;
          if (delta > 500) { alpha = -INF; beta = INF; }
        }
        if (this.stopped) break;
        const len = this.pvLen[0];
        if (len === 0) break;
        const move = this.pvTable[0];
        chosen.push(move);
        if (k === 0) { bestmove = move; prevScore = score; }

        const pv: string[] = [];
        for (let i = 0; i < len; i++) pv.push(moveToUci(this.pvTable[i]));
        const elapsed = Math.max(1, this.now() - this.startTime);
        onLine({
          depth,
          multipv: k + 1,
          score: scoreFromInternal(score),
          pv,
          nodes: this.nodes,
          nps: Math.round((this.nodes * 1000) / elapsed),
          timeMs: Math.round(elapsed),
        });
        if (k === 0) {
          // Mat bulundu: daha derine inmeye gerek yok (tek hat istenmişse)
          if (lineCount === 1 && score > MATE - MAX_PLY && depth >= 2 * (MATE - score) + 4) {
            this.completedDepth = depth;
            return { bestmove: moveToUci(legal.includes(bestmove) ? bestmove : legal[0]), depth, nodes: this.nodes };
          }
        }
      }
      if (this.stopped) break;
      this.completedDepth = depth;
      if (this.now() >= this.deadline || this.nodes >= this.nodeLimit) break;
    }
    // Son güvenlik ağı: kök hamlesi her zaman yasal hamleler listesinden olmalı
    if (!legal.includes(bestmove)) bestmove = legal[0];
    return { bestmove: moveToUci(bestmove), depth: this.completedDepth, nodes: this.nodes };
  }

  // ------------------------------------------------------------------ Zaman
  private checkTime(): void {
    if (this.completedDepth >= 1 && (this.nodes >= this.nodeLimit || this.now() >= this.deadline)) this.stopped = true;
  }

  // -------------------------------------------------------------------- SEE
  /** `color` tarafının `sq` karesine en değersiz saldıranı (scratch tahtasında); yoksa -1. */
  private lva(sq: number, color: number): number {
    const b = this.scratch;
    const c = color << 3;
    let s: number;
    if (color === 0) {
      s = sq - 15; if (!(s & 0x88) && b[s] === PAWN) return s;
      s = sq - 17; if (!(s & 0x88) && b[s] === PAWN) return s;
    } else {
      s = sq + 15; if (!(s & 0x88) && b[s] === (PAWN | 8)) return s;
      s = sq + 17; if (!(s & 0x88) && b[s] === (PAWN | 8)) return s;
    }
    for (let i = 0; i < 8; i++) {
      s = sq + KN[i];
      if (!(s & 0x88) && b[s] === (KNIGHT | c)) return s;
    }
    let queen = -1;
    for (let i = 0; i < 4; i++) {
      const d = DIAG[i];
      s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (BISHOP | c)) return s;
          if (p === (QUEEN | c)) queen = s;
          break;
        }
        s += d;
      }
    }
    for (let i = 0; i < 4; i++) {
      const d = ORTH[i];
      s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (ROOK | c)) return s;
          if (p === (QUEEN | c)) queen = s;
          break;
        }
        s += d;
      }
    }
    if (queen >= 0) return queen;
    for (let i = 0; i < 8; i++) {
      s = sq + KG[i];
      if (!(s & 0x88) && b[s] === (KING | c)) return s;
    }
    return -1;
  }

  /** Yakalama hamlesinin statik takas değeri (santipiyon, hamle yapan taraf için). */
  private see(m: number): number {
    const sb = this.scratch;
    sb.set(this.pos.board);
    const from = moveFrom(m);
    const to = moveTo(m);
    const mover = sb[from];
    const g = this.seeGain;
    const ep = (moveFlags(m) & FLAG_EP) !== 0;
    g[0] = ep ? 100 : SEE_VAL[sb[to] & 7];
    let attackerVal = SEE_VAL[mover & 7];
    sb[from] = 0;
    sb[to] = mover;
    if (ep) sb[(from & 0x70) | (to & 7)] = 0;
    let side = (mover >> 3) ^ 1;
    let d = 0;
    while (d < 30) {
      const s = this.lva(to, side);
      if (s < 0) break;
      const piece = sb[s];
      if ((piece & 7) === KING) {
        // Şah ancak başka saldıran kalmadıysa alabilir
        sb[s] = 0;
        const other = this.lva(to, side ^ 1);
        sb[s] = piece;
        if (other >= 0) break;
      }
      d++;
      g[d] = attackerVal - g[d - 1];
      attackerVal = SEE_VAL[piece & 7];
      sb[s] = 0;
      sb[to] = piece;
      side ^= 1;
    }
    while (d > 0) {
      const x = -g[d - 1];
      g[d - 1] = -(x > g[d] ? x : g[d]);
      d--;
    }
    return g[0];
  }

  // ------------------------------------------------------------- Hamle sırası
  private scoreMove(m: number, ttMove: number, ply: number, ctx: number, counterMove: number): number {
    if (m === ttMove) return 2_000_000;
    const flags = moveFlags(m);
    const b = this.pos.board;
    if (flags & FLAG_CAPTURE) {
      const victim = flags & FLAG_EP ? PAWN : b[moveTo(m)] & 7;
      const attacker = b[moveFrom(m)] & 7;
      const mvv = victim * 16 - attacker;
      const ch = this.capHist[this.capIndex(m)] >> 3;
      if (victim < attacker && !movePromo(m) && this.see(m) < 0) return -1_000_000 + mvv * 2048 + ch;
      return 1_000_000 + mvv * 2048 + ch;
    }
    const promo = movePromo(m);
    if (promo) return promo === QUEEN ? 950_000 : -900_000 + promo;
    if (m === this.killers[ply * 2]) return 800_000;
    if (m === this.killers[ply * 2 + 1]) return 700_000;
    if (m === counterMove) return 650_000;
    let h = this.history[this.histIndex(m)];
    if (ctx >= 0) h += this.cont[ctx + (b[moveFrom(m)] & 15) * 64 + to64(moveTo(m))];
    return h;
  }

  private evalC(pos: Position): number {
    const i = pos.hashLo & 0xffff;
    if (this.ecLo[i] === pos.hashLo && this.ecHi[i] === pos.hashHi) return this.ecVal[i];
    const v = evaluate(pos);
    this.ecLo[i] = pos.hashLo; this.ecHi[i] = pos.hashHi; this.ecVal[i] = v;
    return v;
  }

  private capIndex(m: number): number {
    const b = this.pos.board;
    const victim = moveFlags(m) & FLAG_EP ? PAWN : b[moveTo(m)] & 7;
    return ((b[moveFrom(m)] & 15) * 64 + to64(moveTo(m))) * 8 + victim;
  }

  private updateCap(idx: number, bonus: number): void {
    const h = this.capHist[idx];
    const bb = bonus * 16;
    this.capHist[idx] = h + bb - ((h * Math.abs(bb)) >> 14);
  }

  private histIndex(m: number): number {
    return (this.pos.turn * 64 + to64(moveFrom(m))) * 64 + to64(moveTo(m));
  }

  private updateHistory(idx: number, bonus: number): void {
    const h = this.history[idx];
    this.history[idx] = h + bonus - ((h * Math.abs(bonus)) >> 14);
  }

  private hasNonPawnMaterial(color: number): boolean {
    const b = this.pos.board;
    const c = color << 3;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = b[(r << 4) | f];
        if (p && (p & 8) === c && (p & 7) > PAWN && (p & 7) < 6) return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------ Sakin arama
  private quiesce(alpha: number, beta: number, ply: number, qd: number, known = -1): number {
    if ((++this.nodes & 1023) === 0) this.checkTime();
    if (this.stopped) return 0;
    const pos = this.pos;
    if (ply >= MAX_PLY - 2) return evaluate(pos);
    const inCheck = qd < 6 && (known >= 0 ? known === 1 : pos.inCheck());
    const qIdx = pos.hashLo & TT_MASK;
    let qHit = false;
    if (this.ttDepth[qIdx] >= 0 && this.ttHi[qIdx] === pos.hashHi) {
      qHit = true;
      if (beta - alpha === 1) {
        let ts = this.ttScore[qIdx];
        if (ts > MATE - MAX_PLY) ts -= ply;
        else if (ts < -MATE + MAX_PLY) ts += ply;
        const fl = this.ttFlag[qIdx];
        if (fl === EXACT || (fl === LOWER && ts >= beta) || (fl === UPPER && ts <= alpha)) return ts;
      }
    }
    const alphaStart = alpha;
    let stand = -INF;
    if (!inCheck) {
      const te = qHit ? this.ttEval[qIdx] : NO_EVAL;
      stand = te !== NO_EVAL ? te : this.evalC(pos);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
    }

    const moves = this.bufs[ply];
    const scores = this.scoreBufs[ply];
    const n = pos.generate(moves, !inCheck);
    const b = pos.board;
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const flags = moveFlags(m);
      if (flags & FLAG_CAPTURE) {
        const victim = flags & FLAG_EP ? PAWN : b[moveTo(m)] & 7;
        scores[i] = victim * 16 - (b[moveFrom(m)] & 7) + (movePromo(m) ? 100 : 0) + 1000;
      } else scores[i] = movePromo(m) ? 900 : 0;
    }
    let legal = 0;
    let best = inCheck ? -INF : stand;
    for (let i = 0; i < n; i++) {
      let bi = i;
      for (let j = i + 1; j < n; j++) if (scores[j] > scores[bi]) bi = j;
      if (bi !== i) {
        const tm = moves[i]; moves[i] = moves[bi]; moves[bi] = tm;
        const ts = scores[i]; scores[i] = scores[bi]; scores[bi] = ts;
      }
      const m = moves[i];
      if (!inCheck) {
        const flags = moveFlags(m);
        const promo = movePromo(m);
        const victim = flags & FLAG_EP ? PAWN : b[moveTo(m)] & 7;
        if (!promo && stand + SEE_VAL[victim] + 200 < alpha) continue; // delta budaması
        if (!promo && victim < (b[moveFrom(m)] & 7) && this.see(m) < 0) continue; // kaybeden takas
      }
      if (!pos.makeMove(m, qd < 6 && !inCheck)) continue;
      legal++;
      const s = -this.quiesce(-beta, -alpha, ply + 1, qd + 1, qd + 1 < 6 ? (pos.lastMoveGivesCheck() ? 1 : 0) : -1);
      pos.unmakeMove();
      if (this.stopped) return 0;
      if (s > best) best = s;
      if (s > alpha) {
        alpha = s;
        if (s >= beta) return s;
      }
    }
    if (inCheck && legal === 0) return -MATE + ply;
    const res = best > alpha ? best : alpha;
    // Sakin arama sonucunu (derinlik 0) yalnızca boş/derinlik-0 yuvalara yaz: derin girdileri ezme
    if (this.ttDepth[qIdx] <= 0) {
      let st = res;
      if (st > MATE - MAX_PLY) st += ply;
      else if (st < -MATE + MAX_PLY) st -= ply;
      if (this.ttDepth[qIdx] < 0 || this.ttHi[qIdx] !== pos.hashHi) this.ttMove[qIdx] = 0;
      this.ttHi[qIdx] = pos.hashHi;
      this.ttScore[qIdx] = st;
      this.ttDepth[qIdx] = 0;
      this.ttFlag[qIdx] = res <= alphaStart ? UPPER : res >= beta ? LOWER : EXACT;
      this.ttEval[qIdx] = stand === -INF ? NO_EVAL : stand;
    }
    return res;
  }

  // ----------------------------------------------------------------- Negamax
  private negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    // Çağıranın bildirdiği şah durumu İLK satırda okunup sıfırlanır: aşağıdaki erken dönüşlerden biri
    // tetiklenirse eski değer bir sonraki düğüme "sızmamalı" (sızarsa şahtayken yasadışı hamle aranabilir).
    const knownCheck = ply === 0 ? -1 : this.kc;
    this.kc = -1;
    this.pvLen[ply] = ply;
    if ((++this.nodes & 1023) === 0) this.checkTime();
    if (this.stopped) return 0;
    const pos = this.pos;

    if (ply > 0) {
      if (pos.halfmove >= 100 || pos.isRepetition()) return 0;
      if (alpha < -MATE + ply) alpha = -MATE + ply;
      if (beta > MATE - ply - 1) beta = MATE - ply - 1;
      if (alpha >= beta) return alpha;
    }

    const inCheck = knownCheck >= 0 ? knownCheck === 1 : pos.inCheck();
    if (inCheck) depth++;
    if (depth <= 0 || ply >= MAX_PLY - 8) return this.quiesce(alpha, beta, ply, 0, inCheck ? 1 : 0);

    const pvNode = beta - alpha > 1;
    const skipM = this.skipMove[ply];
    let ttMove = 0;
    let ttHit = false;
    const idx = pos.hashLo & TT_MASK;
    if (this.ttDepth[idx] >= 0 && this.ttHi[idx] === pos.hashHi) {
      ttMove = this.ttMove[idx];
      ttHit = true;
      if (ply > 0 && !pvNode && !skipM && this.ttDepth[idx] >= depth) {
        let s = this.ttScore[idx];
        if (s > MATE - MAX_PLY) s -= ply;
        else if (s < -MATE + MAX_PLY) s += ply;
        const flag = this.ttFlag[idx];
        if (flag === EXACT) return s;
        if (flag === LOWER && s >= beta) return s;
        if (flag === UPPER && s <= alpha) return s;
      }
    }

    let staticEval = -INF;
    let improving = false;
    if (!inCheck) {
      const te = this.ttDepth[idx] >= 0 && this.ttHi[idx] === pos.hashHi ? this.ttEval[idx] : NO_EVAL;
      staticEval = te !== NO_EVAL ? te : this.evalC(pos);
      this.evalStack[ply] = staticEval;
      improving = ply >= 2 && this.evalStack[ply - 2] > -INF && staticEval > this.evalStack[ply - 2];
    } else {
      this.evalStack[ply] = -INF;
    }

    if (!inCheck && !pvNode && ply > 0) {
      // Razoring: çok kötü statik değerde sakin aramaya geç
      if (depth === 1 && staticEval + 280 <= alpha) {
        const q = this.quiesce(alpha, alpha + 1, ply, 0, 0);
        if (this.stopped) return 0;
        if (q <= alpha) return q;
      }
      // Ters vadeli budama
      if (depth <= 6 && staticEval - (improving ? 85 : 110) * depth >= beta && Math.abs(beta) < MATE - 200) {
        return staticEval - (improving ? 85 : 110) * depth;
      }
      // Boş hamle budaması
      if (allowNull && depth >= 3 && staticEval >= beta && this.hasNonPawnMaterial(pos.turn)) {
        const R = 2 + (depth >= 6 ? 1 : 0) + (depth >= 10 ? 1 : 0) + Math.min(2, Math.floor((staticEval - beta) / 200));
        pos.makeNull();
        this.mvPc[ply + 1] = 0;
        this.kc = 0;
        const s = -this.negamax(depth - 1 - R, -beta, -beta + 1, ply + 1, false);
        pos.unmakeNull();
        if (this.stopped) return 0;
        if (s >= beta) return s > MATE - MAX_PLY ? beta : s;
      }
    }

    // Dahili yinelemeli derinleşme azaltması: TT hamlesi yoksa bir kademe daha sığ ara
    if (ttMove === 0 && depth >= 5 && pvNode === false) depth--;

    const moves = this.bufs[ply];
    const scores = this.scoreBufs[ply];
    const n = pos.generate(moves);
    const prevPc = this.mvPc[ply];
    const ctx = prevPc ? (prevPc * 64 + this.mvTo[ply]) * 1024 : -1;
    const counterMove = prevPc ? this.counter[prevPc * 64 + this.mvTo[ply]] : 0;
    for (let i = 0; i < n; i++) scores[i] = this.scoreMove(moves[i], ttMove, ply, ctx, counterMove);

    const alphaOrig = alpha;
    let bestScore = -INF;
    let bestMove = 0;
    let legal = 0;
    const tried = this.triedQuiets[ply];
    const triedC = this.triedCont[ply];
    const tCap = this.triedCap[ply];
    let capN = 0;
    let triedN = 0;
    const turnBefore = pos.turn;

    for (let i = 0; i < n; i++) {
      let bi = i;
      for (let j = i + 1; j < n; j++) if (scores[j] > scores[bi]) bi = j;
      if (bi !== i) {
        const tm = moves[i]; moves[i] = moves[bi]; moves[bi] = tm;
        const ts = scores[i]; scores[i] = scores[bi]; scores[bi] = ts;
      }
      const m = moves[i];
      if (skipM && m === skipM) continue;
      if (ply === 0) {
        if (this.excluded.length && this.excluded.includes(m)) continue;
        if (this.excludedUci.length && this.excludedUci.includes(moveToUci(m))) continue;
      }
      const hIdx = this.histIndex(m);
      const flags = moveFlags(m);
      const quiet = !(flags & FLAG_CAPTURE) && !movePromo(m);
      const mPc = pos.board[moveFrom(m)] & 15;
      const mTo = to64(moveTo(m));
      const cIdx = ctx >= 0 ? ctx + mPc * 64 + mTo : -1;
      const capI = flags & FLAG_CAPTURE ? this.capIndex(m) : -1;
      // SEE'ye göre kaybeden hamleler (makeMove'dan önce; şah çekenler aşağıda muaf)
      let badSee = false;
      if (!pvNode && !inCheck && depth <= 6 && legal > 0 && bestScore > -MATE + MAX_PLY) {
        if (quiet) {
          // Ucuz yaklaşım: piyon olmayan taşı rakip piyonun vurduğu kareye götüren sakin hamle (SEE kesin < 0)
          const to = moveTo(m);
          if ((pos.board[moveFrom(m)] & 7) > PAWN && depth <= 5) {
            const ep = PAWN | ((pos.turn ^ 1) << 3);
            const b = pos.board;
            if (pos.turn === 0) badSee = (!((to + 15) & 0x88) && b[to + 15] === ep) || (!((to + 17) & 0x88) && b[to + 17] === ep);
            else badSee = (!((to - 15) & 0x88) && b[to - 15] === ep) || (!((to - 17) & 0x88) && b[to - 17] === ep);
          }
        }
        else if (scores[i] < 0) badSee = depth <= 4;
      }

      // Tekil (singular) uzatma: TT hamlesi diğerlerinden belirgin biçimde iyi mi?
      let ext = 0;
      if (SINGULAR && legal === 0 && m === ttMove && ttHit && !skipM && ply > 0 && depth >= 8 &&
          this.ttFlag[idx] !== UPPER && this.ttDepth[idx] >= depth - 3 && Math.abs(this.ttScore[idx]) < MATE - MAX_PLY) {
        const sBeta = this.ttScore[idx] - 2 * depth;
        const savedM = moves.slice(0, n);
        const savedS = scores.slice(0, n);
        this.skipMove[ply] = m;
        this.kc = inCheck ? 1 : 0;
        const sv = this.negamax((depth - 1) >> 1, sBeta - 1, sBeta, ply, false);
        this.skipMove[ply] = 0;
        moves.set(savedM);
        scores.set(savedS);
        this.pvLen[ply] = ply;
        if (this.stopped) return 0;
        if (sv < sBeta) ext = 1;
        else if (sBeta >= beta) return sBeta; // çoklu kesme
      }

      if (!pos.makeMove(m, !inCheck)) continue;
      legal++;
      const givesCheck = pos.lastMoveGivesCheck();
      const gc = givesCheck ? 1 : 0;
      if (badSee && !givesCheck) { pos.unmakeMove(); continue; }

      // Geç hamle budaması (LMP) — yalnızca sakin, şah çekmeyen hamleler, PV dışı, şahta değil
      if (quiet && !pvNode && !inCheck && !givesCheck && depth <= 4 && legal > 1 && bestScore > -MATE + MAX_PLY &&
          legal > ((3 + depth * depth) >> (improving ? 0 : 1))) {
        pos.unmakeMove();
        continue;
      }

      // Vadeli budama: sakin, şah çekmeyen hamle, değerlendirme alfanın çok altında
      if (quiet && !pvNode && !inCheck && !givesCheck && depth <= 4 && legal > 1 &&
          bestScore > -MATE + MAX_PLY && staticEval + 90 + 90 * depth <= alpha) {
        pos.unmakeMove();
        continue;
      }

      this.mvPc[ply + 1] = mPc;
      this.mvTo[ply + 1] = mTo;
      let score: number;
      if (legal === 1) {
        this.kc = gc;
        score = -this.negamax(depth - 1 + ext, -beta, -alpha, ply + 1, true);
      } else {
        let r = 0;
        if (depth >= 3 && legal > 1 && !inCheck && !givesCheck && (quiet || scores[i] < 0)) {
          r = LMR[depth > 63 ? 63 : depth][legal > 255 ? 255 : legal];
          if (pvNode) r--;
          if (!improving) r++;
          if (m === this.killers[ply * 2] || m === this.killers[ply * 2 + 1]) r--;
          if (quiet) r -= Math.trunc((this.history[hIdx] + (cIdx >= 0 ? this.cont[cIdx] : 0)) / 6000);
          if (r < 0) r = 0;
          if (r > depth - 2) r = depth - 2;
        }
        this.kc = gc;
        score = -this.negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && r > 0) { this.kc = gc; score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true); }
        if (score > alpha && score < beta) { this.kc = gc; score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true); }
      }
      pos.unmakeMove();
      if (this.stopped) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          const base = ply * MAX_PLY;
          this.pvTable[base + ply] = m;
          const childLen = this.pvLen[ply + 1];
          for (let k = ply + 1; k < childLen; k++) this.pvTable[base + k] = this.pvTable[(ply + 1) * MAX_PLY + k];
          this.pvLen[ply] = childLen;
          if (score >= beta) {
            if (quiet) {
              if (this.killers[ply * 2] !== m) {
                this.killers[ply * 2 + 1] = this.killers[ply * 2];
                this.killers[ply * 2] = m;
              }
              const bonus = Math.min(depth * depth, 400);
              this.updateHistoryAt(turnBefore, hIdx, bonus);
              for (let t = 0; t < triedN; t++) this.updateHistoryAt(turnBefore, tried[t], -bonus);
              if (prevPc) this.counter[prevPc * 64 + this.mvTo[ply]] = m;
              if (cIdx >= 0) this.updateCont(cIdx, bonus);
              for (let t = 0; t < triedN; t++) if (triedC[t] >= 0) this.updateCont(triedC[t], -bonus);
            }
            const cb = Math.min(depth * depth, 400);
            if (capI >= 0) this.updateCap(capI, cb);
            for (let t = 0; t < capN; t++) this.updateCap(tCap[t], -cb);
            break;
          }
        }
      }
      if (quiet && triedN < 64) { triedC[triedN] = cIdx; tried[triedN++] = hIdx; }
      else if (capI >= 0 && capN < 32) tCap[capN++] = capI;
    }

    if (legal === 0) {
      if (skipM) return alpha;
      if (ply === 0) return 0;
      return inCheck ? -MATE + ply : 0;
    }

    // Transpozisyon tablosuna yaz
    let stored = bestScore;
    if (stored > MATE - MAX_PLY) stored += ply;
    else if (stored < -MATE + MAX_PLY) stored -= ply;
    if (!skipM && (this.ttDepth[idx] < 0 || this.ttHi[idx] !== pos.hashHi || depth >= this.ttDepth[idx])) {
      this.ttHi[idx] = pos.hashHi;
      this.ttMove[idx] = bestMove;
      this.ttScore[idx] = stored;
      this.ttDepth[idx] = depth > 100 ? 100 : depth;
      this.ttFlag[idx] = bestScore <= alphaOrig ? UPPER : bestScore >= beta ? LOWER : EXACT;
      this.ttEval[idx] = staticEval === -INF ? NO_EVAL : staticEval;
    }
    return bestScore;
  }

  private updateCont(idx: number, bonus: number): void {
    const h = this.cont[idx];
    const b = bonus * 16;
    this.cont[idx] = h + b - ((h * Math.abs(b)) >> 14);
  }

  private updateHistoryAt(_turn: number, idx: number, bonus: number): void {
    const h = this.history[idx];
    this.history[idx] = h + bonus * 16 - ((h * Math.abs(bonus * 16)) >> 14);
  }
}
