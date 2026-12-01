// Koçun doğrulanmış gerçekleri: hamlenin neyi başardığı, satranç kuralları motoruyla hesaplanır.
// Hem kural tabanlı açıklama hem de (opsiyonel) LLM prompt'u yalnızca bu verilere dayanır.
import { Position } from '../chess/position.ts';
import { moveToSan, parseUciMove } from '../chess/notation.ts';
import {
  BISHOP, FLAG_CAPTURE, FLAG_CASTLE, FLAG_EP, KING, KNIGHT, PAWN, PIECE_VALUE, QUEEN, ROOK, WHITE,
  fileOf, moveFlags, moveFrom, movePromo, moveTo, rankOf, sqName,
} from '../chess/types.ts';

const KNIGHT_DIRS = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING_DIRS = [-17, -16, -15, -1, 1, 15, 16, 17];
const BISHOP_DIRS = [-17, -15, 15, 17];
const ROOK_DIRS = [-16, -1, 1, 16];

export interface Threat {
  square: string;
  type: number;
  /** Korumasız mı (bedava taş)? */
  hanging: boolean;
}

export interface PinInfo {
  pinnedType: number;
  pinnedSquare: string;
  /** Arkadaki taş: şah (mutlak açmaz) ya da vezir (göreli açmaz) */
  behindType: number;
}

export interface MoveFacts {
  san: string;
  uci: string;
  mover: 'Beyaz' | 'Siyah';
  pieceType: number;
  from: string;
  to: string;
  capture: null | { type: number; square: string; free: boolean; netGain: number; enPassant: boolean };
  check: boolean;
  mate: boolean;
  castle: null | 'kısa' | 'uzun';
  promotion: number | null;
  developing: boolean;
  centerPawn: boolean;
  centralizes: boolean;
  controlsCenter: boolean;
  escapesThreat: boolean;
  threats: Threat[];
  fork: boolean;
  pin: PinInfo | null;
  passedPawnPush: boolean;
  rookOnOpenFile: boolean;
  kingActivation: boolean;
  phase: 'açılış' | 'orta oyun' | 'son oyun';
  /** PV boyunca (en fazla 4 yarım hamle) hamle yapanın malzeme kazancı, santipiyon. */
  materialSwing: number;
  /** Hamleden önceki malzeme dengesi, hamle yapanın açısından (santipiyon). */
  materialBefore: number;
}

export interface PrevContext {
  /** Rakibin son hamlesinden önceki pozisyonun değerlendirmesi, beyaz açısından (cp). */
  whiteCp: number;
  /** Rakibin son hamlesi (SAN); bilinmiyorsa null. */
  lastMoveSan: string | null;
}

// ------------------------------------------------------------------ Geometri
function attackedSquares(pos: Position, sq: number): number[] {
  const b = pos.board;
  const p = b[sq];
  const t = p & 7;
  const out: number[] = [];
  if (t === PAWN) {
    const dir = p >> 3 === WHITE ? 16 : -16;
    for (const k of [-1, 1]) {
      const s = sq + dir + k;
      if (!(s & 0x88)) out.push(s);
    }
  } else if (t === KNIGHT || t === KING) {
    for (const d of t === KNIGHT ? KNIGHT_DIRS : KING_DIRS) {
      const s = sq + d;
      if (!(s & 0x88)) out.push(s);
    }
  } else {
    const dirs = t === BISHOP ? BISHOP_DIRS : t === ROOK ? ROOK_DIRS : KING_DIRS;
    for (const d of dirs) {
      for (let s = sq + d; !(s & 0x88); s += d) {
        out.push(s);
        if (b[s]) break;
      }
    }
  }
  return out;
}

function materialBalance(pos: Position, color: number): number {
  let sum = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = pos.board[(r << 4) | f];
      const t = p & 7;
      if (!p || t === KING) continue;
      sum += (p >> 3 === color ? 1 : -1) * PIECE_VALUE[t];
    }
  }
  return sum;
}

