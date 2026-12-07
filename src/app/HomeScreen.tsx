// Ana sayfa: uygulama açılınca kullanıcı ne yapmak istediğini buradan seçer. Uygulama adı ya da motor bilgisi yazmaz;
// öne çıkan şey sıradaki rakip (bot portresi) ve günün bulmacası.
import { useEffect, useMemo, useState } from 'react';
import { BOTS, botById } from '../bots/roster.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import type { BotKey } from '../i18n/arena/types.ts';
import { dailyIndex, dayNumber, type Puzzle } from '../puzzle/puzzles.ts';
import { loadPuzzles } from '../puzzle/data.ts';
import { beatenCount, botStore, isBeaten, nextChallenger } from '../state/progress.ts';
import { useBotProgress, usePuzzleProgress, useUnlockContext } from '../state/useProgress.ts';
import { useSettings } from '../state/settings.ts';
import { useEngine } from '../state/useAnalysis.ts';
import { streakOf } from '../puzzle/puzzles.ts';
import { BOARDS, isUnlocked, PIECES } from '../ui/cosmetics.ts';
import { IconBoard, IconChest, IconFlame, IconSettings, IconStar8 } from '../ui/icons.tsx';
import { MiniBoard } from '../ui/MiniBoard.tsx';
import { PieceSvg } from '../ui/pieces.tsx';
import { LearnSheet } from './LearnSheet.tsx';
import { Portrait } from '../ui/Portrait.tsx';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';
import { puzzleThemeOf } from '../ui/puzzleThemes.ts';
import { ThemeTag } from '../ui/ThemeTag.tsx';

type SettingsState = ReturnType<typeof useSettings>;

interface Props {
  onPlay: () => void;
  onPuzzle: () => void;
  onAnalysis: () => void;
  onTreasury: () => void;
  botLive: boolean;
  settingsState: SettingsState;
}

