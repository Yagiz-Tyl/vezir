// Üstteki mod seçici: Analiz · Bota karşı · Bulmaca.
import { memo } from 'react';
import { TX } from '../play/strings.ts';

export type AppMode = 'analysis' | 'bot' | 'puzzle';
export const APP_MODES: readonly AppMode[] = ['analysis', 'bot', 'puzzle'];

export const ModeBar = memo(function ModeBar({ mode, onChange }: { mode: AppMode; onChange: (m: AppMode) => void }) {
  return (
    <nav className="seg modebar" role="tablist" aria-label={TX.modesAria}>
      {APP_MODES.map((m) => (
        <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => onChange(m)} data-testid={`mode-${m}`}>
          {TX.modes[m]}
        </button>
      ))}
    </nav>
  );
});
