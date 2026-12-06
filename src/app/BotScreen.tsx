// Bota karşı oyun: renk, seviye ve süre seçimi; saat; süreye duyarlı bot; aşamalı ipucu (koç açıklamalı).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { BISHOP, BLACK, KING, KNIGHT, WHITE, type Color, type GameStatus } from '../chess/types.ts';
import { getBook } from '../book/book.ts';
import { coachService } from '../coach/coachService.ts';
import { pvSan, type CoachExplanation } from '../coach/ruleCoach.ts';
import { sfx } from '../audio/sfx.ts';
import { haptics } from '../audio/haptics.ts';
import { BOT_LEVELS, chooseMove, humanDelayMs, searchLimits, type BotLevel } from '../play/botLevel.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import { ChessClock, formatClock, isTimed, moveBudgetMs, TIME_CONTROLS, timeControlById } from '../play/timeControl.ts';
import { moveFeedback, useBoardInput } from '../play/useBoardInput.tsx';
import { Game, type MoveResult } from '../state/game.ts';
import { useSettings } from '../state/settings.ts';
import { useEngine } from '../state/useAnalysis.ts';
import { Board, type ArrowSpec } from '../ui/Board.tsx';
import { IconBulb, IconFlag, IconFlip, IconPlus, IconUndo } from '../ui/icons.tsx';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';
import { TopBar } from '../ui/TopBar.tsx';

type ColorChoice = 'w' | 'b' | 'r';
interface BotConfig {
  color: ColorChoice;
  level: BotLevel;
  tc: string;
}
const CFG_KEY = 'vezir/bot/v1';
const DEFAULT_CFG: BotConfig = { color: 'w', level: 'orta', tc: '3+2' };

function loadCfg(): BotConfig {
  try {
    const r = JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null') as Partial<BotConfig> | null;
    if (!r || typeof r !== 'object') return DEFAULT_CFG;
    return {
      color: r.color === 'w' || r.color === 'b' || r.color === 'r' ? r.color : DEFAULT_CFG.color,
      level: BOT_LEVELS.includes(r.level as BotLevel) ? (r.level as BotLevel) : DEFAULT_CFG.level,
      tc: TIME_CONTROLS.some((t) => t.id === r.tc) ? (r.tc as string) : DEFAULT_CFG.tc,
    };
  } catch {
    return DEFAULT_CFG;
  }
}

type Outcome = { kind: 'win' | 'loss' | 'draw'; reason: 'checkmate' | 'timeout' | 'timeoutDraw' | 'resign' | 'stalemate' | 'repetition' | 'insufficient' | 'fifty' };

interface Hint {
  fen: string;
  uci: string;
  san: string;
  step: 1 | 2;
  expl: CoachExplanation | null;
}

const uciToIdx = (sq: string) => (sq.charCodeAt(1) - 49) * 8 + (sq.charCodeAt(0) - 97);

/** Bu renk tek başına mat edebilir mi? (yalnız şah ya da şah + tek hafif taş → edemez; süre bitiminde beraberlik) */
function canMate(game: Game, color: Color): boolean {
  const own = game.pieces().filter((p) => p.code >> 3 === color && (p.code & 7) !== KING);
  if (own.length === 0) return false;
  if (own.length === 1 && ((own[0].code & 7) === KNIGHT || (own[0].code & 7) === BISHOP)) return false;
  return true;
}

function outcomeOf(s: GameStatus, human: Color): Outcome | null {
  if (s.kind === 'ongoing') return null;
  if (s.kind === 'checkmate') return { kind: s.winner === human ? 'win' : 'loss', reason: 'checkmate' };
  if (s.kind === 'stalemate') return { kind: 'draw', reason: 'stalemate' };
  return { kind: 'draw', reason: s.reason };
}

type SettingsState = ReturnType<typeof useSettings>;

/**
 * `active` yanlışken (başka mod açıkken) ekran bağlı kalır: oyun korunur, saat durur, bot düşünmez.
 */
