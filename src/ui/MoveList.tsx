// Hamle listesi: tahtanın altında yatay kayan şerit (masaüstünde panelde sarılır).
// Taş harfleri yerine dilden bağımsız taş simgeleri kullanılır (♞f3); son hamle vurgulanır ve görünür tutulur.
import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';

const FIG: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };

/** "Nf3" → "♞f3", "exd8=Q+" → "exd8=♛+" */
export function figurine(san: string): string {
  return san.replace(/^[KQRBN]/, (c) => FIG[c]).replace(/=([QRBN])/, (_, c: string) => '=' + FIG[c]);
}

interface Props {
  sans: readonly string[];
  /** İlk hamlenin yarım hamle numarası (0 = beyazın 1. hamlesi) */
  firstPly: number;
  /** Listenin uzunluğu (dizi yerinde değiştiği için yeniden çizim anahtarı) */
  count: number;
  label: string;
  emptyText?: string;
}

export const MoveList = memo(function MoveList({ sans, firstPly, count, label, emptyText }: Props) {
  const ref = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Yatayda sona kaydır (masaüstünde dikey liste ise aşağı)
    el.scrollLeft = el.scrollWidth;
    el.scrollTop = el.scrollHeight;
  }, [count]);

  if (!count) {
    return emptyText ? (
      <p className="movelist empty" aria-label={label}>
        {emptyText}
      </p>
    ) : null;
  }
  const items: ReactNode[] = [];
  for (let i = 0; i < count; i++) {
    const ply = firstPly + i;
    const white = ply % 2 === 0;
    if (white || i === 0) {
      items.push(
        <li key={`n${i}`} className="mv-no" aria-hidden="true">
          {Math.floor(ply / 2) + 1}.{white ? '' : '..'}
        </li>,
      );
    }
    items.push(
      <li key={i} className={`mv${i === count - 1 ? ' last' : ''}`}>
        {figurine(sans[i])}
      </li>,
    );
  }
  return (
    <ol className="movelist" ref={ref} aria-label={label} data-testid="movelist">
      {items}
    </ol>
  );
});
