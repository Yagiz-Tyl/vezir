// Temel satranç türleri ve yardımcılar. Kareler 0x88 gösterimindedir:
//   sq = (rank << 4) | file   (rank 0 = 1. yatay, file 0 = a dikeyi)
// Arayüz katmanı 0..63 dizinini kullanır: idx = rank * 8 + file  (a1 = 0, h8 = 63)

export const WHITE = 0 as const;
export const BLACK = 1 as const;
export type Color = 0 | 1;

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export type PieceType = 1 | 2 | 3 | 4 | 5 | 6;

/** Taş kodu: tür | (renk << 3). Beyaz 1..6, siyah 9..14, boş 0. */
export const pieceColor = (p: number): Color => (p >> 3) as Color;
export const pieceType = (p: number): number => p & 7;
export const makePiece = (type: number, color: number): number => type | (color << 3);

export const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 20000];
const FEN_CHARS = ' PNBRQK';

export function pieceToChar(p: number): string {
  const c = FEN_CHARS[p & 7];
  return p >> 3 ? c.toLowerCase() : c;
}
export function charToPiece(ch: string): number {
  const i = FEN_CHARS.indexOf(ch.toUpperCase());
  if (i < 1) return 0;
  return makePiece(i, ch === ch.toUpperCase() ? WHITE : BLACK);
}

// ---- Kareler ----
export const fileOf = (s: number) => s & 7;
export const rankOf = (s: number) => s >> 4;
export const sqName = (s: number) => 'abcdefgh'[s & 7] + String(1 + (s >> 4));
export function parseSq(name: string): number {
  const f = name.charCodeAt(0) - 97;
  const r = name.charCodeAt(1) - 49;
  if (name.length !== 2 || f < 0 || f > 7 || r < 0 || r > 7) return -1;
  return (r << 4) | f;
}
export const to64 = (s: number) => ((s >> 4) << 3) | (s & 7);
export const from64 = (i: number) => ((i >> 3) << 4) | (i & 7);
export const name64 = (i: number) => sqName(from64(i));

// ---- Hamle kodlaması ----
// bit 0-6: from, 7-13: to, 14-16: terfi türü (0 = yok), 17+: bayraklar
export const FLAG_CAPTURE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE = 4;
export const FLAG_DOUBLE = 8;

export const encodeMove = (from: number, to: number, promo = 0, flags = 0): number =>
  from | (to << 7) | (promo << 14) | (flags << 17);
export const moveFrom = (m: number) => m & 127;
export const moveTo = (m: number) => (m >> 7) & 127;
export const movePromo = (m: number) => (m >> 14) & 7;
export const moveFlags = (m: number) => m >> 17;
export const isCapture = (m: number) => (m >> 17) & FLAG_CAPTURE;

export type GameStatus =
  | { kind: 'ongoing' }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'draw'; reason: 'insufficient' | 'fifty' | 'repetition' };

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
