// Uygulama kabuğu: açılışta ana sayfa (mod seçimi); oradan bota karşı oyun, bulmaca, analiz ve hazineye gidilir.
// Açılan ekranlar bağlı kalır, böylece ana sayfaya dönünce oyun, bulmaca ve analiz kaybolmaz; yalnız görünen ekran
// motoru kullanır. Tarayıcının/telefonun geri hareketi ana sayfaya döner. Ayarlar ve dil burada tutulur.
import { hasSavedGame } from '../play/savedGame.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { langInfo, resolveLang } from '../i18n/index.ts';
import { LangContext } from '../i18n/react.tsx';
import { Game } from '../state/game.ts';
import { useSettings } from '../state/settings.ts';
import { pieceDef } from '../ui/cosmetics.ts';
import { PieceShapeContext } from '../ui/pieces.tsx';
import { App } from './App.tsx';
import { BotScreen } from './BotScreen.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { PuzzleScreen } from './PuzzleScreen.tsx';
import { TreasuryScreen } from './TreasuryScreen.tsx';

export type Route = 'home' | 'analysis' | 'bot' | 'puzzle' | 'treasury';
const SCREENS: readonly Route[] = ['analysis', 'bot', 'puzzle', 'treasury'];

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

/** Taş setlerinin degrade dolguları (CSS `fill: url(#…)` ile kullanılır). */
function PieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="g-fildisi-w" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#e3cf9f" />
        </linearGradient>
        <linearGradient id="g-fildisi-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5a3d2b" />
          <stop offset="1" stopColor="#1d120c" />
        </linearGradient>
        <linearGradient id="g-altin-w" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#d5dbe3" />
          <stop offset="1" stopColor="#9aa4b1" />
        </linearGradient>
        <linearGradient id="g-altin-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6d77c" />
          <stop offset="0.5" stopColor="#c8922c" />
          <stop offset="1" stopColor="#7a4f10" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Shell() {
  const settingsState = useSettings();
  const [settings] = settingsState;
  const lang = resolveLang(settings.lang);
  const [route, setRoute] = useState<Route>('home');
  const [visited, setVisited] = useState<ReadonlySet<Route>>(() => new Set());
  const [analysisGame, setAnalysisGame] = useState<{ game: Game; key: number } | null>(null);
  const [botLive, setBotLive] = useState(hasSavedGame);
  const [puzzleReq, setPuzzleReq] = useState(0);

  useEffect(() => {
    document.documentElement.lang = langInfo(lang).tag;
  }, [lang]);

  // Açılışta her zaman ana sayfa; adres çubuğundaki eski #ekran yok sayılır.
  useEffect(() => {
    history.replaceState({ route: 'home' }, '', location.pathname + location.search);
    const onPop = (e: PopStateEvent) => {
      const r = (e.state as { route?: Route } | null)?.route;
      setRoute(r && (SCREENS as readonly string[]).includes(r) ? r : 'home');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const routeRef = useRef<Route>('home');
  routeRef.current = route;
  const go = useCallback((r: Route) => {
    const cur = routeRef.current;
    if (cur === r) return;
    if (r !== 'home') setVisited((v) => (v.has(r) ? v : new Set([...v, r])));
    if (r === 'home') {
      const st = history.state as { route?: Route } | null;
      if (st?.route && st.route !== 'home') history.back();
    } else if (cur === 'home') history.pushState({ route: r }, '', `#${r}`);
    else history.replaceState({ route: r }, '', `#${r}`);
    routeRef.current = r;
    setRoute(r);
    window.scrollTo(0, 0);
  }, []);
  const home = useCallback(() => go('home'), [go]);

  const openInAnalysis = useCallback(
    (startFen: string, moves: string[]) => {
      setAnalysisGame({ game: replay(startFen, moves), key: Date.now() });
      go('analysis');
    },
    [go],
  );

  const openDailyPuzzle = useCallback(() => {
    setPuzzleReq((n) => n + 1);
    go('puzzle');
  }, [go]);

  return (
    <LangContext.Provider value={lang}>
      <PieceShapeContext.Provider value={pieceDef(settings.pieceSet).shape}>
        <PieceDefs />
        {route === 'home' && (
          <HomeScreen
            onPlay={() => go('bot')}
            onPuzzle={openDailyPuzzle}
            onAnalysis={() => go('analysis')}
            onTreasury={() => go('treasury')}
            botLive={botLive}
            settingsState={settingsState}
          />
        )}
        {visited.has('analysis') && (
          <div className="screen" hidden={route !== 'analysis'} data-testid="screen-analysis">
            <App key={analysisGame?.key ?? 0} onBack={home} initialGame={analysisGame?.game} active={route === 'analysis'} settingsState={settingsState} />
          </div>
        )}
        {visited.has('bot') && (
          <div className="screen" hidden={route !== 'bot'} data-testid="screen-bot">
            <BotScreen onBack={home} onAnalyze={openInAnalysis} active={route === 'bot'} settingsState={settingsState} onLiveChange={setBotLive} onTreasury={() => go('treasury')} />
          </div>
        )}
        {visited.has('puzzle') && (
          <div className="screen" hidden={route !== 'puzzle'} data-testid="screen-puzzle">
            <PuzzleScreen onBack={home} onAnalyze={openInAnalysis} settingsState={settingsState} dailyRequest={puzzleReq} />
          </div>
        )}
        {route === 'treasury' && (
          <div className="screen" data-testid="screen-treasury">
            <TreasuryScreen onBack={home} settingsState={settingsState} />
          </div>
        )}
      </PieceShapeContext.Provider>
    </LangContext.Provider>
  );
}
