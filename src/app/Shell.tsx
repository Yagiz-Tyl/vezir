// Uygulama kabuğu: mod seçimi (Analiz · Bota karşı · Bulmaca). Yalnız seçili ekran bağlanır, böylece
// motor aynı anda tek ekrana hizmet eder.
import { useCallback, useState } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { Game } from '../state/game.ts';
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
  const [mode, setModeState] = useState<AppMode>(loadMode);
  const [analysisGame, setAnalysisGame] = useState<{ game: Game; key: number } | null>(null);

  const setMode = useCallback((m: AppMode) => {
    setModeState(m);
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
  if (mode === 'bot') return <BotScreen modeBar={bar} onAnalyze={openInAnalysis} />;
  if (mode === 'puzzle') return <PuzzleScreen modeBar={bar} onAnalyze={openInAnalysis} />;
  return <App key={analysisGame?.key ?? 0} modeBar={bar} initialGame={analysisGame?.game} />;
}
