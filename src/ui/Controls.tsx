// Başparmakla ulaşılabilen alt kontrol çubuğu.
import { memo } from 'react';
import { IconEdit, IconFlip, IconReset, IconSpark, IconUndo } from './icons.tsx';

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
  return (
    <nav className="controls" aria-label="Kontroller">
      <button className="ctl" onClick={p.onUndo} disabled={!p.canUndo} aria-label="Hamleyi geri al" data-testid="btn-undo">
        <IconUndo />
        <span>Geri al</span>
      </button>
      <button className="ctl" onClick={p.onFlip} aria-label="Tahtayı çevir" data-testid="btn-flip">
        <IconFlip />
        <span>Çevir</span>
      </button>
      <button className="ctl primary" onClick={p.onAsk} disabled={p.asking || !p.canAsk} aria-label="AI Koça Sor" data-testid="btn-ask">
        <IconSpark />
        <span>{p.asking ? 'Düşünüyor…' : 'AI Koça Sor'}</span>
      </button>
      <button className="ctl" onClick={p.onReset} aria-label="Başlangıç pozisyonu" data-testid="btn-reset">
        <IconReset />
        <span>Sıfırla</span>
      </button>
      <button className="ctl" onClick={p.onEdit} aria-label="Tahtayı düzenle" data-testid="btn-edit">
        <IconEdit />
        <span>Düzenle</span>
      </button>
    </nav>
  );
});
