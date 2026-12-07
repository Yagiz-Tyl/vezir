// Etkileşimli tahta: SVG kareler + mutlak konumlu taşlar (kayma animasyonu) + SVG oklar.
// Dokun-dokun ve sürükle-bırak aynı işaretçi (pointer) olaylarıyla çalışır.
import { memo, useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactElement, type ReactNode } from 'react';
import type { PieceView } from '../state/game.ts';
import type { BoardTheme, PieceSet } from './cosmetics.ts';
import { PieceSvg } from './pieces.tsx';
import { useT } from '../i18n/react.tsx';

export interface ArrowSpec {
  from: number;
  to: number;
  kind: 'best' | 'second';
}

export interface TargetSpec {
  idx: number;
  capture: boolean;
}

interface Props {
  pieces: PieceView[];
  flipped: boolean;
  theme: BoardTheme;
  /** Taş seti (malzeme renkleri CSS'ten) */
  pieceSet?: PieceSet;
  coords: boolean;
  lastMove: { from: number; to: number } | null;
  checkSq: number;
  selected: number | null;
  targets: TargetSpec[];
  arrows: ArrowSpec[];
  canDrag: (idx: number) => boolean;
  onTap: (idx: number) => void;
  onDragStart: (idx: number) => void;
  /** `to` tahta dışıysa -1 */
  onDrop: (from: number, to: number) => void;
  editing?: boolean;
  children?: ReactNode;
}

const FILES = 'abcdefgh';
const DRAG_THRESHOLD = 7;

function colRow(idx: number, flipped: boolean): { col: number; row: number } {
  const file = idx & 7;
  const rank = idx >> 3;
  return { col: flipped ? 7 - file : file, row: flipped ? rank : 7 - rank };
}

function sqName(idx: number): string {
  return FILES[idx & 7] + String((idx >> 3) + 1);
}

