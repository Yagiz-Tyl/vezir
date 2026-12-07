// Küçük, etkileşimsiz tahta önizlemesi (ana sayfadaki günün bulmacası, hazine örnekleri).
import { memo, useMemo } from 'react';
import type { BoardTheme, PieceSet } from './cosmetics.ts';
import { PieceSvg } from './pieces.tsx';

export const MiniBoard = memo(function MiniBoard({
  fen,
  theme,
  pieceSet,
  flipped,
  dots,
  rings,
}: {
  fen: string;
  theme: BoardTheme;
  pieceSet: PieceSet;
  flipped?: boolean;
  /** Nokta konacak kareler (0 = a1 … 63 = h8) */
  dots?: readonly number[];
  /** Halka konacak kareler (alınabilen taşlar) */
  rings?: readonly number[];
}) {
  const { pieces, flip } = useMemo(() => {
    // Yalnız taş dizilimi okunur: şahsız öğretici konumlar da çizilebilir
    const [place = '', turn = 'w'] = fen.split(' ');
    const out: { id: number; idx: number; code: number }[] = [];
    let r = 7;
    let f = 0;
    for (const ch of place) {
      if (ch === '/') {
        r--;
        f = 0;
      } else if (ch >= '1' && ch <= '8') {
        f += Number(ch);
      } else {
        const t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1;
        if (t > 0 && r >= 0 && f < 8) out.push({ id: out.length + 1, idx: r * 8 + f, code: t | (ch === ch.toLowerCase() ? 8 : 0) });
        f++;
      }
    }
    return { pieces: out, flip: flipped ?? turn === 'b' };
  }, [fen, flipped]);
  const squares = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) squares.push(<rect key={r * 8 + c} x={c} y={r} width={1} height={1} className={(r + c) % 2 === 0 ? 'sq-light' : 'sq-dark'} />);
  return (
    <span className="mini-board board" data-theme={theme} data-pieces={pieceSet} aria-hidden="true">
      <svg className="board-squares" viewBox="0 0 8 8" shapeRendering="crispEdges">
        {squares}
      </svg>
      {!!(dots?.length || rings?.length) && (
        <svg className="mini-marks" viewBox="0 0 8 8">
          {dots?.map((i) => {
            const c = flip ? 7 - (i & 7) : i & 7;
            const r = flip ? i >> 3 : 7 - (i >> 3);
            return <circle key={`d${i}`} cx={c + 0.5} cy={r + 0.5} r={0.17} className="mini-dot" />;
          })}
          {rings?.map((i) => {
            const c = flip ? 7 - (i & 7) : i & 7;
            const r = flip ? i >> 3 : 7 - (i >> 3);
            return <circle key={`r${i}`} cx={c + 0.5} cy={r + 0.5} r={0.43} className="mini-ring" />;
          })}
        </svg>
      )}
      <span className="pieces">
        {pieces.map((p) => {
          const file = p.idx & 7;
          const rank = p.idx >> 3;
          const col = flip ? 7 - file : file;
          const row = flip ? rank : 7 - rank;
          return (
            <span key={p.id} className="piece" style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}>
              <PieceSvg code={p.code} />
            </span>
          );
        })}
      </span>
    </span>
  );
});
