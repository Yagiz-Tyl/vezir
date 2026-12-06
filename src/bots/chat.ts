// Botların konuşması: hangi anda ne söyleyecekleri (saf mantık; metinler i18n/arena'da).
// Her hamlede değil, kayda değer anlarda konuşurlar: taş alınca/verince, şah çekince, değerlendirme büyük
// değişince ve uzun sessizliklerde ara sıra.
import type { LineEvent } from '../i18n/arena/types.ts';

export interface ChatMemory {
  /** En son konuştuğu yarım hamle (-99: hiç) */
  lastPly: number;
  /** Son bilinen değerlendirme (bot açısından, cp) */
  lastEval: number | null;
  /** Olay başına kaçıncı cümlede kalındı (tekrarı önler) */
  cursor: Partial<Record<LineEvent, number>>;
}

export const newChatMemory = (): ChatMemory => ({ lastPly: -99, lastEval: null, cursor: {} });

export interface MoveEvent {
  /** Hamleden sonraki yarım hamle sayısı */
  ply: number;
  byBot: boolean;
  /** Alınan taşın türü (0 = alış yok; 1 piyon … 5 vezir) */
  captured: number;
  check: boolean;
  /** Botun son aramasındaki değerlendirme (bot açısından, cp; mat için büyük sayı) */
  botEval: number | null;
}

const GAP = 3;

/** Bu hamleden sonra konuşulacak olay (yoksa null). `rand` [0,1). */
export function pickEvent(e: MoveEvent, mem: ChatMemory, rand: () => number = Math.random): LineEvent | null {
  const quiet = e.ply - mem.lastPly < GAP;
  const big = e.captured >= 2;
  if (e.byBot) {
    if (e.check && !quiet && rand() < 0.45) return 'check';
    if (e.captured && !quiet && rand() < (big ? 0.75 : 0.12)) return 'takes';
    if (e.botEval !== null && mem.lastEval !== null && !quiet) {
      if (e.botEval >= 300 && mem.lastEval < 300) return 'ahead';
      if (e.botEval <= -300 && mem.lastEval > -300) return 'behind';
    }
  } else if (e.captured && !quiet && rand() < (big ? 0.7 : 0.1)) {
    return 'lost';
  }
  if (e.ply - mem.lastPly >= 14 && e.ply > 8 && rand() < 0.22) return 'idle';
  return null;
}

/** Olayın bir sonraki cümlesini seçer ve hafızayı günceller. */
export function nextLine(lines: readonly string[], ev: LineEvent, mem: ChatMemory, ply: number, rand: () => number = Math.random): string {
  const cur = mem.cursor[ev] ?? Math.floor(rand() * lines.length);
  mem.cursor[ev] = (cur + 1) % lines.length;
  mem.lastPly = ply;
  return lines[cur % lines.length];
}
