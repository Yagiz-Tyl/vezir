// "Taşları tanı": satranca yeni başlayanlar için taşların yürüyüşü ve temel kurallar.
// Her taş boş bir tahtada gösterilir; noktalar tek hamlede gidilebilen kareler, halkalar alınabilen taşlar.
import { memo } from 'react';
import type { ArenaMessages } from '../i18n/arena/index.ts';
import type { BoardTheme, PieceSet } from '../ui/cosmetics.ts';
import { MiniBoard } from '../ui/MiniBoard.tsx';
import { Sheet } from '../ui/Sheet.tsx';

const sq = (s: string) => (s.charCodeAt(1) - 49) * 8 + (s.charCodeAt(0) - 97);
const all = (list: string) => list.split(' ').map(sq);

/** Kayan taşlar için boş tahtada ışınlar */
function rays(from: string, dirs: [number, number][], max = 7): number[] {
  const f0 = from.charCodeAt(0) - 97;
  const r0 = from.charCodeAt(1) - 49;
  const out: number[] = [];
  for (const [df, dr] of dirs) {
    for (let k = 1; k <= max; k++) {
      const f = f0 + df * k;
      const r = r0 + dr * k;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      out.push(r * 8 + f);
    }
  }
  return out;
}
const ORTHO: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT: [number, number][] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

interface Demo {
  key: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  code: number;
  fen: string;
  dots: number[];
  rings?: number[];
}

const DEMOS: Demo[] = [
  // Piyon: e2'den bir ya da iki kare; d3'teki taşı alabilir
  { key: 'p', code: 1, fen: '8/8/8/8/8/3p4/4P3/8 w - - 0 1', dots: all('e3 e4'), rings: all('d3') },
  { key: 'n', code: 2, fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', dots: rays('d4', KNIGHT, 1) },
  { key: 'b', code: 3, fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', dots: rays('d4', DIAG) },
  { key: 'r', code: 4, fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', dots: rays('d4', ORTHO) },
  { key: 'q', code: 5, fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', dots: rays('d4', [...ORTHO, ...DIAG]) },
  { key: 'k', code: 6, fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', dots: rays('d4', [...ORTHO, ...DIAG], 1) },
];

// Kural örnekleri: mat (koridor matı), rok öncesi/sonrası, terfi
const RULE_BOARDS: Partial<Record<'goal' | 'castle' | 'promo', { fen: string; dots?: number[]; rings?: number[] }>> = {
  goal: { fen: '3R2k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', rings: all('g8') },
  castle: { fen: '8/8/8/8/8/8/8/4K2R w K - 0 1', dots: all('g1') },
  promo: { fen: '8/4P3/8/8/8/8/8/8 w - - 0 1', dots: all('e8') },
};

interface Props {
  open: boolean;
  onClose: () => void;
  A: ArenaMessages;
  pieceNames: Readonly<Record<number, string>>;
  theme: BoardTheme;
  pieceSet: PieceSet;
}

export const LearnSheet = memo(function LearnSheet({ open, onClose, A, pieceNames, theme, pieceSet }: Props) {
  const L = A.learn;
  return (
    <Sheet title={L.title} open={open} onClose={onClose}>
      <p className="learn-intro">{L.intro}</p>
      <div className="learn-grid">
        {DEMOS.map((d) => (
          <section key={d.key} className="learn-card" data-testid={`learn-${d.key}`}>
            <span className="learn-board">
              <MiniBoard fen={d.fen} theme={theme} pieceSet={pieceSet} flipped={false} dots={d.dots} rings={d.rings} />
            </span>
            <span className="learn-text">
              <h3>{pieceNames[d.code]}</h3>
              <p>{L.moves[d.key]}</p>
            </span>
          </section>
        ))}
      </div>
      <div className="learn-rules">
        {(['goal', 'check', 'castle', 'promo', 'ep'] as const).map((k) => {
          const b = RULE_BOARDS[k as 'goal' | 'castle' | 'promo'];
          return (
            <section key={k} className={`learn-rule${k === 'goal' ? ' goal' : ''}`}>
              {b && (
                <span className="learn-board small">
                  <MiniBoard fen={b.fen} theme={theme} pieceSet={pieceSet} flipped={false} dots={b.dots} rings={b.rings} />
                </span>
              )}
              <span className="learn-text">
                <h3>{L.rules[k].t}</h3>
                <p>{L.rules[k].d}</p>
              </span>
            </section>
          );
        })}
      </div>
    </Sheet>
  );
});
