// Bota karşı oyun ve bulmaca ekranlarının üst çubuğu (analiz ekranıyla aynı görünüm).
import type { EngineHandle } from '../state/useAnalysis.ts';
import { TX } from '../play/strings.ts';
import { KING } from '../chess/types.ts';
import { IconSettings } from './icons.tsx';
import { PieceSvg } from './pieces.tsx';

export function TopBar({ subtitle, engine, onSettings }: { subtitle: string; engine: EngineHandle; onSettings: () => void }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          <PieceSvg code={KING} />
        </span>
        <div>
          <h1>{TX.brand}</h1>
          <p className="sub">
            {subtitle}
            <span className="dot-sep">·</span>
            <span className={`eng ${engine.status?.kind ?? 'loading'}`} data-testid="engine-chip">
              {engine.status ? engine.status.label : engine.error ? 'Motor yok' : 'Motor hazırlanıyor'}
            </span>
          </p>
        </div>
      </div>
      <button className="icon-btn" onClick={onSettings} aria-label={TX.settings} data-testid="btn-settings">
        <IconSettings />
      </button>
    </header>
  );
}