export function HomeScreen({ onPlay, onPuzzle, onAnalysis, onTreasury, botLive, settingsState }: Props) {
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const M = messages(lang);
  const A = M.arena;
  const T = M.play;
  const engine = useEngine();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [learnOpen, setLearnOpen] = useState(false);
  const bots = useBotProgress();
  const pz = usePuzzleProgress();
  const ctx = useUnlockContext();

  const challengerId = nextChallenger(bots);
  const allBeaten = beatenCount(bots) === BOTS.length;
  const focusId = botLive ? bots.last : allBeaten ? bots.last : challengerId;
  const focus = botById(focusId);
  const focusKey = focus.id as BotKey;

  const [today] = useState(() => dayNumber(new Date()));
  const [daily, setDaily] = useState<Puzzle | null>(null);
  useEffect(() => {
    let alive = true;
    loadPuzzles().then(
      (d) => {
        const list = d.byLevel[pz.level];
        if (alive && list.length) setDaily(list[dailyIndex(list.length, today, pz.level)]);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [pz.level, today]);
  const dailyDone = !!daily && pz.solved.includes(daily.id) && pz.dailyDays.includes(today);
  const streak = streakOf(pz.dailyDays, today);
  const theme = daily ? puzzleThemeOf(daily.themes) : null;

  const openCount = useMemo(() => [...BOARDS, ...PIECES].filter((x) => isUnlocked(x.unlock, ctx)).length, [ctx]);
  const total = BOARDS.length + PIECES.length;

  const pickBot = (id: string) => {
    botStore.set((p) => ({ ...p, last: id }));
    onPlay();
  };

  return (
    <div className="home" data-testid="screen-home">
      <header className="appbar home-bar">
        <span className="home-mark" aria-hidden="true">
          <IconStar8 size={24} />
        </span>
        <h1 className="sr-only">{A.home.aria}</h1>
        <button className="icon-btn ghost" onClick={() => setSettingsOpen(true)} aria-label={M.ui.settings} data-testid="btn-settings">
          <IconSettings />
        </button>
      </header>

      <section className="hero" data-testid="home-play">
        <button className="hero-main" onClick={() => pickBot(focus.id)} aria-label={A.home.play}>
          <Portrait spec={focus.portrait} size={118} beaten={isBeaten(bots, focus.id)} />
          <span className="hero-text">
            <span className="hero-kicker">{botLive ? A.home.resume : allBeaten ? A.home.playAgain : A.home.nextUp}</span>
            <span className="hero-name">{A.bots.names[focusKey]}</span>
            <span className="hero-meta">
              {A.bots.titles[focusKey]} <span className="rating">{A.bots.rating(focus.rating)}</span>
            </span>
            <span className="hero-quote">“{A.bots.greet[focusKey]}”</span>
          </span>
        </button>
        <div className="roster-strip" role="list" aria-label={A.bots.pick}>
          {BOTS.map((b) => (
            <button
              key={b.id}
              role="listitem"
              className={`mini-bot${b.id === focus.id ? ' on' : ''}${isBeaten(bots, b.id) ? ' won' : ''}`}
              onClick={() => pickBot(b.id)}
              aria-label={`${A.bots.names[b.id as BotKey]}${isBeaten(bots, b.id) ? ` · ${A.bots.beaten}` : ''}`}
              data-testid={`home-bot-${b.id}`}
            >
              <Portrait spec={b.portrait} size={38} />
            </button>
          ))}
        </div>
        <div className="hero-foot">
          <span className="muted">{A.home.conquered(beatenCount(bots), BOTS.length)}</span>
          <button className="cta" onClick={() => pickBot(focus.id)} data-testid="home-play-btn">
            {botLive ? A.home.resume : A.home.play}
          </button>
        </div>
      </section>

      <button className={`tile puzzle-tile${dailyDone ? ' done' : ''}`} onClick={onPuzzle} data-testid="home-puzzle">
        <span className="tile-board">{daily ? <MiniBoard fen={daily.fen} theme={settings.boardTheme} pieceSet={settings.pieceSet} /> : <span className="mini-board sk" />}</span>
        <span className="tile-text">
          <span className="tile-title">{A.home.puzzle}</span>
          {theme && <ThemeTag theme={theme} label={T.themes[theme.key]} />}
          <span className="tile-sub">{dailyDone ? A.home.puzzleDone : A.home.puzzleToday}</span>
          <span className={`streak-pill${streak ? ' hot' : ''}`} data-testid="home-streak">
            <IconFlame /> {T.streak(streak)}
          </span>
        </span>
      </button>

      <div className="tile-row">
        <button className="tile small" onClick={onAnalysis} data-testid="home-analysis">
          <span className="tile-icon">
            <IconBoard />
          </span>
          <span className="tile-title">{A.home.analysis}</span>
          <span className="tile-sub">{A.home.analysisSub}</span>
        </button>
        <button className="tile small" onClick={onTreasury} data-testid="home-treasury">
          <span className="tile-icon gold">
            <IconChest />
          </span>
          <span className="tile-title">{A.home.treasury}</span>
          <span className="tile-sub">{A.home.treasurySub(openCount, total)}</span>
        </button>
      </div>

      <button className="tile learn-tile" onClick={() => setLearnOpen(true)} data-testid="home-learn">
        <span className="learn-tile-pieces" aria-hidden="true">
          <PieceSvg code={2} />
          <PieceSvg code={5 | 8} />
          <PieceSvg code={3} />
        </span>
        <span className="tile-text">
          <span className="tile-title">{A.learn.tile}</span>
          <span className="tile-sub">{A.learn.tileSub}</span>
        </span>
      </button>

      <LearnSheet open={learnOpen} onClose={() => setLearnOpen(false)} A={A} pieceNames={M.ui.pieces} theme={settings.boardTheme} pieceSet={settings.pieceSet} />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} engine={engine.status} engineError={engine.error} fen="" />
    </div>
  );
}
