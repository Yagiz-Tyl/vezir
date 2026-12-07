// Tahtanın üstünde/altında oyuncu şeridi: portre ya da renk taşı, ad, aldığı taşlar, saat; sırası gelen vurgulanır.
import { memo, type ReactNode } from 'react';
import type { PieceView } from '../state/game.ts';
import { PieceSvg } from './pieces.tsx';

const START = [0, 8, 2, 2, 2, 1, 1];
const VALUE = [0, 1, 3, 3, 5, 9, 0];

/** `color` tarafının aldığı rakip taşları (tür listesi, değerce sıralı) ve malzeme farkı. */
export function captured(pieces: PieceView[], color: 0 | 1): { types: number[]; diff: number } {
  const count = [
    [0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0],
  ];
  for (const p of pieces) count[p.code >> 3][p.code & 7]++;
  const opp = color ^ 1;
  const types: number[] = [];
  for (const t of [1, 2, 3, 4, 5]) {
    // Terfi eden piyonlar: taş fazlası piyon sayısından düşülür
    const missing = START[t] - count[opp][t];
    for (let i = 0; i < missing; i++) types.push(t);
  }
  const mat = (c: number) => [1, 2, 3, 4, 5].reduce((n, t) => n + VALUE[t] * count[c][t], 0);
  return { types: types.sort((a, b) => a - b), diff: mat(color) - mat(opp) };
}

interface Props {
  avatar: ReactNode;
  name: ReactNode;
  sub?: ReactNode;
  active: boolean;
  clock?: string | null;
  low?: boolean;
  caps: { types: number[]; diff: number };
  /** Aldığı taşların rengi (rakibin rengi) */
  capColor: 0 | 1;
  testid: string;
  clockTestid?: string;
  extra?: ReactNode;
}

export const PlayerStrip = memo(function PlayerStrip(p: Props) {
  return (
    <div className={`pstrip${p.active ? ' active' : ''}`} data-testid={p.testid}>
      <span className="pstrip-avatar">{p.avatar}</span>
      <span className="pstrip-main">
        <span className="pstrip-name">
          {p.name}
          {p.extra}
        </span>
        <span className="pstrip-caps" aria-hidden="true">
          {p.caps.types.map((t, i) => (
            <span key={i} className={`cap t${t}`}>
              <PieceSvg code={t | (p.capColor << 3)} />
            </span>
          ))}
          {p.caps.diff > 0 && <span className="cap-diff">+{p.caps.diff}</span>}
          {p.sub}
        </span>
      </span>
      {p.clock != null && (
        <span className={`clock${p.low ? ' low' : ''}`} data-testid={p.clockTestid}>
          {p.clock}
        </span>
      )}
    </div>
  );
});
