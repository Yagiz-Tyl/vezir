// Başparmakla ulaşılabilen alt kontrol çubuğu.
import { memo } from 'react';
import { IconEdit, IconFlip, IconReset, IconSpark, IconUndo } from './icons.tsx';
import { useT } from '../i18n/react.tsx';

interface Props {
  canUndo: boolean;
  asking: boolean;
  /** Oyun bittiyse analiz istenemez */
  canAsk: boolean;
  onUndo: () => void;
  onFlip: () => void;
  onReset: () => void;
  onEdit: () => void;
  onAsk: () => void;
}

export const Controls = memo(function Controls(p: Props) {
  const t = useT();
  return (
    <nav className="controls" aria-label={t.controls}>
      <button className="ctl" onClick={p.onUndo} disabled={!p.canUndo} aria-label={t.undoAria} data-testid="btn-undo">
        <IconUndo />
        <span>{t.undo}</span>
      </button>
      <button className="ctl" onClick={p.onFlip} aria-label={t.flipAria} data-testid="btn-flip">
        <IconFlip />
        <span>{t.flip}</span>
      </button>
      <button className="ctl primary" onClick={p.onAsk} disabled={p.asking || !p.canAsk} aria-label={t.askCoach} data-testid="btn-ask">
        <IconSpark />
        <span>{p.asking ? t.thinking : t.askCoach}</span>
      </button>
      <button className="ctl" onClick={p.onReset} aria-label={t.resetAria} data-testid="btn-reset">
        <IconReset />
        <span>{t.reset}</span>
      </button>
      <button className="ctl" onClick={p.onEdit} aria-label={t.editAria} data-testid="btn-edit">
        <IconEdit />
        <span>{t.edit}</span>
      </button>
    </nav>
  );
});
