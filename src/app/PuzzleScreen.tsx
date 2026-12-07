// Günlük bulmaca ve alıştırma: tema başlığı tahtanın üstünde büyük; Kolay / Orta / Zor; temaya göre alıştırma;
// seri sayacı, yanlışta tekrar dene, aşamalı ipucu, çözümü göster.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { BLACK, WHITE } from '../chess/types.ts';
import { sfx } from '../audio/sfx.ts';
import { haptics } from '../audio/haptics.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import type { ThemeKey } from '../i18n/play/types.ts';
import { moveFeedback, useBoardInput } from '../play/useBoardInput.tsx';
import {
  checkMove, dailyIndex, dayNumber, nextPractice, PUZZLE_LEVELS, recordDaily, recordSolved, streakOf, type Puzzle, type PuzzleLevel,
} from '../puzzle/puzzles.ts';
import { loadPuzzles, type PuzzleData } from '../puzzle/data.ts';
import { Game } from '../state/game.ts';
import { pvSan } from '../coach/ruleCoach.ts';
import { MoveList } from '../ui/MoveList.tsx';
import { puzzleStore } from '../state/progress.ts';
import { useSettings } from '../state/settings.ts';
import { useEngine } from '../state/useAnalysis.ts';
import { usePuzzleProgress } from '../state/useProgress.ts';
import { AppBar } from '../ui/AppBar.tsx';
import { Board, type ArrowSpec } from '../ui/Board.tsx';
import { IconBulb, IconEye, IconFlame, IconFlip, IconNext, IconReset } from '../ui/icons.tsx';
import { PICKABLE, puzzleThemes, themeView } from '../ui/puzzleThemes.ts';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { ThemeTag } from '../ui/ThemeTag.tsx';

type PState = 'play' | 'wrong' | 'solved' | 'shown';
type Kind = 'daily' | 'practice';
const uciToIdx = (sq: string) => (sq.charCodeAt(1) - 49) * 8 + (sq.charCodeAt(0) - 97);
/** Temaya göre alıştırmada seviyede bu kadardan az bulmaca varsa tüm seviyelerden seçilir. */
const MIN_THEME_POOL = 8;

type SettingsState = ReturnType<typeof useSettings>;

