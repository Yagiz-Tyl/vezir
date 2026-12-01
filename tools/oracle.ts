// Bağımsız "kâhin": yalnızca malzeme + mat bilen, tam genişlikte alfa-beta ve yakalama sakin araması.
// Motorun kendi arama/değerlendirme koduyla hiçbir ortak yanı yok (yalnızca perft ile doğrulanmış hamle üretecini kullanır).
// Değerler "hamle sırası olan taraf için, bu hamleden sonra kazanılan net malzeme" (centipawn); mat = ±MATE.
import { Position } from '../src/chess/position.ts';
import { FLAG_CAPTURE, FLAG_EP, PAWN, PIECE_VALUE, moveFlags, moveTo, movePromo } from '../src/chess/types.ts';

export const MATE = 100000;
const VAL = [0, 100, 320, 330, 500, 900, 0];

export class Oracle {
  nodes = 0;
  private bufs = Array.from({ length: 80 }, () => new Int32Array(256));
  private sc = Array.from({ length: 80 }, () => new Int32Array(256));
  constructor(private pos: Position) {}

  private gain(m: number): number {
    const f = moveFlags(m);
    let g = 0;
    if (f & FLAG_CAPTURE) g += f & FLAG_EP ? 100 : VAL[this.pos.board[moveTo(m)] & 7];
    const p = movePromo(m);
    if (p) g += VAL[p] - 100;
    return g;
  }

  private order(n: number, ply: number): void {
    const moves = this.bufs[ply], sc = this.sc[ply];
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const f = moveFlags(m);
      sc[i] = f & FLAG_CAPTURE ? 10 * (f & FLAG_EP ? 100 : VAL[this.pos.board[moveTo(m)] & 7]) - VAL[this.pos.board[m & 127] & 7] / 10 : movePromo(m) ? 5000 : 0;
    }
    for (let i = 0; i < n; i++) { // seçmeli sıralama (n küçük)
      let b = i;
      for (let j = i + 1; j < n; j++) if (sc[j] > sc[b]) b = j;
      if (b !== i) { const tm = moves[i]; moves[i] = moves[b]; moves[b] = tm; const ts = sc[i]; sc[i] = sc[b]; sc[b] = ts; }
    }
  }

  private qs(alpha: number, beta: number, ply: number): number {
    this.nodes++;
    const pos = this.pos;
    const check = pos.inCheck();
    if (!check) {
      if (0 >= beta) return 0;
      if (0 > alpha) alpha = 0;
    }
    if (ply > 40) return 0;
    const moves = this.bufs[ply];
    const n = pos.generate(moves, !check);
    this.order(n, ply);
    let legal = 0;
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const g = this.gain(m);
      if (!pos.makeMove(m)) continue;
      legal++;
      const s = g - this.qs(-beta + g, -alpha + g, ply + 1);
      pos.unmakeMove();
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    if (check && legal === 0) return -MATE + ply;
    return alpha;
  }

  search(depth: number, alpha: number, beta: number, ply: number): number {
    if (depth <= 0) return this.qs(alpha, beta, ply);
    this.nodes++;
    const pos = this.pos;
    const moves = this.bufs[ply];
    const n = pos.generate(moves, false);
    this.order(n, ply);
    let legal = 0;
    let best = -MATE;
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const g = this.gain(m);
      if (!pos.makeMove(m)) continue;
      legal++;
      const s = g - this.search(depth - 1, -beta + g, -alpha + g, ply + 1);
      pos.unmakeMove();
      if (s > best) best = s;
      if (s > alpha) alpha = s;
      if (alpha >= beta) break;
    }
    if (legal === 0) return pos.inCheck() ? -MATE + ply : 0;
    return best;
  }

  /** Köktaki her yasal hamlenin tam değeri (derinlik = kök hamle dahil toplam ply). */
  rootValues(depth: number): Map<number, number> {
    const out = new Map<number, number>();
    const moves = new Int32Array(256);
    const n = this.pos.generate(moves, false);
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      const g = this.gain(m);
      if (!this.pos.makeMove(m)) continue;
      out.set(m, g - this.search(depth - 1, -MATE, MATE, 1));
      this.pos.unmakeMove();
    }
    return out;
  }

  /**
   * Oynanan hamle en iyisinden ne kadar kötü? (≥0). Oynanan hamle önce tam pencereyle,
   * diğerleri onun değerinin üstünde arama penceresiyle değerlendirilir → hızlı.
   */
  loss(played: number, depth: number): { loss: number; best: number; played: number } {
    const pos = this.pos;
    const g = this.gain(played);
    if (!pos.makeMove(played)) throw new Error('yasadışı');
    const vp = g - this.search(depth - 1, -MATE, MATE, 1);
    pos.unmakeMove();
    let best = vp;
    const moves = new Int32Array(256);
    const n = pos.generate(moves, false);
    for (let i = 0; i < n; i++) {
      const m = moves[i];
      if (m === played) continue;
      const gm = this.gain(m);
      if (!pos.makeMove(m)) continue;
      // yalnızca best'i aşan hamle ilgilendirir: (best, MATE) penceresi
      const s = gm - this.search(depth - 1, -MATE, -(best - gm), 1);
      pos.unmakeMove();
      if (s > best) best = s;
    }
    return { loss: best - vp, best, played: vp };
  }
}
export { PAWN, PIECE_VALUE };
