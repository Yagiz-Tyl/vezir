// Uygulama kabuğu: mod seçimi (Analiz · Bota karşı · Bulmaca). Açılan ekranlar bağlı kalır, böylece mod
// değiştirince oyun, bulmaca ve analiz kaybolmaz; yalnız görünen ekran motoru kullanır. Ayarlar ve dil burada
// tutulur, tüm ekranlar paylaşır.
import { useCallback, useEffect, useState } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { langInfo, resolveLang } from '../i18n/index.ts';
import { LangContext } from '../i18n/react.tsx';
import { Game } from '../state/game.ts';
import { useSettings } from '../state/settings.ts';
import { ModeBar, APP_MODES, type AppMode } from '../ui/ModeBar.tsx';
import { App } from './App.tsx';
import { BotScreen } from './BotScreen.tsx';
import { PuzzleScreen } from './PuzzleScreen.tsx';

const MODE_KEY = 'vezir/mod';

function loadMode(): AppMode {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return (APP_MODES as readonly string[]).includes(m ?? '') ? (m as AppMode) : 'analysis';
  } catch {
    return 'analysis';
  }
}

/** Oyunu baştan oynatarak analiz ekranına taşır (geri alma geçmişi korunur). */
function replay(startFen: string, moves: string[]): Game {
  const g = new Game(startFen);
  for (const u of moves) {
    const m = parseUciMove(g.pos, u);
    if (m === null) break;
    g.play(m);
  }
  return g;
}

export function Shell() {
  const settingsState = useSettings();
  const lang = resolveLang(settingsState[0].lang);
  const [mode, setModeState] = useState<AppMode>(loadMode);
  const [visited, setVisited] = useState<ReadonlySet<AppMode>>(() => new Set([mode]));
  const [analysisGame, setAnalysisGame] = useState<{ game: Game; key: number } | null>(null);

  useEffect(() => {
    document.documentElement.lang = langInfo(lang).tag;
  }, [lang]);

  const setMode = useCallback((m: AppMode) => {
    setModeState(m);
    setVisited((v) => (v.has(m) ? v : new Set([...v, m])));
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* yok say */
    }
  }, []);

  const openInAnalysis = useCallback(
    (startFen: string, moves: string[]) => {
      setAnalysisGame({ game: replay(startFen, moves), key: Date.now() });
      setMode('analysis');
    },
    [setMode],
  );

  const bar = <ModeBar mode={mode} onChange={setMode} />;
  return (
    <LangContext.Provider value={lang}>
      {visited.has('analysis') && (
        <div className="screen" hidden={mode !== 'analysis'} data-testid="screen-analysis">
          <App key={analysisGame?.key ?? 0} modeBar={bar} initialGame={analysisGame?.game} active={mode === 'analysis'} settingsState={settingsState} />
        </div>
      )}
      {visited.has('bot') && (
        <div className="screen" hidden={mode !== 'bot'} data-testid="screen-bot">
          <BotScreen modeBar={bar} onAnalyze={openInAnalysis} active={mode === 'bot'} settingsState={settingsState} />
        </div>
      )}
      {visited.has('puzzle') && (
        <div className="screen" hidden={mode !== 'puzzle'} data-testid="screen-puzzle">
          <PuzzleScreen modeBar={bar} onAnalyze={openInAnalysis} settingsState={settingsState} />
        </div>
      )}
    </LangContext.Provider>
  );
}
