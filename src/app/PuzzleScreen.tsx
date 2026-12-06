// Günlük bulmaca ve alıştırma: Kolay / Orta / Zor; seri sayacı, yanlışta tekrar dene, aşamalı ipucu, çözümü göster.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { BLACK, WHITE } from '../chess/types.ts';
import { sfx } from '../audio/sfx.ts';
import { haptics } from '../audio/haptics.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import type { ThemeKey } from '../i18n/play/types.ts';
import { moveFeedback, useBoardInput } from '../play/useBoardInput.tsx';
import {
  checkMove, dailyIndex, dayNumber, groupByLevel, loadProgress, nextPractice, parsePuzzles, PUZZLE_LEVELS, recordDaily,
  recordSolved, saveProgress, streakOf, type Puzzle, type PuzzleLevel, type PuzzleProgress,
} from '../puzzle/puzzles.ts';
import { Game } from '../state/game.ts';
import { useSettings } from '../state/settings.ts';
import { useEngine } from '../state/useAnalysis.ts';
import { Board, type ArrowSpec } from '../ui/Board.tsx';
import { IconBulb, IconEye, IconFlip, IconNext, IconReset } from '../ui/icons.tsx';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';
import { TopBar } from '../ui/TopBar.tsx';

let dataPromise: Promise<Record<PuzzleLevel, Puzzle[]>> | null = null;
function loadPuzzles(): Promise<Record<PuzzleLevel, Puzzle[]>> {
  dataPromise ??= fetch('bulmaca/bulmacalar.txt')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    })
    .then((t) => groupByLevel(parsePuzzles(t)))
    .catch((e: unknown) => {
      dataPromise = null;
      throw e;
    });
  return dataPromise;
}

type PState = 'play' | 'wrong' | 'solved' | 'shown';
const uciToIdx = (sq: string) => (sq.charCodeAt(1) - 49) * 8 + (sq.charCodeAt(0) - 97);
const SKIP_THEMES = new Set(['short', 'long', 'veryLong', 'oneMove', 'crushing', 'advantage', 'equality', 'master', 'masterVsMaster', 'superGM', 'mate']);

type SettingsState = ReturnType<typeof useSettings>;

export function PuzzleScreen({ modeBar, onAnalyze, settingsState }: { modeBar: ReactNode; onAnalyze: (startFen: string, moves: string[]) => void; settingsState: SettingsState }) {
  const engine = useEngine();
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const T = messages(lang).play;
  const ui = messages(lang).ui;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [data, setData] = useState<Record<PuzzleLevel, Puzzle[]> | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState<PuzzleProgress>(loadProgress);
  const [today] = useState(() => dayNumber(new Date()));
  const [kind, setKind] = useState<'daily' | 'practice'>('daily');
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [game, setGame] = useState(() => new Game());
  const [step, setStep] = useState(0);
  const [pstate, setPstate] = useState<PState>('play');
  const [hintStep, setHintStep] = useState(0);
  const [flipped, setFlipped] = useState(false);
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

  useEffect(() => saveProgress(progress), [progress]);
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
    const list = data?.[level];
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
    setFlipped(g.pos.turn === BLACK);
    if (p) recent.current = [...recent.current.slice(-20), p.id];
  }, []);

  // Seviye ya da veri değişince günün bulmacası açılır
  useEffect(() => {
    if (kind === 'daily') open(daily);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily]);

  const setLevel = (l: PuzzleLevel) => {
    setKind('daily');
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
    [kind, today],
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
        bump();
        later(() => {
          game.undo();
          bump();
        }, 650);
        return;
      }
      moveFeedback(r);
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

  const next = () => {
    if (!data) return;
    setKind('practice');
    open(nextPractice(data[level], progress.solved, recent.current));
  };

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
  const dailyDone = !!daily && progress.solved.includes(daily.id);
  const themeNames = T.themes as Record<string, string>;
  const themes = (puzzle?.themes ?? []).filter((t): t is ThemeKey => !SKIP_THEMES.has(t) && !!themeNames[t]).slice(0, 3);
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
              : T.puzzleFind(solverWhite);

  const finished = pstate === 'solved' || pstate === 'shown';
  return (
    <div className="app play" onPointerDown={() => sfx.unlock()}>
      <TopBar subtitle={kind === 'daily' ? T.puzzleDaily : T.puzzleMore} engine={engine} onSettings={() => setSettingsOpen(true)} />
      {modeBar}
      <main className="stage">
        <div className="board-box">
          <Board
            pieces={input.pieces}
            flipped={flipped}
            theme={settings.boardTheme}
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
          </Board>
        </div>
        <div className="panel">
          <div className="seg" role="group" aria-label={T.puzzleLevel}>
            {PUZZLE_LEVELS.map((l) => (
              <button key={l} className={level === l ? 'on' : ''} onClick={() => setLevel(l)} data-testid={`plevel-${l}`}>
                {T.puzzleLevels[l]}
              </button>
            ))}
          </div>
          <section className={`card coach compact puzzle ${pstate}`} data-testid="puzzle-card" aria-live="polite">
            <div className="card-head">
              <span className="eyebrow">
                {kind === 'daily' ? T.puzzleDaily : T.puzzleMore} · {T.puzzleLevels[level]}
              </span>
              <span className="meta" data-testid="streak">
                🔥 {T.streak(streak)}
              </span>
            </div>
            <p className="coach-text" data-testid="puzzle-msg">{message}</p>
            {puzzle && (
              <div className="tags">
                <span className="tag">{T.puzzleRating(puzzle.rating)}</span>
                {themes.map((t) => (
                  <span key={t} className="tag">{T.themes[t]}</span>
                ))}
              </div>
            )}
            <div className="card-foot">
              <span className="alt muted">
                {T.solvedCount(progress.solved.length)} · {T.bestStreak(progress.bestStreak)}
                {kind === 'practice' && daily && !dailyDone && (
                  <>
                    {' · '}
                    <button className="link-btn" onClick={() => setLevel(level)} data-testid="back-daily">{T.puzzleDaily}</button>
                  </>
                )}
              </span>
            </div>
            {finished && puzzle && (
              <div className="row-gap">
                <button className="btn" onClick={next} data-testid="puzzle-next">{T.puzzleNext}</button>
                <button className="btn ghost" onClick={() => onAnalyze(puzzle.fen, puzzle.moves)} data-testid="puzzle-analyze">{T.analyze}</button>
              </div>
            )}
          </section>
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
            <button className="ctl" onClick={next} disabled={!data} aria-label={T.puzzleNext} data-testid="btn-next">
              <IconNext />
              <span>{T.puzzleNext}</span>
            </button>
          </nav>
        </div>
      </main>
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} engine={engine.status} engineError={engine.error} fen={fen} />
    </div>
  );
}
