// Ekranların üst çubuğu: geri, başlık (isteğe bağlı), sağda ek öğeler ve ayarlar. Uygulama adı ya da motor adı yazmaz.
import type { ReactNode } from 'react';
import { useArenaT, useT } from '../i18n/react.tsx';
import { IconBack, IconSettings } from './icons.tsx';

export function AppBar({ title, onBack, onSettings, right }: { title?: ReactNode; onBack?: () => void; onSettings?: () => void; right?: ReactNode }) {
  const t = useT();
  const A = useArenaT();
  return (
    <header className="appbar">
      {onBack ? (
        <button className="icon-btn ghost" onClick={onBack} aria-label={A.back} data-testid="btn-back">
          <IconBack />
        </button>
      ) : (
        <span className="appbar-spacer" />
      )}
      <div className="appbar-title">{title}</div>
      <div className="appbar-right">
        {right}
        {onSettings && (
          <button className="icon-btn ghost" onClick={onSettings} aria-label={t.settings} data-testid="btn-settings">
            <IconSettings />
          </button>
        )}
      </div>
    </header>
  );
}
