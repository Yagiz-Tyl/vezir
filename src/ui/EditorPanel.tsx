// "Tahta Düzenle" paneli: taş paleti, silgi, hamle sırası, rok hakları.
import { memo } from 'react';
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE } from '../chess/types.ts';
import type { Castling } from '../state/editor.ts';
import { IconCheck, IconClose, IconEraser, IconReset, IconTrash } from './icons.tsx';
import { PieceSvg } from './pieces.tsx';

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
const NAMES: Record<number, string> = { [KING]: 'Şah', [QUEEN]: 'Vezir', [ROOK]: 'Kale', [BISHOP]: 'Fil', [KNIGHT]: 'At', [PAWN]: 'Piyon' };

export const EditorPanel = memo(function EditorPanel(p: Props) {
  const row = (color: 0 | 1) => (
    <div className="palette-row" role="group" aria-label={color === WHITE ? 'Beyaz taşlar' : 'Siyah taşlar'}>
      {ORDER.map((t) => {
        const code = t | (color === BLACK ? 8 : 0);
        return (
          <button
            key={code}
            className={`pal${p.tool === code ? ' active' : ''}`}
            onClick={() => p.setTool(p.tool === code ? null : code)}
            aria-label={`${color === WHITE ? 'Beyaz' : 'Siyah'} ${NAMES[t]}`}
            aria-pressed={p.tool === code}
            data-testid={`pal-${color === WHITE ? 'w' : 'b'}${'.PNBRQK'[t]}`}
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
        <span className="eyebrow">Tahta düzenle</span>
        <button className="link-btn" onClick={p.onCancel} data-testid="edit-cancel">
          <IconClose /> Vazgeç
        </button>
      </div>
      <p className="hint">Bir taş seç, kareye dokun. Taşları sürükleyerek taşı; tahtanın dışına bırakarak sil.</p>
      {row(WHITE)}
      {row(BLACK)}

      <div className="editor-tools">
        <button className={`tool${p.tool === 'erase' ? ' active' : ''}`} onClick={() => p.setTool(p.tool === 'erase' ? null : 'erase')} aria-pressed={p.tool === 'erase'} data-testid="tool-erase">
          <IconEraser /> Silgi
        </button>
        <button className="tool" onClick={p.onClear} data-testid="edit-clear">
          <IconTrash /> Temizle
        </button>
        <button className="tool" onClick={p.onStart} data-testid="edit-start">
          <IconReset /> Başlangıç
        </button>
      </div>

      <div className="editor-opts">
        <div className="seg" role="group" aria-label="Hamle sırası">
          <button className={p.turn === 'w' ? 'on' : ''} onClick={() => p.setTurn('w')} data-testid="turn-w">Sıra beyazda</button>
          <button className={p.turn === 'b' ? 'on' : ''} onClick={() => p.setTurn('b')} data-testid="turn-b">Sıra siyahta</button>
        </div>
        <div className="castle-row" role="group" aria-label="Rok hakları">
          {flag('K', 'B kısa')}
          {flag('Q', 'B uzun')}
          {flag('k', 'S kısa')}
          {flag('q', 'S uzun')}
        </div>
      </div>

      {p.error && (
        <p className="form-error" role="alert" data-testid="edit-error">
          {p.error}
        </p>
      )}
      <button className="cta" onClick={p.onDone} data-testid="edit-done">
        <IconCheck /> Pozisyonu analiz et
      </button>
    </section>
  );
});