/** `sq` karesine saldıran en değersiz taşın değeri (yoksa Infinity). */
function leastAttacker(pos: Position, sq: number, by: number): number {
  const b = pos.board;
  const c = by << 3;
  let best = Infinity;
  const consider = (t: number) => { if (PIECE_VALUE[t] < best) best = PIECE_VALUE[t]; };
  const pawnSources = by === WHITE ? [sq - 15, sq - 17] : [sq + 15, sq + 17];
  for (const s of pawnSources) if (!(s & 0x88) && b[s] === (PAWN | c)) consider(PAWN);
  for (const d of KNIGHT_DIRS) { const s = sq + d; if (!(s & 0x88) && b[s] === (KNIGHT | c)) consider(KNIGHT); }
  for (const d of BISHOP_DIRS) {
    for (let s = sq + d; !(s & 0x88); s += d) {
      const p = b[s];
      if (p) { if (p === (BISHOP | c)) consider(BISHOP); else if (p === (QUEEN | c)) consider(QUEEN); break; }
    }
  }
  for (const d of ROOK_DIRS) {
    for (let s = sq + d; !(s & 0x88); s += d) {
      const p = b[s];
      if (p) { if (p === (ROOK | c)) consider(ROOK); else if (p === (QUEEN | c)) consider(QUEEN); break; }
    }
  }
  for (const d of KING_DIRS) { const s = sq + d; if (!(s & 0x88) && b[s] === (KING | c)) consider(KING); }
  return best;
}

function findPin(pos: Position, sq: number, us: number): PinInfo | null {
  const t = pos.board[sq] & 7;
  if (t !== BISHOP && t !== ROOK && t !== QUEEN) return null;
  const dirs = t === BISHOP ? BISHOP_DIRS : t === ROOK ? ROOK_DIRS : KING_DIRS;
  const b = pos.board;
  for (const d of dirs) {
    let first = -1;
    for (let s = sq + d; !(s & 0x88); s += d) {
      const p = b[s];
      if (!p) continue;
      if (first < 0) {
        if (p >> 3 === us) break;
        first = s;
      } else {
        if (p >> 3 !== us) {
          const behind = p & 7;
          const pinned = b[first] & 7;
          if (behind === KING && pinned !== KING) return { pinnedType: pinned, pinnedSquare: sqName(first), behindType: KING };
          if (behind === QUEEN && pinned !== QUEEN && pinned !== KING && t !== QUEEN)
            return { pinnedType: pinned, pinnedSquare: sqName(first), behindType: QUEEN };
        }
        break;
      }
    }
  }
  return null;
}

const CENTER4 = new Set(['d4', 'e4', 'd5', 'e5']);

function isPassed(pos: Position, sq: number, us: number): boolean {
  const dir = us === WHITE ? 1 : -1;
  const f = fileOf(sq);
  for (let r = rankOf(sq) + dir; r >= 0 && r < 8; r += dir) {
    for (let df = -1; df <= 1; df++) {
      const ff = f + df;
      if (ff < 0 || ff > 7) continue;
      if (pos.board[(r << 4) | ff] === (PAWN | ((us ^ 1) << 3))) return false;
    }
  }
  return true;
}

function gamePhase(pos: Position): MoveFacts['phase'] {
  let heavy = 0;
  let minors = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const t = pos.board[(r << 4) | f] & 7;
      if (t === QUEEN) heavy += 2;
      else if (t === ROOK) heavy += 1;
      else if (t === KNIGHT || t === BISHOP) minors++;
    }
  }
  if (heavy + minors <= 5) return 'son oyun';
  return pos.fullmove <= 12 && minors >= 6 ? 'açılış' : 'orta oyun';
}

