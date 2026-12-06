// Alttan açılan, sürükleyerek kapatılabilen genel panel.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconClose } from './icons.tsx';
import { useT } from '../i18n/react.tsx';

interface Props {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Sheet({ title, open, onClose, children }: Props) {
  const tr = useT();
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const startY = useRef<number | null>(null);
  const [dy, setDy] = useState(0);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const r = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), 260);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div className={`sheet-root${shown ? ' shown' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        className="sheet"
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
      >
        <div
          className="sheet-grab"
          onPointerDown={(e) => {
            startY.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (startY.current !== null) setDy(Math.max(0, e.clientY - startY.current));
          }}
          onPointerUp={() => {
            const far = dy > 110;
            startY.current = null;
            setDy(0);
            if (far) onClose();
          }}
          onPointerCancel={() => {
            startY.current = null;
            setDy(0);
          }}
        >
          <span className="grabber" />
        </div>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr.close} data-testid="sheet-close">
            <IconClose />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
