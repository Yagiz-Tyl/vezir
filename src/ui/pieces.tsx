// Elle çizilmiş (özgün) SVG taş setleri: "klasik" ve Osmanlı esintili "saray" biçimi. 100x100 görünüm kutusu;
// renkler CSS'ten gelir (tahtanın data-pieces özelliği malzemeyi seçer: kalem işi, fildişi, çini, altın…).
import { createContext, memo, useContext, type ReactElement } from 'react';
import type { PieceShape } from './cosmetics.ts';

/** Seçili taş setinin çizim biçimi (kabuk ayarlardan sağlar). */
export const PieceShapeContext = createContext<PieceShape>('klasik');
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK } from '../chess/types.ts';

const BASE = <path d="M27 90 V82 Q27 77 33 77 H67 Q73 77 73 82 V90 Z" />;

function klasikShape(type: number): ReactElement {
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

// Saray biçimi: sarıklı piyon, mazgallı kule, sorguçlu at, lale başlı fil, kallavili vezir, sorguçlu şah.
function sarayShape(type: number): ReactElement {
  switch (type) {
    case PAWN:
      return (
        <>
          <circle cx="50" cy="12.5" r="3.2" />
          <path d="M37.5 31 C37 20 42 15 50 14.5 C58 15 63 20 62.5 31 C57 34.5 43 34.5 37.5 31 Z" />
          <path d="M40 76 Q42 57 46 45 H54 Q58 57 60 76 Z" />
          <path d="M38.5 37 H61.5 Q64 37 64 40 Q64 43 61.5 43 H38.5 Q36 43 36 40 Q36 37 38.5 37 Z" />
          <path d="M40 25.5 Q50 29.5 60 25.5" className="detail" />
          {BASE}
        </>
      );
    case ROOK:
      return (
        <>
          <path d="M28 36 V22 L33 15 L38 22 V27 H45 V22 L50 14 L55 22 V27 H62 V22 L67 15 L72 22 V36 L65 43 V68 L72 76 H28 L35 68 V43 Z" />
          <path d="M35 43 H65" className="detail" />
          <path d="M45.5 63 V54 Q50 46.5 54.5 54 V63" className="detail" />
          {BASE}
        </>
      );
    case KNIGHT:
      return (
        <>
          <path d="M44.5 21 C41 13 43 6.5 50.5 2 C49.5 8.5 51 13.5 54 19 Z" />
          <path d="M31 77 C31 58 38 50 46 43 C40 43 36 46 32 50 L25 46 C25 38 33 27 43 21 L43 12 L50 17 L57 13 L59 23 C71 29 75 45 73 60 L71 77 Z" />
          <circle cx="48" cy="29" r="2.6" className="eye" />
          <path d="M33 38 C40 35 52 33 60 31" className="detail" />
          <path d="M62 36 C66 44 66 54 63 64" className="detail" />
          {BASE}
        </>
      );
    case BISHOP:
      return (
        <>
          <path d="M50 6 C46.5 11 41 13 41.5 21.5 C42 28 46 31.5 50 31.5 C54 31.5 58 28 58.5 21.5 C59 13 53.5 11 50 6 Z" />
          <path d="M44 34 H56 C58 43 62.5 50 63.5 58 C64.5 66 63 70 64 75 H36 C37 70 35.5 66 36.5 58 C37.5 50 42 43 44 34 Z" />
          <path d="M50 11 C47.5 17 47.5 25 50 30.5 M50 11 C52.5 17 52.5 25 50 30.5" className="detail" />
          <path d="M37.5 63 H62.5" className="detail" />
          {BASE}
        </>
      );
    case QUEEN:
      return (
        <>
          <path d="M57 13 C58.5 5 64 1.5 71 1.5 C67 5.5 64 9.5 62.5 14 Z" />
          <path d="M35 17.5 C35 11 43 9 50 9 C57 9 65 11 65 17.5 L61.5 34 H38.5 Z" />
          <path d="M38 35 H62 C66.5 46 68.5 55.5 66 64 L70 76 H30 L34 64 C31.5 55.5 33.5 46 38 35 Z" />
          <path d="M37 24.5 Q50 28.5 63 24.5" className="detail" />
          <path d="M34.5 64 H65.5" className="detail" />
          <path d="M50 38 V61" className="detail" />
          {BASE}
        </>
      );
    case KING:
      return (
        <>
          <path d="M51.5 16 C49.5 8.5 51.5 2.5 58 0.5 C56 5.5 56 10.5 55.5 16 Z" />
          <path d="M29 30.5 C29 15 39 8.5 50 8.5 C61 8.5 71 15 71 30.5 C64 35 36 35 29 30.5 Z" />
          <path d="M36 35 H64 C70 46.5 72 56 68 64 L72 76 H28 L32 64 C28 56 30 46.5 36 35 Z" />
          <circle cx="50" cy="20" r="4" className="detail" />
          <path d="M32 25 Q50 32 68 25" className="detail" />
          <path d="M32 64 H68" className="detail" />
          <path d="M50 38 V61" className="detail" />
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
  /** Verilmezse seçili setin biçimi (bağlamdan) */
  shape?: PieceShape;
}

export const PieceSvg = memo(function PieceSvg({ code, shape }: Props) {
  const ctxShape = useContext(PieceShapeContext);
  const sh = shape ?? ctxShape;
  const color = code & 8 ? BLACK : 0;
  return (
    <svg viewBox="0 0 100 100" className={`piece-svg ${color === BLACK ? 'is-black' : 'is-white'}`} aria-hidden="true" focusable="false">
      <g className="piece-body" strokeLinejoin="round" strokeLinecap="round">
        {sh === 'saray' ? sarayShape(code & 7) : klasikShape(code & 7)}
      </g>
    </svg>
  );
});
