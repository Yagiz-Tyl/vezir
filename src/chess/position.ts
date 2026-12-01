// Kurallara tam uyumlu satranç pozisyonu: hamle üretimi, yap/geri al, FEN, durum tespiti.
// 0x88 tahta gösterimi + artımlı Zobrist hash. Hem arayüz hem arama motoru kullanır.
import {
  BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE,
  FLAG_CAPTURE, FLAG_CASTLE, FLAG_DOUBLE, FLAG_EP,
  charToPiece, makePiece, parseSq, pieceToChar, sqName,
  type Color, type GameStatus,
} from './types.ts';

const KNIGHT_DIRS = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING_DIRS = [-17, -16, -15, -1, 1, 15, 16, 17];
const BISHOP_DIRS = [-17, -15, 15, 17];
const ROOK_DIRS = [-16, -1, 1, 16];
const PROMOS = [QUEEN, KNIGHT, ROOK, BISHOP];

// Rok hakları: 1 = beyaz kısa, 2 = beyaz uzun, 4 = siyah kısa, 8 = siyah uzun
const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[0x04] = 12;
CASTLE_MASK[0x00] = 13;
CASTLE_MASK[0x07] = 14;
CASTLE_MASK[0x74] = 3;
CASTLE_MASK[0x70] = 7;
CASTLE_MASK[0x77] = 11;

// ---- Zobrist ----
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) | 0;
  };
}
const rnd = mulberry32(0x5eed1234);
const zPieceLo = new Int32Array(16 * 128);
const zPieceHi = new Int32Array(16 * 128);
const zCastleLo = new Int32Array(16);
const zCastleHi = new Int32Array(16);
const zEpLo = new Int32Array(128);
const zEpHi = new Int32Array(128);
for (let i = 0; i < zPieceLo.length; i++) { zPieceLo[i] = rnd(); zPieceHi[i] = rnd(); }
for (let i = 0; i < 16; i++) { zCastleLo[i] = rnd(); zCastleHi[i] = rnd(); }
for (let i = 0; i < 128; i++) { zEpLo[i] = rnd(); zEpHi[i] = rnd(); }
const zSideLo = rnd();
const zSideHi = rnd();

const MAX_STACK = 1024;

export type FenError = 'format' | 'kings' | 'pawns' | 'pieces' | 'check';
export type FenResult = { ok: true; position: Position } | { ok: false; error: FenError };

/** İki kare aynı yatay, dikey veya çaprazda mı (0x88)? */
function aligned(a: number, b: number): boolean {
  const dr = (a >> 4) - (b >> 4), df = (a & 7) - (b & 7);
  return dr === 0 || df === 0 || dr === df || dr === -df;
}

export class Position {
  board = new Int8Array(128);
  turn: Color = WHITE;
  castling = 0;
  /** En passant hedef karesi (çift adım sonrası arkadaki kare), yoksa -1. */
  ep = -1;
  halfmove = 0;
  fullmove = 1;
  kingSq = new Int32Array(2);
  hashLo = 0;
  hashHi = 0;
  /** Taş listesi: renk c için sqList[c*32 .. c*32+cnt[c]-1] kareleri; idx[kare] = listedeki yer. */
  sqList = new Int8Array(64);
  cnt = new Int8Array(2);
  private idx = new Int8Array(128);

  // Geri alma yığını
  sp = 0;
  private uMove = new Int32Array(MAX_STACK);
  private uCap = new Int32Array(MAX_STACK);
  private uCapSlot = new Int8Array(MAX_STACK);
  private uCastle = new Int32Array(MAX_STACK);
  private uEp = new Int32Array(MAX_STACK);
  private uHalf = new Int32Array(MAX_STACK);
  private uHashLo = new Int32Array(MAX_STACK);
  private uHashHi = new Int32Array(MAX_STACK);

