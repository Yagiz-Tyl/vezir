// Üstteki mod seçici: Analiz · Bota karşı · Bulmaca.
import { memo } from 'react';
import { usePlayT } from '../i18n/react.tsx';

export type AppMode = 'analysis' | 'bot' | 'puzzle';
export const APP_MODES: readonly AppMode[] = ['analysis', 'bot', 'puzzle'];

export const ModeBar = memo(function ModeBar({ mode, onChange }: { mode: AppMode; onChange: (m: AppMode) => void }) {
  const T = usePlayT();
  return (
    <nav className="seg modebar" role="tablist" aria-label={T.modesAria}>
      {APP_MODES.map((m) => (
        <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => onChange(m)} data-testid={`mode-${m}`}>
          {T.modes[m]}
        </button>
      ))}
    </nav>
  );
});
