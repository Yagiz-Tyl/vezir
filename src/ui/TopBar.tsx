// Bota karşı oyun ve bulmaca ekranlarının üst çubuğu (analiz ekranıyla aynı görünüm).
import type { EngineHandle } from '../state/useAnalysis.ts';
import { useT } from '../i18n/react.tsx';
import { KING } from '../chess/types.ts';
import { IconSettings } from './icons.tsx';
import { PieceSvg } from './pieces.tsx';

export function TopBar({ subtitle, engine, onSettings }: { subtitle: string; engine: EngineHandle; onSettings: () => void }) {
  const t = useT();
  const engineName = engine.status ? (engine.status.kind === 'builtin' ? t.engineBuiltin : engine.status.label) : null;
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          <PieceSvg code={KING} />
        </span>
        <div>
          <h1>Vezir</h1>
          <p className="sub">
            {subtitle}
            <span className="dot-sep">·</span>
            <span className={`eng ${engine.status?.kind ?? 'loading'}`} data-testid="engine-chip">
              {engineName ?? (engine.error ? t.noEngine : t.enginePreparing)}
            </span>
          </p>
        </div>
      </div>
      <button className="icon-btn" onClick={onSettings} aria-label={t.settings} data-testid="btn-settings">
        <IconSettings />
      </button>
    </header>
  );
}
