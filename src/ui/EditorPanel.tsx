// "Tahta Düzenle" paneli: taş paleti, silgi, hamle sırası, rok hakları.
import { memo } from 'react';
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE } from '../chess/types.ts';
import type { Castling } from '../state/editor.ts';
import { IconCheck, IconClose, IconEraser, IconReset, IconTrash } from './icons.tsx';
import { PieceSvg } from './pieces.tsx';
import { useT } from '../i18n/react.tsx';

export type Tool = number | 'erase' | null;

interface Props {
  tool: Tool;
  setTool: (t: Tool) => void;
  turn: 'w' | 'b';
  setTurn: (t: 'w' | 'b') => void;
  castling: Castling;
  setCastling: (c: Castling) => void;
  error: string | null;
  onClear: () => void;
  onStart: () => void;
  onDone: () => void;
  onCancel: () => void;
}

const ORDER = [KING, QUEEN, ROOK, BISHOP, KNIGHT, PAWN];

export const EditorPanel = memo(function EditorPanel(p: Props) {
  const t = useT();
  const row = (color: 0 | 1) => (
    <div className="palette-row" role="group" aria-label={color === WHITE ? t.whitePieces : t.blackPieces}>
      {ORDER.map((pt) => {
        const code = pt | (color === BLACK ? 8 : 0);
        return (
          <button
            key={code}
            className={`pal${p.tool === code ? ' active' : ''}`}
            onClick={() => p.setTool(p.tool === code ? null : code)}
            aria-label={t.pieceLabel(color === WHITE, pt)}
            aria-pressed={p.tool === code}
            data-testid={`pal-${color === WHITE ? 'w' : 'b'}${'.PNBRQK'[pt]}`}
          >
            <PieceSvg code={code} />
          </button>
        );
      })}
    </div>
  );

  const flag = (k: keyof Castling, label: string) => (
    <label className={`chip-toggle${p.castling[k] ? ' on' : ''}`}>
      <input type="checkbox" checked={p.castling[k]} onChange={(e) => p.setCastling({ ...p.castling, [k]: e.target.checked })} />
      {label}
    </label>
  );

  return (
    <section className="card editor" data-testid="editor-panel">
      <div className="card-head">
        <span className="eyebrow">{t.editTitle}</span>
        <button className="link-btn" onClick={p.onCancel} data-testid="edit-cancel">
          <IconClose /> {t.cancel}
        </button>
      </div>
      <p className="hint">{t.editHint}</p>
      {row(WHITE)}
      {row(BLACK)}

      <div className="editor-tools">
        <button className={`tool${p.tool === 'erase' ? ' active' : ''}`} onClick={() => p.setTool(p.tool === 'erase' ? null : 'erase')} aria-pressed={p.tool === 'erase'} data-testid="tool-erase">
          <IconEraser /> {t.eraser}
        </button>
        <button className="tool" onClick={p.onClear} data-testid="edit-clear">
          <IconTrash /> {t.clear}
        </button>
        <button className="tool" onClick={p.onStart} data-testid="edit-start">
          <IconReset /> {t.startPosition}
        </button>
      </div>

      <div className="editor-opts">
        <div className="seg" role="group" aria-label={t.sideToMove}>
          <button className={p.turn === 'w' ? 'on' : ''} onClick={() => p.setTurn('w')} data-testid="turn-w">{t.toMove(true)}</button>
          <button className={p.turn === 'b' ? 'on' : ''} onClick={() => p.setTurn('b')} data-testid="turn-b">{t.toMove(false)}</button>
        </div>
        <div className="castle-row" role="group" aria-label={t.castlingRights}>
          {flag('K', t.castleWK)}
          {flag('Q', t.castleWQ)}
          {flag('k', t.castleBK)}
          {flag('q', t.castleBQ)}
        </div>
      </div>

      {p.error && (
        <p className="form-error" role="alert" data-testid="edit-error">
          {p.error}
        </p>
      )}
      <button className="cta" onClick={p.onDone} data-testid="edit-done">
        <IconCheck /> {t.analyzePosition}
      </button>
    </section>
  );
});
