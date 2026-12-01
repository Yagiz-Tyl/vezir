// Hamle gösterimleri: UCI (e2e4) ve SAN (Nf3, Bxh7+, O-O, e8=Q#).
import { Position } from './position.ts';
import {
  BISHOP, KNIGHT, QUEEN, ROOK, FLAG_CAPTURE, FLAG_CASTLE, KING, PAWN,
  fileOf, moveFlags, moveFrom, movePromo, moveTo, parseSq, rankOf, sqName,
} from './types.ts';

const PROMO_CHAR: Record<number, string> = { [QUEEN]: 'q', [ROOK]: 'r', [BISHOP]: 'b', [KNIGHT]: 'n' };
const PROMO_FROM_CHAR: Record<string, number> = { q: QUEEN, r: ROOK, b: BISHOP, n: KNIGHT };
const SAN_LETTER = ['', '', 'N', 'B', 'R', 'Q', 'K'];

export function moveToUci(m: number): string {
  const promo = movePromo(m);
  return sqName(moveFrom(m)) + sqName(moveTo(m)) + (promo ? PROMO_CHAR[promo] : '');
}

/** UCI metnini bu pozisyondaki yasal hamleye çevirir; yasal değilse null. */
export function parseUciMove(pos: Position, uci: string): number | null {
  if (uci.length < 4) return null;
  const from = parseSq(uci.slice(0, 2));
  const to = parseSq(uci.slice(2, 4));
  if (from < 0 || to < 0) return null;
  const promo = uci.length > 4 ? (PROMO_FROM_CHAR[uci[4].toLowerCase()] ?? 0) : 0;
  for (const m of pos.legalMoves()) {
    if (moveFrom(m) === from && moveTo(m) === to && movePromo(m) === promo) return m;
  }
  return null;
}

/** Hamlenin SAN karşılığı. `pos` hamle yapılmadan önceki pozisyon olmalıdır. */
export function moveToSan(pos: Position, m: number): string {
  const from = moveFrom(m);
  const to = moveTo(m);
  const flags = moveFlags(m);
  const piece = pos.board[from] & 7;
  let san: string;

  if (flags & FLAG_CASTLE) {
    san = to > from ? 'O-O' : 'O-O-O';
  } else {
    const capture = (flags & FLAG_CAPTURE) !== 0;
    if (piece === PAWN) {
      san = capture ? 'abcdefgh'[fileOf(from)] + 'x' : '';
      san += sqName(to);
      const promo = movePromo(m);
      if (promo) san += '=' + SAN_LETTER[promo];
    } else {
      san = SAN_LETTER[piece];
      if (piece !== KING) {
        // Aynı türden başka bir taş da aynı kareye gidebiliyorsa ayırt et.
        let sameFile = false;
        let sameRank = false;
        let ambiguous = false;
        for (const o of pos.legalMoves()) {
          const of = moveFrom(o);
          if (of === from || moveTo(o) !== to || (pos.board[of] & 7) !== piece) continue;
          ambiguous = true;
          if (fileOf(of) === fileOf(from)) sameFile = true;
          if (rankOf(of) === rankOf(from)) sameRank = true;
        }
        if (ambiguous) {
          if (!sameFile) san += 'abcdefgh'[fileOf(from)];
          else if (!sameRank) san += String(rankOf(from) + 1);
          else san += sqName(from);
        }
      }
      if (capture) san += 'x';
      san += sqName(to);
    }
  }

  if (pos.makeMove(m)) {
    if (pos.inCheck()) san += pos.hasLegalMove() ? '+' : '#';
    pos.unmakeMove();
  }
  return san;
}

/**
 * SAN metnini bu pozisyondaki yasal hamleye çevirir; bulunamazsa null.
 * +, #, !, ? işaretleri yok sayılır; "0-0" yazımı da kabul edilir.
 */
export function parseSan(pos: Position, text: string): number | null {
  const want = text.replace(/[+#!?]/g, '').replace(/0/g, 'O').trim();
  if (!want) return null;
  const castle = want === 'O-O' || want === 'O-O-O';
  let dest = -1;
  if (!castle) {
    const m = /([a-h][1-8])(=[QRBN])?$/.exec(want);
    if (!m) return null;
    dest = parseSq(m[1]);
  }
  for (const m of pos.legalMoves()) {
    if (castle ? !(moveFlags(m) & FLAG_CASTLE) : moveTo(m) !== dest) continue;
    if (moveToSan(pos, m).replace(/[+#]/g, '') === want) return m;
  }
  return null;
}

/** UCI hamle dizisini (ana hat) SAN'a çevirir; yasadışı hamlede durur. */
export function uciLineToSan(start: Position, line: string[]): string[] {
  const pos = start.clone();
  const out: string[] = [];
  for (const u of line) {
    const m = parseUciMove(pos, u);
    if (m === null) break;
    out.push(moveToSan(pos, m));
    pos.makeMove(m);
  }
  return out;
}

/** "12. Nf3 d5 13. g3" biçiminde numaralı ana hat metni. */
export function formatLine(start: Position, sanMoves: string[]): string {
  let n = start.fullmove;
  let white = start.turn === 0;
  let s = '';
  sanMoves.forEach((san, i) => {
    if (white) s += `${n}. ${san} `;
    else s += i === 0 ? `${n}... ${san} ` : `${san} `;
    if (!white) n++;
    white = !white;
  });
  return s.trim();
}