  // ------------------------------------------------------------------ FEN
  static parseFen(fen: string): FenResult {
    const parts = fen.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { ok: false, error: 'format' };
    const [placement, side = 'w', castle = '-', epStr = '-', half = '0', full = '1'] = parts;

    const rows = placement.split('/');
    if (rows.length !== 8) return { ok: false, error: 'format' };

    const pos = new Position();
    const b = pos.board;
    const count = { 0: { p: 0, all: 0, k: 0 }, 1: { p: 0, all: 0, k: 0 } };
    for (let i = 0; i < 8; i++) {
      const rank = 7 - i;
      let file = 0;
      for (const ch of rows[i]) {
        if (ch >= '1' && ch <= '8') {
          file += Number(ch);
        } else {
          const piece = charToPiece(ch);
          if (!piece || file > 7) return { ok: false, error: 'format' };
          const type = piece & 7;
          if (type === PAWN && (rank === 0 || rank === 7)) return { ok: false, error: 'pawns' };
          const c = count[(piece >> 3) as 0 | 1];
          c.all++;
          if (type === PAWN) c.p++;
          if (type === KING) { c.k++; pos.kingSq[piece >> 3] = (rank << 4) | file; }
          b[(rank << 4) | file] = piece;
          file++;
        }
        if (file > 8) return { ok: false, error: 'format' };
      }
      if (file !== 8) return { ok: false, error: 'format' };
    }
    if (count[0].k !== 1 || count[1].k !== 1) return { ok: false, error: 'kings' };
    if (count[0].p > 8 || count[1].p > 8) return { ok: false, error: 'pawns' };
    if (count[0].all > 16 || count[1].all > 16) return { ok: false, error: 'pieces' };

    if (side !== 'w' && side !== 'b') return { ok: false, error: 'format' };
    pos.turn = side === 'w' ? WHITE : BLACK;

    let castling = 0;
    if (castle !== '-') {
      if (!/^[KQkq]+$/.test(castle)) return { ok: false, error: 'format' };
      if (castle.includes('K')) castling |= 1;
      if (castle.includes('Q')) castling |= 2;
      if (castle.includes('k')) castling |= 4;
      if (castle.includes('q')) castling |= 8;
    }
    // Şah/kale yerinde değilse rok hakkını sessizce düşür.
    const wk = makePiece(KING, WHITE), wr = makePiece(ROOK, WHITE);
    const bk = makePiece(KING, BLACK), br = makePiece(ROOK, BLACK);
    if (b[0x04] !== wk) castling &= ~3;
    if (b[0x74] !== bk) castling &= ~12;
    if (b[0x07] !== wr) castling &= ~1;
    if (b[0x00] !== wr) castling &= ~2;
    if (b[0x77] !== br) castling &= ~4;
    if (b[0x70] !== br) castling &= ~8;
    pos.castling = castling;

    if (epStr !== '-') {
      const ep = parseSq(epStr);
      if (ep < 0) return { ok: false, error: 'format' };
      const r = ep >> 4;
      if (pos.turn === BLACK && r === 2 && b[ep + 16] === makePiece(PAWN, WHITE) && b[ep] === 0) pos.ep = ep;
      if (pos.turn === WHITE && r === 5 && b[ep - 16] === makePiece(PAWN, BLACK) && b[ep] === 0) pos.ep = ep;
    }

    const h = Number.parseInt(half, 10);
    const f = Number.parseInt(full, 10);
    pos.halfmove = Number.isFinite(h) && h >= 0 ? h : 0;
    pos.fullmove = Number.isFinite(f) && f >= 1 ? f : 1;

    // Hamle sırası olmayan tarafın şahı tehdit altındaysa pozisyon yasadışıdır.
    const them = pos.turn ^ 1;
    if (pos.isAttacked(pos.kingSq[them], pos.turn)) return { ok: false, error: 'check' };

    pos.recomputeHash();
    return { ok: true, position: pos };
  }

  static fromFen(fen: string): Position {
    const r = Position.parseFen(fen);
    if (!r.ok) throw new Error(`Geçersiz FEN (${r.error}): ${fen}`);
    return r.position;
  }

