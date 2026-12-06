// Oyun durumu: pozisyon + taş kimlikleri (animasyon için) + geri alma geçmişi.
// Arayüzden bağımsızdır; Node testlerinde doğrudan çalışır.
import { Position, type FenError } from '../chess/position.ts';
import { moveToSan, moveToUci, parseUciMove } from '../chess/notation.ts';
import {
  BLACK, FLAG_CAPTURE, FLAG_CASTLE, FLAG_EP, START_FEN, WHITE,
  from64, moveFlags, moveFrom, movePromo, moveTo, to64,
  type GameStatus,
} from '../chess/types.ts';

export interface LastMove {
  /** 0..63 (a1 = 0) */
  from: number;
  to: number;
}

export interface MoveResult {
  san: string;
  uci: string;
  from: number;
  to: number;
  capture: boolean;
  check: boolean;
  castle: boolean;
  promotion: number;
  status: GameStatus;
}

export interface PieceView {
  id: number;
  /** Taş kodu (tür | renk << 3) */
  code: number;
  /** 0..63 (a1 = 0) */
  idx: number;
}

interface Snapshot {
  fen: string;
  ids: Int16Array;
  lastMove: LastMove | null;
  lastSan: string | null;
  evalKey: string;
}

export class Game {
  pos!: Position;
  lastMove: LastMove | null = null;
  lastSan: string | null = null;
  private ids: Int16Array = new Int16Array(64).fill(-1);
  private nextId = 1;
  private history: Snapshot[] = [];
  private keys: string[] = [];
  private startFen: string = START_FEN;
  private ucis: string[] = [];
  private sans: string[] = [];
  private legalCache: number[] | null = null;

  constructor(fen: string = START_FEN) {
    this.load(fen);
  }

  /** FEN yükler; geçersizse hata kodu döner ve mevcut oyun değişmez. */
  load(fen: string): FenError | null {
    const r = Position.parseFen(fen);
    if (!r.ok) return r.error;
    this.pos = r.position;
    this.ids.fill(-1);
    for (let idx = 0; idx < 64; idx++) {
      if (this.pos.board[from64(idx)]) this.ids[idx] = this.nextId++;
    }
    this.history = [];
    this.lastMove = null;
    this.lastSan = null;
    this.keys = [this.pos.key()];
    this.startFen = fen;
    this.ucis = [];
    this.sans = [];
    this.legalCache = null;
    return null;
  }

  reset(): void {
    this.load(START_FEN);
  }

  get fen(): string {
    return this.pos.toFen();
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get moveCount(): number {
    return this.history.length;
  }

  /** Motora verilecek oyun geçmişi: başlangıç FEN'i + oynanan UCI hamleleri (tekrar bilgisi için). */
  get context(): { startFen: string; moves: string[] } {
    return { startFen: this.startFen, moves: [...this.ucis] };
  }

  /** Hamle listesi (SAN) ve ilk hamlenin yarım hamle numarası (0 = beyazın 1. hamlesi). */
  get moveList(): { sans: readonly string[]; firstPly: number } {
    const parts = this.startFen.split(' ');
    const full = Math.max(1, Number(parts[5]) || 1);
    return { sans: this.sans, firstPly: (full - 1) * 2 + (parts[1] === 'b' ? 1 : 0) };
  }

  /** Başlangıçtan bu yana görülen tüm pozisyonlar (açılış adı için). */
  positionsSoFar(): Position[] {
    const out: Position[] = [];
    const p = Position.fromFen(this.startFen);
    out.push(p.clone());
    for (const u of this.ucis) {
      const m = parseUciMove(p, u);
      if (m === null) break;
      p.makeMove(m);
      out.push(p.clone());
    }
    return out;
  }

  /** Son hamleden önceki pozisyonun FEN'i (yoksa null). */
  get prevFen(): string | null {
    return this.history.length ? this.history[this.history.length - 1].fen : null;
  }

  legalMoves(): number[] {
    return (this.legalCache ??= this.pos.legalMoves());
  }

  /** `idx` (0..63) karesinden çıkan yasal hamleler. */
  legalFrom(idx: number): number[] {
    const from = from64(idx);
    return this.legalMoves().filter((m) => moveFrom(m) === from);
  }

  status(): GameStatus {
    const s = this.pos.status();
    if (s.kind !== 'ongoing') return s;
    const key = this.pos.key();
    let n = 0;
    for (const k of this.keys) if (k === key) n++;
    return n >= 3 ? { kind: 'draw', reason: 'repetition' } : s;
  }

  /** Yasal bir hamleyi oynar. */
  play(m: number): MoveResult {
    const pos = this.pos;
    const us = pos.turn;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flags = moveFlags(m);
    const san = moveToSan(pos, m);

    this.history.push({
      fen: pos.toFen(),
      ids: this.ids.slice(),
      lastMove: this.lastMove,
      lastSan: this.lastSan,
      evalKey: pos.key(),
    });

    if (!pos.makeMove(m)) {
      this.history.pop();
      throw new Error('Yasadışı hamle: ' + moveToUci(m));
    }

    const f64 = to64(from);
    const t64 = to64(to);
    if (flags & FLAG_EP) this.ids[to64(to + (us === WHITE ? -16 : 16))] = -1;
    this.ids[t64] = this.ids[f64];
    this.ids[f64] = -1;
    if (flags & FLAG_CASTLE) {
      const rFrom = to > from ? from + 3 : from - 4;
      const rTo = to > from ? from + 1 : from - 1;
      this.ids[to64(rTo)] = this.ids[to64(rFrom)];
      this.ids[to64(rFrom)] = -1;
    }

    this.lastMove = { from: f64, to: t64 };
    this.lastSan = san;
    this.keys.push(pos.key());
    this.ucis.push(moveToUci(m));
    this.sans.push(san);
    this.legalCache = null;

    return {
      san,
      uci: moveToUci(m),
      from: f64,
      to: t64,
      capture: (flags & FLAG_CAPTURE) !== 0,
      check: pos.inCheck(),
      castle: (flags & FLAG_CASTLE) !== 0,
      promotion: movePromo(m),
      status: this.status(),
    };
  }

  undo(): boolean {
    const snap = this.history.pop();
    if (!snap) return false;
    this.pos = Position.fromFen(snap.fen);
    this.ids = snap.ids;
    this.lastMove = snap.lastMove;
    this.lastSan = snap.lastSan;
    this.keys.pop();
    this.ucis.pop();
    this.sans.pop();
    this.legalCache = null;
    return true;
  }

  pieces(): PieceView[] {
    const out: PieceView[] = [];
    for (let idx = 0; idx < 64; idx++) {
      const code = this.pos.board[from64(idx)];
      if (code) out.push({ id: this.ids[idx], code, idx });
    }
    return out;
  }

  /** Şah çekilen tarafın şah karesi (0..63) ya da -1. */
  checkSquare(): number {
    return this.pos.inCheck() ? to64(this.pos.kingSq[this.pos.turn]) : -1;
  }

  static colorOf(turn: number): 'w' | 'b' {
    return turn === BLACK ? 'b' : 'w';
  }
}