function arrowPoints(x1: number, y1: number, x2: number, y2: number, w: number, headLen: number, headW: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const sx = x1 + ux * 0.2;
  const sy = y1 + uy * 0.2;
  const tx = x2 - ux * 0.1;
  const ty = y2 - uy * 0.1;
  const bx = tx - ux * headLen;
  const by = ty - uy * headLen;
  const h = w / 2;
  const hh = headW / 2;
  return [
    [sx + px * h, sy + py * h],
    [bx + px * h, by + py * h],
    [bx + px * hh, by + py * hh],
    [tx, ty],
    [bx - px * hh, by - py * hh],
    [bx - px * h, by - py * h],
    [sx - px * h, sy - py * h],
  ]
    .map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`)
    .join(' ');
}

interface Press {
  idx: number;
  pieceId: number;
  x: number;
  y: number;
  drag: boolean;
}

export const Board = memo(function Board(props: Props) {
  const { pieces, flipped, theme, coords, lastMove, checkSq, selected, targets, arrows, editing, children } = props;
  const tr = useT();
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null);
  const [ghosts, setGhosts] = useState<PieceView[]>([]);
  const prev = useRef<PieceView[]>([]);

  // Çevirme animasyonu: yeni yerleşim hemen çizilir ve tahta 180°'den 0°'ye döner (taşlar dik kalır).
  // İç katman yeniden kurulur (anahtar), böylece taşlar karşı köşeye kayarak gitmez.
  const [shownFlip, setShownFlip] = useState(flipped);
  const [spin, setSpin] = useState(0);
  const [doneSpin, setDoneSpin] = useState(0);
  if (shownFlip !== flipped) {
    setShownFlip(flipped);
    setSpin((n) => n + 1);
  }
  const spinning = spin !== doneSpin;
  useEffect(() => {
    if (spin === doneSpin) return undefined;
    const t = window.setTimeout(() => setDoneSpin(spin), 600);
    return () => window.clearTimeout(t);
  }, [spin, doneSpin]);

  // Alınan taşın sönerek kaybolması: yalnızca "yeni kimlik gelmeden taş eksildiyse" (= hamle).
  useEffect(() => {
    const now = new Set(pieces.map((p) => p.id));
    const before = new Set(prev.current.map((p) => p.id));
    const removed = prev.current.filter((p) => !now.has(p.id));
    const added = pieces.some((p) => !before.has(p.id));
    prev.current = pieces;
    if (removed.length > 0 && removed.length <= 2 && !added) {
      setGhosts(removed);
      const t = window.setTimeout(() => setGhosts([]), 230);
      return () => window.clearTimeout(t);
    }
    setGhosts([]);
    return undefined;
  }, [pieces]);

  function squareAt(clientX: number, clientY: number): number {
    const el = ref.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    const fx = (clientX - r.left) / r.width;
    const fy = (clientY - r.top) / r.height;
    if (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) return -1;
    const col = Math.floor(fx * 8);
    const row = Math.floor(fy * 8);
    const file = flipped ? 7 - col : col;
    const rank = flipped ? row : 7 - row;
    return rank * 8 + file;
  }

  function toBoardUnits(clientX: number, clientY: number): { x: number; y: number } {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * 8, y: ((clientY - r.top) / r.height) * 8 };
  }

  function onPointerDown(e: RPointerEvent<HTMLDivElement>): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Terfi seçici gibi üst katmanlar kendi tıklamalarını almalı (işaretçiyi yakalama).
    if ((e.target as Element).closest('.promo, .result-veil, button')) return;
    const idx = squareAt(e.clientX, e.clientY);
    if (idx < 0) return;
    const piece = pieces.find((p) => p.idx === idx);
    press.current = { idx, pieceId: piece?.id ?? -1, x: e.clientX, y: e.clientY, drag: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* bazı tarayıcılarda sentetik olaylarda hata verebilir */
    }
  }

  function onPointerMove(e: RPointerEvent<HTMLDivElement>): void {
    const p = press.current;
    if (!p) return;
    if (!p.drag) {
      if (p.pieceId < 0 || Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return;
      if (!props.canDrag(p.idx)) return;
      p.drag = true;
      props.onDragStart(p.idx);
    }
    const u = toBoardUnits(e.clientX, e.clientY);
    setDrag({ id: p.pieceId, x: u.x, y: u.y });
  }

  function onPointerUp(e: RPointerEvent<HTMLDivElement>): void {
    const p = press.current;
    press.current = null;
    if (!p) return;
    if (p.drag) {
      setDrag(null);
      props.onDrop(p.idx, squareAt(e.clientX, e.clientY));
    } else if (squareAt(e.clientX, e.clientY) === p.idx) {
      props.onTap(p.idx);
    }
  }

  function onPointerCancel(): void {
    press.current = null;
    setDrag(null);
  }

  const lastSet = lastMove ? new Set([lastMove.from, lastMove.to]) : null;
  const targetMap = new Map(targets.map((t) => [t.idx, t.capture]));

  const squares: ReactElement[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = flipped ? 7 - col : col;
      const rank = flipped ? row : 7 - row;
      const idx = rank * 8 + file;
      const light = (file + rank) % 2 === 1;
      const cls = light ? 'sq-light' : 'sq-dark';
      squares.push(<rect key={idx} x={col} y={row} width={1} height={1} className={cls} />);
      if (lastSet?.has(idx)) squares.push(<rect key={`l${idx}`} x={col} y={row} width={1} height={1} className="sq-last" />);
      if (selected === idx) squares.push(<rect key={`s${idx}`} x={col} y={row} width={1} height={1} className="sq-selected" />);
      if (checkSq === idx) squares.push(<rect key={`c${idx}`} x={col} y={row} width={1} height={1} className="sq-check" />);
      const cap = targetMap.get(idx);
      if (cap === true) {
        squares.push(<circle key={`t${idx}`} cx={col + 0.5} cy={row + 0.5} r={0.43} className="target-capture" />);
      } else if (cap === false) {
        squares.push(<circle key={`t${idx}`} cx={col + 0.5} cy={row + 0.5} r={0.17} className="target-dot" />);
      }
      if (coords) {
        const light2 = light ? 'coord-on-light' : 'coord-on-dark';
        if (col === 0) {
          squares.push(
            <text key={`r${idx}`} x={col + 0.07} y={row + 0.24} className={`coord ${light2}`}>
              {rank + 1}
            </text>,
          );
        }
        if (row === 7) {
          squares.push(
            <text key={`f${idx}`} x={col + 0.93} y={row + 0.93} textAnchor="end" className={`coord ${light2}`}>
              {FILES[file]}
            </text>,
          );
        }
      }
    }
  }

  const center = (idx: number): { x: number; y: number } => {
    const { col, row } = colRow(idx, flipped);
    return { x: col + 0.5, y: row + 0.5 };
  };

  // İkinci en iyi ok altta, en iyi ok üstte çizilir.
  const orderedArrows = [...arrows].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'second' ? -1 : 1));

  const renderPiece = (p: PieceView, extra = ''): ReactElement => {
    const { col, row } = colRow(p.idx, flipped);
    const isDrag = drag?.id === p.id;
    const transform = isDrag
      ? `translate(${(drag.x - 0.5) * 100}%, ${(drag.y - 0.5) * 100}%) scale(1.14)`
      : `translate(${col * 100}%, ${row * 100}%)`;
    return (
      <div
        key={`${extra}${p.id}`}
        className={`piece${isDrag ? ' dragging' : ''}${extra ? ' ghost' : ''}`}
        style={{ transform }}
        data-sq={sqName(p.idx)}
        data-piece={`${p.code & 8 ? 'b' : 'w'}${'.PNBRQK'[p.code & 7]}`}
      >
        <PieceSvg code={p.code} />
      </div>
    );
  };

  return (
    <div
      ref={ref}
      className={`board${editing ? ' editing' : ''}${spinning ? ' spinning' : ''}`}
      data-theme={theme}
      data-pieces={props.pieceSet ?? 'klasik'}
      data-testid="board"
      role="application"
      aria-label={tr.chessboard}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div className="board-inner" key={spin}>
      <svg className="board-squares" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
        {squares}
      </svg>
      <div className="pieces">
        {ghosts.map((g) => renderPiece(g, 'g'))}
        {pieces.map((p) => renderPiece(p))}
      </div>
      <svg className="board-arrows" viewBox="0 0 8 8" aria-hidden="true">
        {orderedArrows.map((a) => {
          const s = center(a.from);
          const t = center(a.to);
          const best = a.kind === 'best';
          return (
            <polygon
              key={`${a.kind}-${a.from}-${a.to}`}
              className={`arrow arrow-${a.kind}`}
              points={arrowPoints(s.x, s.y, t.x, t.y, best ? 0.2 : 0.11, best ? 0.42 : 0.3, best ? 0.46 : 0.3)}
              style={{ transformOrigin: `${s.x}px ${s.y}px` }}
            />
          );
        })}
      </svg>
      </div>
      {children}
    </div>
  );
});
