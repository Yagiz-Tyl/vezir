// Tahta düzenleme yardımcıları: kare dizisinden FEN üretimi ve hata metinleri. Arayüzden bağımsızdır.
import { pieceToChar } from '../chess/types.ts';
import type { FenError } from '../chess/position.ts';

export interface Castling {
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}

/** `cells[idx]` taş kodu (0 = boş); idx 0..63, a1 = 0. */
export function cellsToFen(cells: ArrayLike<number>, turn: 'w' | 'b', castling: Castling): string {
  const ranks: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const code = cells[rank * 8 + file];
      if (!code) {
        empty++;
        continue;
      }
      if (empty) row += empty;
      empty = 0;
      row += pieceToChar(code);
    }
    if (empty) row += empty;
    ranks.push(row);
  }
  const c = (castling.K ? 'K' : '') + (castling.Q ? 'Q' : '') + (castling.k ? 'k' : '') + (castling.q ? 'q' : '');
  return `${ranks.join('/')} ${turn} ${c || '-'} - 0 1`;
}

export const FEN_ERROR_TEXT: Record<FenError, string> = {
  format: 'Bu metin geçerli bir FEN gibi görünmüyor.',
  kings: 'Her renkten tam olarak bir şah olmalı.',
  pawns: 'Piyonlar 1. ya da 8. sırada olamaz.',
  pieces: 'Bir tarafta çok fazla taş var.',
  check: 'Sırası olmayan tarafın şahı tehdit altında olamaz.',
};