export function BotScreen({ modeBar, onAnalyze, active, settingsState }: { modeBar: ReactNode; onAnalyze: (startFen: string, moves: string[]) => void; active: boolean; settingsState: SettingsState }) {
  const engine = useEngine();
  const manager = engine.manager;
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const T = messages(lang).play;
  const ui = messages(lang).ui;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cfg, setCfg] = useState<BotConfig>(loadCfg);

  const [game, setGame] = useState(() => new Game());
  const [phase, setPhase] = useState<'setup' | 'play'>('setup');
  const [human, setHuman] = useState<Color>(WHITE);
  const [level, setLevel] = useState<BotLevel>(cfg.level);
  const clockRef = useRef(new ChessClock(timeControlById(cfg.tc)));
  const [seed, setSeed] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [now, setNow] = useState(() => performance.now());
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [botThinking, setBotThinking] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [confirmResign, setConfirmResign] = useState(false);

  useEffect(() => {
    sfx.setEnabled(settings.sound);
    haptics.setEnabled(settings.haptics);
  }, [settings.sound, settings.haptics]);

  useEffect(() => {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    } catch {
      /* yok say */
    }
  }, [cfg]);

  const fen = game.fen;
  const bot = (human ^ 1) as Color;
  const clock = clockRef.current;
  const timed = isTimed(clock.tc);
  const status = game.status();
  const live = phase === 'play' && !outcome;
  const humanTurn = active && live && game.pos.turn === human;

  // Başka moda geçince saat durur, dönünce kaldığı yerden devam eder.
  const pausedSide = useRef<Color | null>(null);
  useEffect(() => {
    const c = clockRef.current;
    const n = performance.now();
    if (!active) {
      pausedSide.current = c.active;
      if (c.active !== null) c.stop(n);
    } else if (pausedSide.current !== null) {
      if (phase === 'play' && !outcome) c.start(pausedSide.current, n);
      pausedSide.current = null;
      setNow(n);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const finish = useCallback(
    (o: Outcome) => {
      clock.stop(performance.now());
      manager?.stop();
      setOutcome(o);
      setBotThinking(false);
      setHint(null);
      sfx.end();
      haptics.end();
    },
    [clock, manager],
  );

  const applyMove = useCallback(
    (m: number, mover: Color): MoveResult => {
      const r = game.play(m);
      clock.press(mover, performance.now());
      moveFeedback(r);
      setHint(null);
      setConfirmResign(false);
      bump();
      const o = outcomeOf(r.status, human);
      if (o) finish(o);
      return r;
    },
    [game, clock, bump, human, finish],
  );

  // --- Saat: görüntü yenileme ve süre bitimi ---
  useEffect(() => {
    if (!live || !timed || !active) return;
    const t = window.setInterval(() => {
      const n = performance.now();
      setNow(n);
      const f = clock.flagged(n);
      if (f !== null) {
        const other = (f ^ 1) as Color;
        if (!canMate(game, other)) finish({ kind: 'draw', reason: 'timeoutDraw' });
        else finish({ kind: f === human ? 'loss' : 'win', reason: 'timeout' });
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [live, timed, active, clock, game, human, finish]);

  // --- Bot hamlesi ---
  const ctxKey = fen + '|' + game.moveCount;
  useEffect(() => {
    if (!manager || !live || !active || game.pos.turn !== bot) return;
    let alive = true;
    const fenNow = game.fen;
    const ply = game.moveCount;
    const ctx = { fen: fenNow, ...game.context };
    let pending = true;
    setBotThinking(true);
    (async () => {
      const t0 = performance.now();
      const budget = timed ? moveBudgetMs(clock.timeLeft(bot, t0), clock.tc.incMs, ply) : null;
      let uci: string | null = null;
      if (settings.book && ply < 24) uci = getBook().pick(game.pos, seed)?.uci ?? null;
      if (!uci) {
        // Arama başka bir istekle iptal edilirse (ör. ayar değişti) birkaç kez yeniden dene
        let lines = null;
        for (let i = 0; i < 3 && !lines; i++) {
          lines = await manager.searchLines(ctx, searchLimits(level, budget));
          if (!alive) return; // ekran değişti: yeniden etkinleşince arama baştan başlar
        }
        pending = false;
        uci = lines ? chooseMove(lines, level) : null;
      }
      const wait = humanDelayMs(level, budget) - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
      if (!alive || game.fen !== fenNow) return;
      let m = uci ? parseUciMove(game.pos, uci) : null;
      if (m === null) m = game.legalMoves()[0] ?? null; // motor cevap veremediyse (çok nadir) yasal ilk hamle
      setBotThinking(false);
      if (m !== null) applyMove(m, bot);
    })();
    return () => {
      alive = false;
      if (pending) manager.stop(); // başka moda geçildi ya da oyun değişti: yarım aramayı bırak
      setBotThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager, live, active, ctxKey, bot, level, seed]);

  // --- Oyuncu hamlesi ---
  const onHumanMove = useCallback(
    (m: number) => {
      if (!humanTurn) return;
      applyMove(m, human);
    },
    [humanTurn, applyMove, human],
  );
  const input = useBoardInput(game, fen, humanTurn, onHumanMove);

  // --- Yeni oyun ---
  const start = useCallback(() => {
    sfx.unlock();
    manager?.stop();
    const color: Color = cfg.color === 'w' ? WHITE : cfg.color === 'b' ? BLACK : Math.random() < 0.5 ? WHITE : BLACK;
    clockRef.current = new ChessClock(timeControlById(cfg.tc));
    setGame(new Game());
    setHuman(color);
    setFlipped(color === BLACK);
    setLevel(cfg.level);
    setSeed(Math.floor(Math.random() * 2 ** 31));
    setOutcome(null);
    setHint(null);
    setHintsUsed(0);
    setBotThinking(false);
    setConfirmResign(false);
    setPhase('play');
    sfx.castle();
  }, [cfg, manager]);

  const toSetup = useCallback(() => {
    manager?.stop();
    clock.stop(performance.now());
    setBotThinking(false);
    setHint(null);
    setPhase('setup');
  }, [manager, clock]);

  // --- Geri al: yalnız süresiz oyunda; bot hamlesiyle birlikte geri alınır ---
  const canTakeback = live && !timed && game.moveCount > 0 && (game.pos.turn === human ? game.moveCount >= 2 : true);
  const takeback = useCallback(() => {
    if (!canTakeback) return;
    manager?.stop();
    setBotThinking(false);
    if (game.pos.turn === human) game.undo();
    game.undo();
    setHint(null);
    sfx.move();
    bump();
  }, [canTakeback, manager, game, human, bump]);

  const resign = useCallback(() => {
    if (!live) return;
    if (!confirmResign) {
      setConfirmResign(true);
      window.setTimeout(() => setConfirmResign(false), 3000);
      return;
    }
    finish({ kind: 'loss', reason: 'resign' });
  }, [live, confirmResign, finish]);

  // --- İpucu: 1. basış hangi taş, 2. basış hamle + koç açıklaması ---
  const askHint = useCallback(() => {
    if (!humanTurn || !manager) return;
    sfx.unlock();
    if (hint && hint.fen === fen) {
      if (hint.step === 1) setHint({ ...hint, step: 2 });
      return;
    }
    setHintLoading(true);
    const fenNow = fen;
    const ctx = { fen: fenNow, ...game.context };
    void manager.analyze(ctx, 'fast').then((res) => {
      setHintLoading(false);
      if (res.cancelled || !res.main || !res.main.pv[0] || game.fen !== fenNow) return;
      const uci = res.main.pv[0];
      const expl = coachService.quick({ fen: fenNow, bestUci: uci, pv: res.main.pv, score: res.main.score, prev: null, book: null, openingName: null, lang });
      setHint({ fen: fenNow, uci, san: pvSan(fenNow, [uci])[0] ?? uci, step: 1, expl });
      setHintsUsed((n) => n + 1);
    });
  }, [humanTurn, manager, hint, fen, game, lang]);

  // İpucu açıklaması o anki dilde yeniden üretilir (dil değişirse)
  const hintView = hint && hint.fen === fen && humanTurn ? hint : null;
  useEffect(() => {
    if (hintView?.step === 1) input.setSelected(uciToIdx(hintView.uci.slice(0, 2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintView?.step, hintView?.uci]);
  const arrows = useMemo<ArrowSpec[]>(
    () => (hintView?.step === 2 ? [{ from: uciToIdx(hintView.uci.slice(0, 2)), to: uciToIdx(hintView.uci.slice(2, 4)), kind: 'best' }] : []),
    [hintView?.step, hintView?.uci],
  );

  // --- Görünüm ---
  const levelLabel = T.levels[level];
  const clockText = (c: Color) => (timed ? formatClock(clock.timeLeft(c, live ? now : performance.now())) : '');
  const low = (c: Color) => timed && clock.timeLeft(c, now) < 10_000;
  const strip = (c: Color, who: string) => (
    <div className={`player-strip${live && game.pos.turn === c ? ' active' : ''}`} data-testid={c === human ? 'strip-you' : 'strip-bot'}>
      <span className={`pdot ${c === WHITE ? 'w' : 'b'}`} />
      <span className="pname">{who}</span>
      {c === bot && botThinking && <span className="think on" aria-label={T.botThinking}><i /><i /><i /></span>}
      {timed && (
        <span className={`clock${low(c) ? ' low' : ''}`} data-testid={c === human ? 'clock-you' : 'clock-bot'}>
          {clockText(c)}
        </span>
      )}
    </div>
  );
  const topColor = flipped ? WHITE : BLACK;
  const subtitle = phase === 'setup' ? T.setupTitle : `${T.modes.bot} · ${levelLabel}${timed ? ' · ' + clock.tc.id : ''}`;

  const setupCard = (
    <section className="card setup" data-testid="bot-setup">
      <div className="card-head">
        <span className="eyebrow">{T.setupTitle}</span>
      </div>
      <h3 className="set-label">{T.color}</h3>
      <div className="seg" role="group" aria-label={T.color}>
        {(['w', 'b', 'r'] as ColorChoice[]).map((c) => (
          <button key={c} className={cfg.color === c ? 'on' : ''} onClick={() => setCfg({ ...cfg, color: c })} data-testid={`color-${c}`}>
            {T.colors[c]}
          </button>
        ))}
      </div>
      <h3 className="set-label">{T.level}</h3>
      <div className="seg" role="group" aria-label={T.level}>
        {BOT_LEVELS.map((l) => (
          <button key={l} className={cfg.level === l ? 'on' : ''} onClick={() => setCfg({ ...cfg, level: l })} data-testid={`level-${l}`}>
            {T.levels[l]}
          </button>
        ))}
      </div>
      <p className="muted small">{T.levelNote[cfg.level]}</p>
      <h3 className="set-label">{T.time}</h3>
      <div className="seg" role="group" aria-label={T.time}>
        {TIME_CONTROLS.map((t) => (
          <button key={t.id} className={cfg.tc === t.id ? 'on' : ''} onClick={() => setCfg({ ...cfg, tc: t.id })} data-testid={`tc-${t.id}`}>
            {t.id === 'none' ? T.untimed : t.id}
          </button>
        ))}
      </div>
      <p className="muted small">{T.timeNote}</p>
      <button className="cta" onClick={start} disabled={!manager} data-testid="bot-start">
        {T.start}
      </button>
    </section>
  );

  const statusCard = outcome ? (
    <section className={`card result ${outcome.kind}`} data-testid="bot-result" aria-live="polite">
      <div className="card-head">
        <span className="eyebrow">{T.botName(levelLabel)}</span>
      </div>
      <h2 className="end-title">{T.result[outcome.kind]}</h2>
      <p className="coach-text">
        {T.reason[outcome.reason]} {T.hintsUsed(hintsUsed)}.
      </p>
      <div className="row-gap">
        <button className="btn" onClick={start} data-testid="bot-rematch">{T.newGame}</button>
        <button className="btn ghost" onClick={() => onAnalyze(game.context.startFen, game.context.moves)} data-testid="bot-analyze">
          {T.analyze}
        </button>
      </div>
    </section>
  ) : (
    <section className="card coach compact" data-testid="bot-status" aria-live="polite">
      <div className="card-head">
        <span className="eyebrow">{live && game.pos.turn === human ? T.yourTurn : T.botThinking}</span>
        <span className="meta">{T.hintsUsed(hintsUsed)}</span>
      </div>
      {hintLoading && <p className="coach-text muted">{T.hintLoading}</p>}
      {hintView?.step === 1 && <p className="coach-text" data-testid="hint-text">{T.hintPiece}</p>}
      {hintView?.step === 2 && (
        <>
          <div className="best-row">
            <span className="san-chip" data-testid="hint-san">{hintView.san}</span>
          </div>
          <p className="coach-text" data-testid="hint-text">{hintView.expl?.text ?? ''}</p>
        </>
      )}
      {!hintLoading && !hintView && timed && game.moveCount === 0 && <p className="coach-text muted">{T.waitingFirst}</p>}
    </section>
  );

  return (
    <div className="app play" onPointerDown={() => sfx.unlock()}>
      <TopBar subtitle={subtitle} engine={engine} onSettings={() => setSettingsOpen(true)} />
      {modeBar}
      <main className="stage">
        <div className="board-box">
          {phase === 'play' && strip(topColor, topColor === human ? T.you : T.botName(levelLabel))}
          <Board
            pieces={input.pieces}
            flipped={flipped}
            theme={settings.boardTheme}
            coords={settings.coords}
            lastMove={game.lastMove}
            checkSq={game.checkSquare()}
            selected={input.selected}
            targets={input.targets}
            arrows={arrows}
            canDrag={input.canDrag}
            onTap={input.onTap}
            onDragStart={input.onDragStart}
            onDrop={input.onDrop}
          >
            {input.promoNode}
          </Board>
          {phase === 'play' && strip((topColor ^ 1) as Color, topColor === human ? T.botName(levelLabel) : T.you)}
        </div>
        <div className="panel">
          {phase === 'setup' ? setupCard : statusCard}
          {phase === 'play' && (
            <nav className="controls" aria-label={T.modes.bot}>
              <button className="ctl" onClick={takeback} disabled={!canTakeback} aria-label={T.takeback} data-testid="btn-takeback">
                <IconUndo />
                <span>{T.takeback}</span>
              </button>
              <button className="ctl" onClick={() => setFlipped((f) => !f)} aria-label={ui.flip} data-testid="btn-flip">
                <IconFlip />
                <span>{ui.flip}</span>
              </button>
              <button className="ctl primary" onClick={askHint} disabled={!humanTurn || hintLoading || hintView?.step === 2 || status.kind !== 'ongoing'} aria-label={T.hint} data-testid="btn-hint">
                <IconBulb />
                <span>{hintView?.step === 1 ? T.hintMore : T.hint}</span>
              </button>
              <button className={`ctl${confirmResign ? ' danger' : ''}`} onClick={resign} disabled={!live} aria-label={T.resign} data-testid="btn-resign">
                <IconFlag />
                <span>{confirmResign ? T.resignConfirm : T.resign}</span>
              </button>
              <button className="ctl" onClick={toSetup} aria-label={T.newGame} data-testid="btn-new">
                <IconPlus />
                <span>{T.newGame}</span>
              </button>
            </nav>
          )}
        </div>
      </main>
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        update={update}
        engine={engine.status}
        engineError={engine.error}
        fen={fen}
      />
    </div>
  );
}