  toFen(): string {
    let s = '';
    for (let rank = 7; rank >= 0; rank--) {
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const p = this.board[(rank << 4) | file];
        if (!p) { empty++; continue; }
        if (empty) { s += empty; empty = 0; }
        s += pieceToChar(p);
      }
      if (empty) s += empty;
      if (rank) s += '/';
    }
    let c = '';
    if (this.castling & 1) c += 'K';
    if (this.castling & 2) c += 'Q';
    if (this.castling & 4) c += 'k';
    if (this.castling & 8) c += 'q';
    const ep = this.epCapturable() ? sqName(this.ep) : '-';
    return `${s} ${this.turn === WHITE ? 'w' : 'b'} ${c || '-'} ${ep} ${this.halfmove} ${this.fullmove}`;
  }

  /** En passant karesi yalnızca gerçekten alınabiliyorsa FEN'e yazılır. */
  private epCapturable(): boolean {
    if (this.ep < 0) return false;
    const us = this.turn;
    const pawn = makePiece(PAWN, us);
    const back = us === WHITE ? -16 : 16;
    for (const d of [back - 1, back + 1]) {
      const s = this.ep + d;
      if (!(s & 0x88) && this.board[s] === pawn) return true;
    }
    return false;
  }

  clone(): Position {
    const p = new Position();
    p.board.set(this.board);
    p.turn = this.turn;
    p.castling = this.castling;
    p.ep = this.ep;
    p.halfmove = this.halfmove;
    p.fullmove = this.fullmove;
    p.kingSq.set(this.kingSq);
    p.hashLo = this.hashLo;
    p.hashHi = this.hashHi;
    p.sqList.set(this.sqList);
    p.cnt.set(this.cnt);
    p.idx.set(this.idx);
    return p;
  }

  /** Geri alma yığınıyla birlikte kopya: arama, oyun geçmişindeki tekrarları da görebilir. */
  cloneWithHistory(): Position {
    const p = this.clone();
    p.sp = this.sp;
    p.uMove.set(this.uMove);
    p.uCap.set(this.uCap);
    p.uCapSlot.set(this.uCapSlot);
    p.uCastle.set(this.uCastle);
    p.uEp.set(this.uEp);
    p.uHalf.set(this.uHalf);
    p.uHashLo.set(this.uHashLo);
    p.uHashHi.set(this.uHashHi);
    return p;
  }

  /** İki pozisyon için ortak, gösterilebilir anahtar (tekrar tespiti için). */
  key(): string {
    return `${this.hashLo >>> 0}:${this.hashHi >>> 0}`;
  }

  /** Taş listesini tahtadan yeniden kurar (tahta dışarıdan değiştirildiyse çağrılmalı). */
  rebuildLists(): void {
    this.cnt[0] = this.cnt[1] = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const p = this.board[sq];
      if (!p) continue;
      const c = p >> 3;
      if (this.cnt[c] >= 32) continue;
      const j = c * 32 + this.cnt[c]++;
      this.sqList[j] = sq;
      this.idx[sq] = j;
    }
  }

  recomputeHash(): void {
    this.rebuildLists();
    let lo = 0, hi = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const s = (r << 4) | f;
        const p = this.board[s];
        if (p) { lo ^= zPieceLo[p * 128 + s]; hi ^= zPieceHi[p * 128 + s]; }
      }
    }
    if (this.turn === BLACK) { lo ^= zSideLo; hi ^= zSideHi; }
    lo ^= zCastleLo[this.castling]; hi ^= zCastleHi[this.castling];
    if (this.ep >= 0) { lo ^= zEpLo[this.ep]; hi ^= zEpHi[this.ep]; }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  // -------------------------------------------------------------- Saldırı
  isAttacked(sq: number, by: number): boolean {
    const b = this.board;
    const c = by << 3;
    if (by === WHITE) {
      let t = sq - 15; if (!(t & 0x88) && b[t] === PAWN) return true;
      t = sq - 17; if (!(t & 0x88) && b[t] === PAWN) return true;
    } else {
      let t = sq + 15; if (!(t & 0x88) && b[t] === (PAWN | 8)) return true;
      t = sq + 17; if (!(t & 0x88) && b[t] === (PAWN | 8)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const t = sq + KNIGHT_DIRS[i];
      if (!(t & 0x88) && b[t] === (KNIGHT | c)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const t = sq + KING_DIRS[i];
      if (!(t & 0x88) && b[t] === (KING | c)) return true;
    }
    for (let i = 0; i < 4; i++) {
      const d = BISHOP_DIRS[i];
      for (let t = sq + d; !(t & 0x88); t += d) {
        const p = b[t];
        if (p) { if (p === (BISHOP | c) || p === (QUEEN | c)) return true; break; }
      }
    }
    for (let i = 0; i < 4; i++) {
      const d = ROOK_DIRS[i];
      for (let t = sq + d; !(t & 0x88); t += d) {
        const p = b[t];
        if (p) { if (p === (ROOK | c) || p === (QUEEN | c)) return true; break; }
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.isAttacked(this.kingSq[this.turn], this.turn ^ 1);
  }

  // ------------------------------------------------------- Hamle üretimi
  /** Sözde-yasal hamleleri `out`a yazar, sayıyı döndürür. Yasallık makeMove'da denetlenir. */
  generate(out: Int32Array, capturesOnly = false): number {
    const b = this.board;
    const us = this.turn;
    let n = 0;
    const base = us * 32, end = base + this.cnt[us];
    for (let k = base; k < end; k++) {
      {
        const from = this.sqList[k];
        const r = from >> 4;
        const p = b[from];
        const t = p & 7;

        if (t === PAWN) {
          const dir = us === WHITE ? 16 : -16;
          const startRank = us === WHITE ? 1 : 6;
          const preRank = us === WHITE ? 6 : 1;
          const one = from + dir;
          if (!(one & 0x88) && b[one] === 0) {
            if (r === preRank) {
              if (capturesOnly) out[n++] = from | (one << 7) | (QUEEN << 14);
              else for (const pr of PROMOS) out[n++] = from | (one << 7) | (pr << 14);
            } else {
              if (!capturesOnly) out[n++] = from | (one << 7);
              if (!capturesOnly && r === startRank) {
                const two = one + dir;
                if (b[two] === 0) out[n++] = from | (two << 7) | (FLAG_DOUBLE << 17);
              }
            }
          }
          for (let k = -1; k <= 1; k += 2) {
            const to = from + dir + k;
            if (to & 0x88) continue;
            const q = b[to];
            if (q !== 0 && q >> 3 !== us) {
              if (r === preRank) {
                if (capturesOnly) out[n++] = from | (to << 7) | (QUEEN << 14) | (FLAG_CAPTURE << 17);
                else for (const pr of PROMOS) out[n++] = from | (to << 7) | (pr << 14) | (FLAG_CAPTURE << 17);
              } else {
                out[n++] = from | (to << 7) | (FLAG_CAPTURE << 17);
              }
            } else if (q === 0 && to === this.ep) {
              out[n++] = from | (to << 7) | ((FLAG_EP | FLAG_CAPTURE) << 17);
            }
          }
        } else if (t === KNIGHT || t === KING) {
          const dirs = t === KNIGHT ? KNIGHT_DIRS : KING_DIRS;
          for (let i = 0; i < 8; i++) {
            const to = from + dirs[i];
            if (to & 0x88) continue;
            const q = b[to];
            if (q === 0) { if (!capturesOnly) out[n++] = from | (to << 7); }
            else if (q >> 3 !== us) out[n++] = from | (to << 7) | (FLAG_CAPTURE << 17);
          }
        } else {
          const dirs = t === BISHOP ? BISHOP_DIRS : t === ROOK ? ROOK_DIRS : KING_DIRS;
          for (let i = 0; i < dirs.length; i++) {
            const d = dirs[i];
            for (let to = from + d; !(to & 0x88); to += d) {
              const q = b[to];
              if (q === 0) { if (!capturesOnly) out[n++] = from | (to << 7); }
              else {
                if (q >> 3 !== us) out[n++] = from | (to << 7) | (FLAG_CAPTURE << 17);
                break;
              }
            }
          }
        }
      }
    }

    if (!capturesOnly && this.castling) {
      if (us === WHITE) {
        if ((this.castling & 1) && !b[5] && !b[6] &&
            !this.isAttacked(4, BLACK) && !this.isAttacked(5, BLACK) && !this.isAttacked(6, BLACK))
          out[n++] = 4 | (6 << 7) | (FLAG_CASTLE << 17);
        if ((this.castling & 2) && !b[3] && !b[2] && !b[1] &&
            !this.isAttacked(4, BLACK) && !this.isAttacked(3, BLACK) && !this.isAttacked(2, BLACK))
          out[n++] = 4 | (2 << 7) | (FLAG_CASTLE << 17);
      } else {
        if ((this.castling & 4) && !b[0x75] && !b[0x76] &&
            !this.isAttacked(0x74, WHITE) && !this.isAttacked(0x75, WHITE) && !this.isAttacked(0x76, WHITE))
          out[n++] = 0x74 | (0x76 << 7) | (FLAG_CASTLE << 17);
        if ((this.castling & 8) && !b[0x73] && !b[0x72] && !b[0x71] &&
            !this.isAttacked(0x74, WHITE) && !this.isAttacked(0x73, WHITE) && !this.isAttacked(0x72, WHITE))
          out[n++] = 0x74 | (0x72 << 7) | (FLAG_CASTLE << 17);
      }
    }
    return n;
  }

  /** Tüm yasal hamleler (arayüz ve testler için). */
  legalMoves(): number[] {
    const buf = new Int32Array(256);
    const n = this.generate(buf);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      if (this.makeMove(buf[i])) {
        this.unmakeMove();
        out.push(buf[i]);
      }
    }
    return out;
  }

  // ---------------------------------------------------------- Yap / geri al
  /** Sözde-yasal hamleyi yapar. Şahı açıkta bırakıyorsa geri alır ve false döner. */
  /**
   * notInCheck: çağıran, hamleden önce sıradaki tarafın şah altında olmadığını biliyorsa true geçebilir.
   * O durumda şah olmayan, geçerken alma olmayan ve çıkış karesi kendi şahıyla aynı hatta olmayan hamlenin
   * yasallığı saldırı taraması yapılmadan kabul edilir (açmaz imkânsız).
   */
  makeMove(m: number, notInCheck = false): boolean {
    const from = m & 127;
    const to = (m >> 7) & 127;
    const promo = (m >> 14) & 7;
    const flags = m >> 17;
    const b = this.board;
    const us = this.turn;
    const piece = b[from];

    const i = this.sp++;
    this.uMove[i] = m;
    this.uCastle[i] = this.castling;
    this.uEp[i] = this.ep;
    this.uHalf[i] = this.halfmove;
    this.uHashLo[i] = this.hashLo;
    this.uHashHi[i] = this.hashHi;

    let lo = this.hashLo ^ zSideLo;
    let hi = this.hashHi ^ zSideHi;
    if (this.ep >= 0) { lo ^= zEpLo[this.ep]; hi ^= zEpHi[this.ep]; }
    lo ^= zCastleLo[this.castling]; hi ^= zCastleHi[this.castling];

    let captured = 0;
    if (flags & FLAG_EP) {
      const capSq = to + (us === WHITE ? -16 : 16);
      captured = b[capSq];
      b[capSq] = 0;
      this.uCapSlot[i] = this.listRemove(capSq, us ^ 1);
      lo ^= zPieceLo[captured * 128 + capSq]; hi ^= zPieceHi[captured * 128 + capSq];
    } else if (flags & FLAG_CAPTURE) {
      captured = b[to];
      lo ^= zPieceLo[captured * 128 + to]; hi ^= zPieceHi[captured * 128 + to];
      this.uCapSlot[i] = this.listRemove(to, us ^ 1);
    }
    this.uCap[i] = captured;

    b[from] = 0;
    { const j = this.idx[from]; this.sqList[j] = to; this.idx[to] = j; }
    lo ^= zPieceLo[piece * 128 + from]; hi ^= zPieceHi[piece * 128 + from];
    const placed = promo ? promo | (us << 3) : piece;
    b[to] = placed;
    lo ^= zPieceLo[placed * 128 + to]; hi ^= zPieceHi[placed * 128 + to];

    if (flags & FLAG_CASTLE) {
      const rFrom = to > from ? from + 3 : from - 4;
      const rTo = to > from ? from + 1 : from - 1;
      const rook = b[rFrom];
      b[rFrom] = 0;
      b[rTo] = rook;
      { const j = this.idx[rFrom]; this.sqList[j] = rTo; this.idx[rTo] = j; }
      lo ^= zPieceLo[rook * 128 + rFrom] ^ zPieceLo[rook * 128 + rTo];
      hi ^= zPieceHi[rook * 128 + rFrom] ^ zPieceHi[rook * 128 + rTo];
    }
    if ((piece & 7) === KING) this.kingSq[us] = to;

    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = flags & FLAG_DOUBLE ? (from + to) >> 1 : -1;
    this.halfmove = (piece & 7) === PAWN || captured ? 0 : this.halfmove + 1;
    if (us === BLACK) this.fullmove++;
    this.turn = (us ^ 1) as Color;

    lo ^= zCastleLo[this.castling]; hi ^= zCastleHi[this.castling];
    if (this.ep >= 0) { lo ^= zEpLo[this.ep]; hi ^= zEpHi[this.ep]; }
    this.hashLo = lo;
    this.hashHi = hi;

    if (notInCheck && (piece & 7) !== KING && !(flags & FLAG_EP) && !aligned(from, this.kingSq[us])) return true;
    if (this.isAttacked(this.kingSq[us], us ^ 1)) {
      this.unmakeMove();
      return false;
    }
    return true;
  }

  /** Son yapılan hamle rakibi (şimdi sırası gelen tarafı) şah altında bıraktı mı? Geometrik ön süzme + tam kontrol. */
  lastMoveGivesCheck(): boolean {
    const m = this.uMove[this.sp - 1];
    const from = m & 127;
    const to = (m >> 7) & 127;
    const flags = m >> 17;
    const ks = this.kingSq[this.turn];
    if (!(flags & (FLAG_EP | FLAG_CASTLE)) && !((m >> 14) & 7) && !aligned(from, ks)) {
      const t = this.board[to] & 7;
      const dr = (ks >> 4) - (to >> 4), df = (ks & 7) - (to & 7);
      const adr = dr < 0 ? -dr : dr, adf = df < 0 ? -df : df;
      let may: boolean;
      if (t === KNIGHT) may = (adr === 1 && adf === 2) || (adr === 2 && adf === 1);
      else if (t === PAWN) may = adf === 1 && dr === (this.turn === BLACK ? 1 : -1);
      else if (t === BISHOP) may = adr === adf;
      else if (t === ROOK) may = adr === 0 || adf === 0;
      else if (t === QUEEN) may = adr === adf || adr === 0 || adf === 0;
      else may = false; // şah doğrudan şah çekemez
      if (!may) return false;
    }
    return this.isAttacked(ks, this.turn ^ 1);
  }

  unmakeMove(): void {
    const i = --this.sp;
    const m = this.uMove[i];
    const from = m & 127;
    const to = (m >> 7) & 127;
    const promo = (m >> 14) & 7;
    const flags = m >> 17;
    const b = this.board;

    this.turn = (this.turn ^ 1) as Color;
    const us = this.turn;
    this.castling = this.uCastle[i];
    this.ep = this.uEp[i];
    this.halfmove = this.uHalf[i];
    this.hashLo = this.uHashLo[i];
    this.hashHi = this.uHashHi[i];
    if (us === BLACK) this.fullmove--;

    const piece = promo ? PAWN | (us << 3) : b[to];
    b[from] = piece;
    b[to] = 0;
    { const j = this.idx[to]; this.sqList[j] = from; this.idx[from] = j; }
    if (flags & FLAG_EP) {
      const capSq = to + (us === WHITE ? -16 : 16);
      b[capSq] = this.uCap[i];
      this.listInsert(capSq, us ^ 1, this.uCapSlot[i]);
    } else if (flags & FLAG_CAPTURE) {
      b[to] = this.uCap[i];
      this.listInsert(to, us ^ 1, this.uCapSlot[i]);
    }
    if (flags & FLAG_CASTLE) {
      const rFrom = to > from ? from + 3 : from - 4;
      const rTo = to > from ? from + 1 : from - 1;
      b[rFrom] = b[rTo];
      b[rTo] = 0;
      { const j = this.idx[rTo]; this.sqList[j] = rFrom; this.idx[rFrom] = j; }
    }
    if ((piece & 7) === KING) this.kingSq[us] = from;
  }

  /** Listeden kareyi çıkarır (sondakini boşluğa taşır); boşalan yeri döndürür. */
  private listRemove(sq: number, c: number): number {
    const j = this.idx[sq];
    const last = c * 32 + --this.cnt[c];
    const ls = this.sqList[last];
    this.sqList[j] = ls;
    this.idx[ls] = j;
    return j;
  }

  /** listRemove'un tam tersi: sırayı birebir geri getirir. */
  private listInsert(sq: number, c: number, j: number): void {
    const last = c * 32 + this.cnt[c]++;
    if (j !== last) {
      const moved = this.sqList[j];
      this.sqList[last] = moved;
      this.idx[moved] = last;
    }
    this.sqList[j] = sq;
    this.idx[sq] = j;
  }

  /** Boş hamle (arama için). */
  makeNull(): void {
    const i = this.sp++;
    this.uMove[i] = 0;
    this.uEp[i] = this.ep;
    this.uHashLo[i] = this.hashLo;
    this.uHashHi[i] = this.hashHi;
    this.uHalf[i] = this.halfmove;
    if (this.ep >= 0) { this.hashLo ^= zEpLo[this.ep]; this.hashHi ^= zEpHi[this.ep]; }
    this.hashLo ^= zSideLo;
    this.hashHi ^= zSideHi;
    this.ep = -1;
    this.halfmove++;
    this.turn = (this.turn ^ 1) as Color;
  }

  unmakeNull(): void {
    const i = --this.sp;
    this.ep = this.uEp[i];
    this.hashLo = this.uHashLo[i];
    this.hashHi = this.uHashHi[i];
    this.halfmove = this.uHalf[i];
    this.turn = (this.turn ^ 1) as Color;
  }

  /** Arama sırasında tekrar: aynı taraf sırada olan önceki pozisyonları tarar. */
  isRepetition(): boolean {
    const limit = Math.max(0, this.sp - this.halfmove);
    for (let j = this.sp - 2; j >= limit; j -= 2) {
      if (this.uHashLo[j] === this.hashLo && this.uHashHi[j] === this.hashHi) return true;
    }
    return false;
  }

  // ----------------------------------------------------------------- Durum
  hasLegalMove(): boolean {
    const buf = new Int32Array(256);
    const n = this.generate(buf);
    for (let i = 0; i < n; i++) {
      if (this.makeMove(buf[i])) {
        this.unmakeMove();
        return true;
      }
    }
    return false;
  }

  insufficientMaterial(): boolean {
    let minors = 0;
    let bishopsLight = 0;
    let bishopsDark = 0;
    let knights = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const t = this.board[(r << 4) | f] & 7;
        if (t === PAWN || t === ROOK || t === QUEEN) return false;
        if (t === KNIGHT) { minors++; knights++; }
        if (t === BISHOP) { minors++; if ((r + f) % 2 === 0) bishopsDark++; else bishopsLight++; }
      }
    }
    if (minors <= 1) return true;
    // Yalnızca aynı renkli karelerdeki filler
    return knights === 0 && (bishopsLight === 0 || bishopsDark === 0);
  }

  status(): GameStatus {
    if (!this.hasLegalMove()) {
      return this.inCheck()
        ? { kind: 'checkmate', winner: (this.turn ^ 1) as Color }
        : { kind: 'stalemate' };
    }
    if (this.insufficientMaterial()) return { kind: 'draw', reason: 'insufficient' };
    if (this.halfmove >= 100) return { kind: 'draw', reason: 'fifty' };
    return { kind: 'ongoing' };
  }

  /** Test yardımcısı: yasal yaprak düğüm sayısı. */
  perft(depth: number): number {
    if (depth === 0) return 1;
    const buf = new Int32Array(256);
    const n = this.generate(buf);
    let total = 0;
    for (let i = 0; i < n; i++) {
      if (!this.makeMove(buf[i])) continue;
      total += depth === 1 ? 1 : this.perft(depth - 1);
      this.unmakeMove();
    }
    return total;
  }
}
