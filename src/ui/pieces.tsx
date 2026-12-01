// Elle çizilmiş (özgün) SVG taş seti. 100x100 görünüm kutusu; renkler CSS değişkenlerinden gelir.
import { memo, type ReactElement } from 'react';
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK } from '../chess/types.ts';

const BASE = <path d="M27 90 V82 Q27 77 33 77 H67 Q73 77 73 82 V90 Z" />;

function shape(type: number): ReactElement {
  switch (type) {
    case PAWN:
      return (
        <>
          <circle cx="50" cy="30" r="12.5" />
          <path d="M39 76 Q41 56 45.5 46 H54.5 Q59 56 61 76 Z" />
          <path d="M37 47 H63 Q65 47 65 50 Q65 53 63 53 H37 Q35 53 35 50 Q35 47 37 47 Z" />
          {BASE}
        </>
      );
    case ROOK:
      return (
        <>
          <path d="M29 18 H41 V27 H46 V18 H54 V27 H59 V18 H71 V38 L64 45 V68 L71 76 H29 L36 68 V45 L29 38 Z" />
          <path d="M36 45 H64" className="detail" />
          {BASE}
        </>
      );
    case KNIGHT:
      return (
        <>
          <path d="M31 77 C31 58 38 50 46 43 C40 43 36 46 32 50 L25 46 C25 38 33 27 43 21 L43 12 L50 17 L57 13 L59 23 C71 29 75 45 73 60 L71 77 Z" />
          <circle cx="48" cy="29" r="2.6" className="eye" />
          <path d="M31 40 L26 44" className="detail" />
          <path d="M62 36 C66 44 66 54 63 64" className="detail" />
          {BASE}
        </>
      );
    case BISHOP:
      return (
        <>
          <circle cx="50" cy="15" r="5.5" />
          <path d="M50 21 C65 31 68 45 58 54 C60 59 62 66 64 75 H36 C38 66 40 59 42 54 C32 45 35 31 50 21 Z" />
          <path d="M44 37 L56 47" className="detail" />
          <path d="M37 63 H63" className="detail" />
          {BASE}
        </>
      );
    case QUEEN:
      return (
        <>
          <path d="M24 32 L33 62 L37 35 L45 60 L50 28 L55 60 L63 35 L67 62 L76 32 L71 76 H29 Z" />
          <circle cx="24" cy="29" r="4.2" />
          <circle cx="37" cy="30" r="4.2" />
          <circle cx="50" cy="23" r="4.6" />
          <circle cx="63" cy="30" r="4.2" />
          <circle cx="76" cy="29" r="4.2" />
          <path d="M33 66 H67" className="detail" />
          {BASE}
        </>
      );
    case KING:
      return (
        <>
          <path d="M47 6 H53 V13 H60 V19 H53 V27 H47 V19 H40 V13 H47 Z" />
          <path d="M50 28 C67 28 76 43 69 57 L72 76 H28 L31 57 C24 43 33 28 50 28 Z" />
          <path d="M33 62 H67" className="detail" />
          <path d="M40 44 Q50 38 60 44" className="detail" />
          {BASE}
        </>
      );
    default:
      return <></>;
  }
}

interface Props {
  /** Taş kodu: tür | renk << 3 */
  code: number;
}

export const PieceSvg = memo(function PieceSvg({ code }: Props) {
  const color = code & 8 ? BLACK : 0;
  return (
    <svg viewBox="0 0 100 100" className={`piece-svg ${color === BLACK ? 'is-black' : 'is-white'}`} aria-hidden="true" focusable="false">
      <g className="piece-body" strokeLinejoin="round" strokeLinecap="round">
        {shape(code & 7)}
      </g>
    </svg>
  );
});
