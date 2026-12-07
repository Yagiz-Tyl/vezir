// Tahtada hamle girişi (dokun-dokun, sürükle-bırak, terfi seçimi): bota karşı oyun ve bulmaca ekranları ortak kullanır.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BLACK, from64, moveFlags, movePromo, moveTo } from '../chess/types.ts';
import { haptics } from '../audio/haptics.ts';
import { sfx } from '../audio/sfx.ts';
import type { Game, MoveResult, PieceView } from '../state/game.ts';
import type { TargetSpec } from '../ui/Board.tsx';
import { PieceSvg } from '../ui/pieces.tsx';
import { useT } from '../i18n/react.tsx';

/** Hamle sonrası ses ve titreşim (analiz ekranıyla aynı). */
export function moveFeedback(r: MoveResult): void {
  if (r.status.kind !== 'ongoing') {
    sfx.end();
    haptics.end();
  } else if (r.check) {
    sfx.check();
    haptics.check();
  } else if (r.promotion) {
    sfx.promote();
    haptics.move();
  } else if (r.castle) {
    sfx.castle();
    haptics.move();
  } else if (r.capture) {
    sfx.capture();
    haptics.capture();
  } else {
    sfx.move();
    haptics.move();
  }
}

export interface BoardInput {
  pieces: PieceView[];
  selected: number | null;
  setSelected: (idx: number | null) => void;
  targets: TargetSpec[];
  onTap: (idx: number) => void;
  canDrag: (idx: number) => boolean;
  onDragStart: (idx: number) => void;
  onDrop: (from: number, to: number) => void;
  promoNode: ReactNode;
}

/**
 * `enabled` yanlışken taşlar oynatılamaz (bot düşünüyor, oyun bitti…). `onMove` yasal bir hamle kodu alır;
 * hamleyi oynamak ve sonrasını yönetmek ekrana kalır.
 */
export function useBoardInput(game: Game, fen: string, enabled: boolean, onMove: (m: number) => void): BoardInput {
  const t = useT();
  const [selected, setSelected] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ moves: number[] } | null>(null);

  useEffect(() => {
    setSelected(null);
    setPromo(null);
  }, [fen, enabled]);

  const pieces = useMemo(() => game.pieces(), [game, fen]); // eslint-disable-line react-hooks/exhaustive-deps

  const own = useCallback(
    (idx: number) => enabled && pieces.some((p) => p.idx === idx && p.code >> 3 === game.pos.turn),
    [enabled, pieces, game],
  );

  const targets = useMemo<TargetSpec[]>(() => {
    if (selected === null || !enabled) return [];
    const seen = new Map<number, boolean>();
    for (const m of game.legalFrom(selected)) seen.set(moveTo(m), (moveFlags(m) & 3) !== 0);
    return [...seen.entries()].map(([to, capture]) => ({ idx: (to >> 4) * 8 + (to & 7), capture }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, fen, selected, enabled]);

  const attempt = useCallback(
    (from: number, to: number) => {
      const t = from64(to);
      const cands = game.legalFrom(from).filter((m) => moveTo(m) === t);
      if (!cands.length) {
        sfx.illegal();
        haptics.illegal();
        setSelected(null);
        return;
      }
      if (cands.some((m) => movePromo(m))) {
        setPromo({ moves: cands });
        return;
      }
      setSelected(null);
      onMove(cands[0]);
    },
    [game, onMove],
  );

  const onTap = useCallback(
    (idx: number) => {
      if (!enabled || promo) return;
      if (selected !== null && idx === selected) return setSelected(null);
      if (selected !== null && targets.some((t) => t.idx === idx)) return attempt(selected, idx);
      if (own(idx)) {
        setSelected(idx);
        haptics.select();
        return;
      }
      setSelected(null);
    },
    [enabled, promo, selected, targets, attempt, own],
  );

  const canDrag = useCallback((idx: number) => !promo && own(idx), [promo, own]);
  const onDragStart = useCallback((idx: number) => {
    setSelected(idx);
    haptics.select();
  }, []);
  const onDrop = useCallback(
    (from: number, to: number) => {
      if (to < 0 || to === from || !enabled) return;
      attempt(from, to);
    },
    [attempt, enabled],
  );

  const promoNode = promo ? (
    <div className="promo" data-testid="promo">
      <div className="promo-card">
        <span>{t.promotion}</span>
        <div className="promo-row">
          {[5, 4, 3, 2].map((pt) => (
            <button
              key={pt}
              className="pal"
              aria-label={t.pieces[pt]}
              data-testid={`promo-${'.PNBRQK'[pt].toLowerCase()}`}
              onClick={() => {
                const m = promo.moves.find((x) => movePromo(x) === pt);
                setPromo(null);
                setSelected(null);
                if (m !== undefined) onMove(m);
              }}
            >
              <PieceSvg code={pt | (game.pos.turn === BLACK ? 8 : 0)} />
            </button>
          ))}
        </div>
        <button className="link-btn" onClick={() => setPromo(null)}>
          {t.cancel}
        </button>
      </div>
    </div>
  ) : null;

  return { pieces, selected, setSelected, targets, onTap, canDrag, onDragStart, onDrop, promoNode };
}