export function PuzzleScreen({ onBack, onAnalyze, settingsState, dailyRequest }: { onBack: () => void; onAnalyze: (startFen: string, moves: string[]) => void; settingsState: SettingsState; dailyRequest: number }) {
  const engine = useEngine();
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const T = messages(lang).play;
  const A = messages(lang).arena;
  const ui = messages(lang).ui;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [data, setData] = useState<PuzzleData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const progress = usePuzzleProgress();
  const setProgress = puzzleStore.set;
  const [today] = useState(() => dayNumber(new Date()));
  const [kind, setKind] = useState<Kind>('daily');
  const [themeFilter, setThemeFilter] = useState<ThemeKey | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [game, setGame] = useState(() => new Game());
  const [step, setStep] = useState(0);
  const [pstate, setPstate] = useState<PState>('play');
  const [hintStep, setHintStep] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; id: number } | null>(null);
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const timers = useRef<number[]>([]);
  const recent = useRef<string[]>([]);

  useEffect(() => {
    sfx.setEnabled(settings.sound);
    haptics.setEnabled(settings.haptics);
  }, [settings.sound, settings.haptics]);

  useEffect(() => {
    let alive = true;
    loadPuzzles().then(
      (d) => alive && setData(d),
      () => alive && setLoadError(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const level = progress.level;
  const daily = useMemo(() => {
    const list = data?.byLevel[level];
    if (!list?.length) return null;
    return list[dailyIndex(list.length, today, level)];
  }, [data, level, today]);

  const open = useCallback((p: Puzzle | null) => {
    clearTimers();
    setPuzzle(p);
    const g = new Game(p?.fen);
    setGame(g);
    setStep(0);
    setPstate('play');
    setHintStep(0);
    setFlash(null);
    setFlipped(g.pos.turn === BLACK);
    if (p) recent.current = [...recent.current.slice(-20), p.id];
  }, []);

  // Seviye ya da veri değişince (ya da ana sayfadan "günün bulmacası" istenince) günün bulmacası açılır
  useEffect(() => {
    if (kind === 'daily') open(daily);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily]);
  useEffect(() => {
    if (!dailyRequest) return;
    setKind('daily');
    setThemeFilter(null);
    open(daily);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyRequest]);

  const setLevel = (l: PuzzleLevel) => {
    setKind('daily');
    setThemeFilter(null);
    setProgress((p) => ({ ...p, level: l }));
    if (l === level) open(daily);
  };

  const fen = game.fen;
  const solverWhite = puzzle ? Game.colorOf(new Game(puzzle.fen).pos.turn) === 'w' : true;
  const canMove = !!puzzle && (pstate === 'play' || pstate === 'wrong') && step < (puzzle?.moves.length ?? 0) && game.pos.turn === (solverWhite ? WHITE : BLACK);

  const markSolved = useCallback(
    (p: Puzzle, counts: boolean) => {
      setPstate(counts ? 'solved' : 'shown');
      if (!counts) return;
      setProgress((pr) => {
        let n = recordSolved(pr, p.id);
        if (kind === 'daily') n = recordDaily(n, today);
        return n;
      });
    },
    [kind, today, setProgress],
  );

  const onMove = useCallback(
    (m: number) => {
      if (!puzzle || !canMove) return;
      const before = game.pos.clone();
      const r = game.play(m);
      const verdict = checkMove(puzzle, step, before, r.uci);
      setHintStep(0);
      if (verdict === 'wrong') {
        sfx.illegal();
        haptics.illegal();
        setPstate('wrong');
        setFlash({ ok: false, id: Date.now() });
        bump();
        later(() => {
          game.undo();
          bump();
        }, 650);
        return;
      }
      moveFeedback(r);
      setFlash({ ok: true, id: Date.now() });
      bump();
      if (verdict === 'solved') {
        markSolved(puzzle, true);
        return;
      }
      setPstate('play');
      const reply = puzzle.moves[step + 1];
      setStep(step + 2);
      later(() => {
        const rm = parseUciMove(game.pos, reply);
        if (rm === null) return;
        moveFeedback(game.play(rm));
        bump();
      }, 450);
    },
    [puzzle, canMove, game, step, bump, markSolved],
  );
  const input = useBoardInput(game, fen, canMove, onMove);

  const showSolution = () => {
    if (!puzzle || pstate === 'solved' || pstate === 'shown') return;
    clearTimers();
    const g = new Game(puzzle.fen);
    for (let i = 0; i < step; i++) {
      const m = parseUciMove(g.pos, puzzle.moves[i]);
      if (m !== null) g.play(m);
    }
    setGame(g);
    setPstate('shown');
    puzzle.moves.slice(step).forEach((u, i) =>
      later(() => {
        const m = parseUciMove(g.pos, u);
        if (m === null) return;
        moveFeedback(g.play(m));
        bump();
      }, 400 + i * 650),
    );
  };

  const themePool = useCallback(
    (key: ThemeKey | null): Puzzle[] => {
      if (!data) return [];
      if (!key) return data.byLevel[level];
      const inLevel = data.byLevel[level].filter((p) => p.themes.includes(key));
      return inLevel.length >= MIN_THEME_POOL ? inLevel : data.all.filter((p) => p.themes.includes(key));
    },
    [data, level],
  );

  const next = (key: ThemeKey | null = themeFilter) => {
    if (!data) return;
    setKind('practice');
    open(nextPractice(themePool(key), progress.solved, recent.current));
  };

  const pickTheme = (key: ThemeKey | null) => {
    setThemeFilter(key);
    setThemesOpen(false);
    next(key);
  };

  const themeCounts = useMemo(() => {
    const m = new Map<ThemeKey, number>();
    if (!data) return m;
    for (const k of PICKABLE) m.set(k, data.all.filter((p) => p.themes.includes(k)).length);
    return m;
  }, [data]);

  const hintArrows = useMemo<ArrowSpec[]>(() => {
    if (!puzzle || hintStep < 2 || !canMove) return [];
    const u = puzzle.moves[step];
    return [{ from: uciToIdx(u.slice(0, 2)), to: uciToIdx(u.slice(2, 4)), kind: 'best' }];
  }, [puzzle, hintStep, step, canMove]);
  const hint = () => {
    if (!puzzle || !canMove) return;
    const nextStep = Math.min(2, hintStep + 1);
    setHintStep(nextStep);
    if (nextStep === 1) input.setSelected(uciToIdx(puzzle.moves[step].slice(0, 2)));
  };

  // --- Görünüm ---
  const streak = streakOf(progress.dailyDays, today);
  const dailyDone = !!daily && progress.solved.includes(daily.id) && progress.dailyDays.includes(today);
  const themes = puzzle ? puzzleThemes(puzzle.themes, 3) : [];
  const lead = themes[0] ?? null;
  const message = !puzzle
    ? loadError
      ? T.puzzleLoadError
      : T.puzzleLoading
    : pstate === 'solved'
      ? kind === 'daily'
        ? T.puzzleSolvedDaily
        : T.puzzleSolved
      : pstate === 'shown'
        ? T.puzzleShown
        : pstate === 'wrong'
          ? T.puzzleWrong
          : hintStep === 1
            ? T.hintPiece
            : step > 0
              ? T.puzzleGood
              : solverWhite
                ? A.puzzle.findWhite
                : A.puzzle.findBlack;

  const finished = pstate === 'solved' || pstate === 'shown';
  // Çözülünce ya da çözüm gösterilince: tüm çözüm hattı (taş simgeleriyle)
  const lesson = useMemo(() => {
    if (!finished || !puzzle) return null;
    const sans = pvSan(puzzle.fen, puzzle.moves);
    const parts = puzzle.fen.split(' ');
    const firstPly = (Math.max(1, Number(parts[5]) || 1) - 1) * 2 + (parts[1] === 'b' ? 1 : 0);
    return sans.length ? { sans, firstPly } : null;
  }, [finished, puzzle]);
  const title = kind === 'daily' ? T.puzzleDaily : themeFilter ? T.themes[themeFilter] : T.puzzleMore;
  return (
    <div className="app play puzzle-screen" onPointerDown={() => sfx.unlock()}>
      <AppBar
        onBack={onBack}
        title={<span className="appbar-sub">{title}</span>}
        right={
          <span className={`streak-pill${streak ? ' hot' : ''}`} data-testid="streak" title={T.bestStreak(progress.bestStreak)}>
            <IconFlame /> {streak}
          </span>
        }
        onSettings={() => setSettingsOpen(true)}
      />
      <main className="stage">
        <div className="board-box">
          <div className="puzzle-head" data-testid="puzzle-head">
            {lead ? <ThemeTag theme={lead} label={T.themes[lead.key]} big /> : <span className="ptag big cat-phase">{title}</span>}
            <span className="puzzle-meta">
              {themes.slice(1).map((t) => (
                <ThemeTag key={t.key} theme={t} label={T.themes[t.key]} />
              ))}
              {puzzle && <span className="rating-badge">{puzzle.rating}</span>}
            </span>
          </div>
          <div className={`turn-line ${pstate}`} data-testid="puzzle-msg" aria-live="polite">
            <span className={`color-dot ${solverWhite ? 'w' : 'b'}`} aria-hidden="true" />
            <span>{message}</span>
          </div>
          <div className="board-frame">
            <Board
              pieces={input.pieces}
              flipped={flipped}
              theme={settings.boardTheme}
              pieceSet={settings.pieceSet}
              coords={settings.coords}
              lastMove={game.lastMove}
              checkSq={game.checkSquare()}
              selected={input.selected}
              targets={input.targets}
              arrows={hintArrows}
              canDrag={input.canDrag}
              onTap={input.onTap}
              onDragStart={input.onDragStart}
              onDrop={input.onDrop}
            >
              {input.promoNode}
              {flash && <span key={flash.id} className={`flash ${flash.ok ? 'ok' : 'bad'}`} aria-hidden="true" />}
              {pstate === 'solved' && (
                <div className="solved-badge" data-testid="solved-badge">
                  <span>{T.puzzleSolved}</span>
                </div>
              )}
            </Board>
          </div>
        </div>
        <div className="panel">
          {lesson && (
            <div className="puzzle-lesson" data-testid="puzzle-lesson">
              <span className="lesson-label">{A.puzzle.solution}</span>
              <MoveList sans={lesson.sans} firstPly={lesson.firstPly} count={lesson.sans.length} label={A.puzzle.solution} />
            </div>
          )}
          {finished && puzzle && (
            <div className="row-gap result-row">
              <button className="btn" onClick={() => next()} data-testid="puzzle-next">{T.puzzleNext}</button>
              <button className="btn ghost" onClick={() => onAnalyze(puzzle.fen, puzzle.moves)} data-testid="puzzle-analyze">{T.analyze}</button>
            </div>
          )}
          <div className="puzzle-opts">
            <div className="seg" role="group" aria-label={T.puzzleLevel}>
              {PUZZLE_LEVELS.map((l) => (
                <button key={l} className={level === l ? 'on' : ''} onClick={() => setLevel(l)} data-testid={`plevel-${l}`}>
                  {T.puzzleLevels[l]}
                </button>
              ))}
            </div>
            <button className={`btn ghost theme-btn${themeFilter ? ' on' : ''}`} onClick={() => setThemesOpen(true)} disabled={!data} data-testid="btn-themes">
              {A.puzzle.themes}
            </button>
          </div>
          <p className="muted small puzzle-stats">
            {progress.solved.length > 0 && <>{T.solvedCount(progress.solved.length)} · {T.bestStreak(progress.bestStreak)}</>}
            {kind === 'practice' && daily && !dailyDone && (
              <>
                {progress.solved.length > 0 && ' · '}
                <button className="link-btn" onClick={() => setLevel(level)} data-testid="back-daily">{T.puzzleDaily}</button>
              </>
            )}
          </p>
          <nav className="controls" aria-label={T.modes.puzzle}>
            <button className="ctl" onClick={() => open(puzzle)} disabled={!puzzle} aria-label={T.puzzleRetry} data-testid="btn-retry">
              <IconReset />
              <span>{T.puzzleRetry}</span>
            </button>
            <button className="ctl" onClick={() => setFlipped((f) => !f)} aria-label={ui.flip} data-testid="btn-flip">
              <IconFlip />
              <span>{ui.flip}</span>
            </button>
            <button className="ctl primary" onClick={hint} disabled={!canMove || hintStep >= 2} aria-label={T.hint} data-testid="btn-hint">
              <IconBulb />
              <span>{hintStep === 1 ? T.hintMore : T.hint}</span>
            </button>
            <button className="ctl" onClick={showSolution} disabled={!puzzle || finished} aria-label={T.puzzleShow} data-testid="btn-solution">
              <IconEye />
              <span>{T.puzzleShow}</span>
            </button>
            <button className="ctl" onClick={() => next()} disabled={!data} aria-label={T.puzzleNext} data-testid="btn-next">
              <IconNext />
              <span>{T.puzzleNext}</span>
            </button>
          </nav>
        </div>
      </main>
      <Sheet title={A.puzzle.pickTheme} open={themesOpen} onClose={() => setThemesOpen(false)}>
        <div className="theme-grid" data-testid="theme-grid">
          <button className={`theme-card cat-phase${themeFilter === null && kind === 'practice' ? ' on' : ''}`} onClick={() => pickTheme(null)} data-testid="theme-mixed">
            <span className="theme-card-name">{A.puzzle.mixed}</span>
            <span className="theme-card-count">{data ? A.puzzle.count(data.byLevel[level].length) : ''}</span>
          </button>
          {PICKABLE.filter((k) => (themeCounts.get(k) ?? 0) >= 5).map((k) => {
            const v = themeView(k);
            return (
              <button key={k} className={`theme-card cat-${v.cat}${themeFilter === k ? ' on' : ''}`} onClick={() => pickTheme(k)} data-testid={`theme-${k}`}>
                <ThemeTag theme={v} label={T.themes[k]} />
                <span className="theme-card-count">{A.puzzle.count(themeCounts.get(k) ?? 0)}</span>
              </button>
            );
          })}
        </div>
      </Sheet>
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} engine={engine.status} engineError={engine.error} fen={fen} />
    </div>
  );
}