// ---------------------------------------------------------------- Ana işlev
export function analyzeMove(pos: Position, uci: string, pv: string[] = [uci]): MoveFacts | null {
  const m = parseUciMove(pos, uci);
  if (m === null) return null;

  const us = pos.turn;
  const them = us ^ 1;
  const from = moveFrom(m);
  const to = moveTo(m);
  const flags = moveFlags(m);
  const piece = pos.board[from];
  const type = piece & 7;
  const value = PIECE_VALUE[type];
  const san = moveToSan(pos, m);
  const phase = gamePhase(pos);
  const materialBefore = materialBalance(pos, us);

  // Hamle öncesi: taş tehdit altında mıydı?
  const threatenedBefore =
    type !== KING && pos.isAttacked(from, them) &&
    (!pos.isAttacked(from, us) || leastAttacker(pos, from, them) < value);

  // Hamle sonrası pozisyon
  const after = pos.clone();
  after.makeMove(m);
  const check = after.inCheck();
  const mate = check && !after.hasLegalMove();
  const attackerAfter = leastAttacker(after, to, them);
  const escapesThreat = threatenedBefore && (attackerAfter === Infinity || (attackerAfter >= value && after.isAttacked(to, us)));

  let capture: MoveFacts['capture'] = null;
  if (flags & FLAG_CAPTURE) {
    const enPassant = (flags & FLAG_EP) !== 0;
    const capSq = enPassant ? to + (us === WHITE ? -16 : 16) : to;
    const victim = pos.board[capSq] & 7;
    const recapture = after.isAttacked(to, them);
    const net = recapture ? PIECE_VALUE[victim] - value : PIECE_VALUE[victim];
    capture = { type: victim, square: sqName(capSq), free: !recapture, netGain: net, enPassant };
  }

  // Taşın hamleden sonra yarattığı tehditler
  const threats: Threat[] = [];
  if (!mate) {
    for (const s of attackedSquares(after, to)) {
      const p = after.board[s];
      if (!p || p >> 3 === us) continue;
      const t = p & 7;
      if (t === KING) continue;
      const hanging = !after.isAttacked(s, them);
      if (hanging ? t !== PAWN : PIECE_VALUE[t] > PIECE_VALUE[type]) {
        threats.push({ square: sqName(s), type: t, hanging });
      }
    }
    threats.sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
  }
  // Çatal: şah çekerken başka bir taşa da saldırmak ya da iki değerli taşı birden tehdit etmek
  const valuable = threats.filter((t) => PIECE_VALUE[t.type] >= 300);
  const fork = !mate && (type === PAWN ? valuable.length >= 2 : valuable.length >= 2 || (check && valuable.length >= 1));

  const pin = !mate ? findPin(after, to, us) : null;

  const toName = sqName(to);
  const backRank = us === WHITE ? 0 : 7;
  const developing = (type === KNIGHT || type === BISHOP) && rankOf(from) === backRank && pos.fullmove <= 15 && phase !== 'son oyun';
  const centerPawn = type === PAWN && CENTER4.has(toName) && !capture;
  const extCenter = fileOf(to) >= 2 && fileOf(to) <= 5 && rankOf(to) >= 2 && rankOf(to) <= 5;
  const wasExtCenter = fileOf(from) >= 2 && fileOf(from) <= 5 && rankOf(from) >= 2 && rankOf(from) <= 5;
  const centralizes = (type === KNIGHT || type === BISHOP || type === QUEEN) && extCenter && !wasExtCenter && !developing;
  const controlsCenter = type !== PAWN && type !== KING &&
    attackedSquares(after, to).some((s) => CENTER4.has(sqName(s)));

  const relRank = us === WHITE ? rankOf(to) : 7 - rankOf(to);
  const passedPawnPush = type === PAWN && !capture && !movePromo(m) && relRank >= 4 && isPassed(after, to, us);

  let rookOnOpenFile = false;
  if (type === ROOK && fileOf(from) !== fileOf(to)) {
    rookOnOpenFile = true;
    for (let r = 0; r < 8; r++) {
      const p = after.board[(r << 4) | fileOf(to)];
      if ((p & 7) === PAWN) rookOnOpenFile = false;
    }
  }

  // PV boyunca malzeme değişimi (en fazla 4 yarım hamle)
  const sim = pos.clone();
  let played = 0;
  for (const u of pv.slice(0, 4)) {
    const mv = parseUciMove(sim, u);
    if (mv === null || !sim.makeMove(mv)) break;
    played++;
  }
  const materialSwing = played > 0 ? materialBalance(sim, us) - materialBefore : 0;

  return {
    san,
    uci,
    mover: us === WHITE ? 'Beyaz' : 'Siyah',
    pieceType: type,
    from: sqName(from),
    to: toName,
    capture,
    check,
    mate,
    castle: flags & FLAG_CASTLE ? (to > from ? 'kısa' : 'uzun') : null,
    promotion: movePromo(m) || null,
    developing,
    centerPawn,
    centralizes,
    controlsCenter,
    escapesThreat,
    threats,
    fork,
    pin,
    passedPawnPush,
    rookOnOpenFile,
    kingActivation: type === KING && phase === 'son oyun' && !(flags & FLAG_CASTLE),
    phase,
    materialSwing,
    materialBefore,
  };
}

