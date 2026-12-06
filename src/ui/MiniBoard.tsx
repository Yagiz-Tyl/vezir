// Küçük, etkileşimsiz tahta önizlemesi (ana sayfadaki günün bulmacası, hazine örnekleri).
import { memo, useMemo } from 'react';
import { Game } from '../state/game.ts';
import { BLACK } from '../chess/types.ts';
import type { BoardTheme, PieceSet } from './cosmetics.ts';
import { PieceSvg } from './pieces.tsx';

export const MiniBoard = memo(function MiniBoard({ fen, theme, pieceSet, flipped }: { fen: string; theme: BoardTheme; pieceSet: PieceSet; flipped?: boolean }) {
  const { pieces, flip } = useMemo(() => {
    const g = new Game(fen);
    return { pieces: g.pieces(), flip: flipped ?? g.pos.turn === BLACK };
  }, [fen, flipped]);
  const squares = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) squares.push(<rect key={r * 8 + c} x={c} y={r} width={1} height={1} className={(r + c) % 2 === 0 ? 'sq-light' : 'sq-dark'} />);
  return (
    <span className="mini-board board" data-theme={theme} data-pieces={pieceSet} aria-hidden="true">
      <svg className="board-squares" viewBox="0 0 8 8" shapeRendering="crispEdges">
        {squares}
      </svg>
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
