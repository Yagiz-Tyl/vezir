import { useCallback, useEffect, useState } from 'react';
import { loadSettings, saveSettings, type Settings } from './settingsCore.ts';

export { DEFAULT_SETTINGS, sanitizeSettings, type BoardTheme, type Settings } from './settingsCore.ts';

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  return [settings, update];
}
