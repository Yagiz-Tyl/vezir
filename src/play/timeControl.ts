// Süre modları ve satranç saati (React'ten bağımsız; Node testlerinde çalışır).
import type { Color } from '../chess/types.ts';

export type TcGroup = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'untimed';

export interface TimeControl {
  id: string;
  /** Başlangıç süresi (ms); 0 = süresiz */
  baseMs: number;
  /** Hamle başına artış (ms) */
  incMs: number;
  group: TcGroup;
}

const tc = (min: number, inc: number, group: TcGroup): TimeControl => ({ id: `${min}+${inc}`, baseMs: min * 60_000, incMs: inc * 1000, group });

export const TIME_CONTROLS: readonly TimeControl[] = [
  tc(1, 0, 'bullet'),
  tc(1, 1, 'bullet'),
  tc(2, 1, 'bullet'),
  tc(3, 0, 'blitz'),
  tc(3, 2, 'blitz'),
  tc(5, 0, 'blitz'),
  tc(5, 3, 'blitz'),
  tc(10, 0, 'rapid'),
  tc(10, 5, 'rapid'),
  tc(15, 10, 'rapid'),
  tc(30, 0, 'classical'),
  tc(30, 20, 'classical'),
  { id: 'none', baseMs: 0, incMs: 0, group: 'untimed' },
];
export const TC_GROUPS: readonly TcGroup[] = ['bullet', 'blitz', 'rapid', 'classical', 'untimed'];

export const timeControlById = (id: string): TimeControl => TIME_CONTROLS.find((t) => t.id === id) ?? TIME_CONTROLS.find((t) => t.id === '3+2')!;
export const isTimed = (tc: TimeControl) => tc.baseMs > 0;

/**
 * Satranç saati. Saat ilk hamleden sonra başlar (beyazın ilk hamlesi süresizdir, Lichess gibi).
 * Hamle yapan taraf `press` çağırır: harcadığı süre düşülür, artış eklenir, sıra rakibe geçer.
 */
export class ChessClock {
  private left: [number, number];
  private running: Color | null = null;
  private since = 0;

  constructor(readonly tc: TimeControl) {
    this.left = [tc.baseMs, tc.baseMs];
  }

  get active(): Color | null {
    return this.running;
  }

  /** `side` tarafının saatini `now` anında başlatır (diğeri durur). */
  start(side: Color, now: number): void {
    if (!isTimed(this.tc)) return;
    this.running = side;
    this.since = now;
  }

  /** Hamle yapıldı: `mover` tarafının süresi düşülür, artış eklenir ve rakibin saati başlar. */
  press(mover: Color, now: number): void {
    if (!isTimed(this.tc)) return;
    if (this.running === mover) {
      this.left[mover] = Math.max(0, this.left[mover] - (now - this.since)) + this.tc.incMs;
    }
    this.start((mover ^ 1) as Color, now);
  }

  /** Saati durdurur (oyun bitti). */
  stop(now: number): void {
    if (this.running !== null) this.left[this.running] = Math.max(0, this.left[this.running] - (now - this.since));
    this.running = null;
  }

  timeLeft(side: Color, now: number): number {
    if (!isTimed(this.tc)) return Infinity;
    const run = this.running === side ? now - this.since : 0;
    return Math.max(0, this.left[side] - run);
  }

  /** Süresi biten taraf (yoksa null). */
  flagged(now: number): Color | null {
    if (this.running === null) return null;
    return this.timeLeft(this.running, now) <= 0 ? this.running : null;
  }

  /** Geri alma için durum kopyası / geri yükleme. */
  snapshot(): [number, number] {
    return [this.left[0], this.left[1]];
  }
  restore(left: [number, number], side: Color | null, now: number): void {
    this.left = [left[0], left[1]];
    this.running = null;
    if (side !== null) this.start(side, now);
  }
}

/** "1:05", "0:09.4" (10 sn altında onda bir saniye). */
export function formatClock(ms: number): string {
  if (!Number.isFinite(ms)) return '∞';
  const t = Math.max(0, ms);
  if (t < 10_000) return `0:0${(Math.floor(t / 100) / 10).toFixed(1)}`;
  const s = Math.ceil(t / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * Botun bu hamle için düşünme bütçesi (ms): kalan süre ve artışa göre.
 * Lichess botunda 3+2'de kanıtlanmış hesabın ("old" süre planı) uygulama sürümü; ağ gecikmesi olmadığı için
 * pay küçüktür. Bullet'ta hızlı, uzun süre kontrolünde derin düşünür; zaman sıkıntısında artışla yaşar.
 */
export function moveBudgetMs(remainingMs: number, incMs: number, ply: number, overheadMs = 60): number {
  const movesLeft = Math.max(25, 40 - Math.floor(ply / 4));
  let t = remainingMs / movesLeft + incMs * 0.75 - overheadMs;
  t = Math.min(t, remainingMs * 0.1, 15_000); // telefonda tek hamleye 15 sn'den fazla düşünmesin
  if (remainingMs < 20_000) t = Math.min(t, remainingMs / 40 + incMs * 0.5 - overheadMs);
  return Math.max(30, Math.floor(t));
}
