// Bota karşı oyun: Osmanlı sarayından 15 rakip (portre, kısa tanıtım, konuşma), renk ve süre seçimi; saat;
// süreye duyarlı bot; aşamalı ipucu (koç açıklamalı); yenilen botlar işaretlenir, ödüller hazineye eklenir.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { BISHOP, BLACK, KING, KNIGHT, moveFlags, moveTo, WHITE, type Color, type GameStatus } from '../chess/types.ts';
import { getBook } from '../book/book.ts';
import { coachService } from '../coach/coachService.ts';
import { pvSan, type CoachExplanation } from '../coach/ruleCoach.ts';
import { sfx } from '../audio/sfx.ts';
import { haptics } from '../audio/haptics.ts';
import { BOTS, botById, type BotDef } from '../bots/roster.ts';
import { newChatMemory, nextLine, pickEvent, type ChatMemory } from '../bots/chat.ts';
import { chooseMove, humanDelayMs, lineValue, searchLimits } from '../play/botLevel.ts';
import { messages, resolveLang } from '../i18n/index.ts';
import type { BotKey, LineEvent } from '../i18n/arena/types.ts';
import { clearSavedGame, loadSavedGame, saveGame } from '../play/savedGame.ts';
import { ChessClock, formatClock, isTimed, moveBudgetMs, TC_GROUPS, TIME_CONTROLS, timeControlById } from '../play/timeControl.ts';
import { moveFeedback, useBoardInput } from '../play/useBoardInput.tsx';
import { Game, type MoveResult } from '../state/game.ts';
import { beatenCount, botStore, isBeaten, nextChallenger, recordGame } from '../state/progress.ts';
import { useSettings } from '../state/settings.ts';
import { useEngine } from '../state/useAnalysis.ts';
import { useBotProgress } from '../state/useProgress.ts';
import { dayNumber } from '../puzzle/puzzles.ts';
import { AppBar } from '../ui/AppBar.tsx';
import { Board, type ArrowSpec } from '../ui/Board.tsx';
import { rewardsOfBot } from '../ui/cosmetics.ts';
import { IconBulb, IconCheck, IconFlag, IconFlip, IconHalf, IconPlus, IconUndo } from '../ui/icons.tsx';
import { DRAW_COOLDOWN, botAcceptsDraw } from '../bots/draw.ts';
import { PieceSvg } from '../ui/pieces.tsx';
import { captured, PlayerStrip } from '../ui/PlayerStrip.tsx';
import { MoveList } from '../ui/MoveList.tsx';
import { Portrait } from '../ui/Portrait.tsx';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';

type ColorChoice = 'w' | 'b' | 'r';
interface BotConfig {
  color: ColorChoice;
  tc: string;
}
const CFG_KEY = 'vezir/bot/v2';
const DEFAULT_CFG: BotConfig = { color: 'w', tc: 'none' };

function loadCfg(): BotConfig {
  try {
    const r = JSON.parse(localStorage.getItem(CFG_KEY) ?? 'null') as Partial<BotConfig> | null;
    if (!r || typeof r !== 'object') return DEFAULT_CFG;
    return {
      color: r.color === 'w' || r.color === 'b' || r.color === 'r' ? r.color : DEFAULT_CFG.color,
      tc: TIME_CONTROLS.some((t) => t.id === r.tc) ? (r.tc as string) : DEFAULT_CFG.tc,
    };
  } catch {
    return DEFAULT_CFG;
  }
}

type Outcome = { kind: 'win' | 'loss' | 'draw'; reason: 'checkmate' | 'timeout' | 'timeoutDraw' | 'resign' | 'agreement' | 'stalemate' | 'repetition' | 'insufficient' | 'fifty' };

interface Hint {
  fen: string;
  uci: string;
  san: string;
  step: 1 | 2;
  expl: CoachExplanation | null;
}

interface Speech {
  text: string;
  id: number;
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

interface Props {
  onBack: () => void;
  onAnalyze: (startFen: string, moves: string[]) => void;
  onTreasury: () => void;
  onLiveChange: (live: boolean) => void;
  active: boolean;
  settingsState: SettingsState;
}

/**
 * `active` yanlışken (ana sayfaya ya da başka ekrana geçilince) ekran bağlı kalır: oyun korunur, saat durur, bot düşünmez.
 */
export function BotScreen({ onBack, onAnalyze, onTreasury, onLiveChange, active, settingsState }: Props) {
  const engine = useEngine();
  const manager = engine.manager;
  const [settings, update] = settingsState;
  const lang = resolveLang(settings.lang);
  const T = messages(lang).play;
  const A = messages(lang).arena;
  const ui = messages(lang).ui;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cfg, setCfg] = useState<BotConfig>(loadCfg);
  const progress = useBotProgress();
  const pickId = progress.last;
  const picked = botById(pickId);

  // Yarım kalmış oyun (sayfa yenilendi / uygulama kapandı) varsa kaldığı yerden sürer
  const [restored] = useState(loadSavedGame);
  const [game, setGame] = useState(() => restored?.game ?? new Game());
  const [phase, setPhase] = useState<'pick' | 'play'>(restored ? 'play' : 'pick');
  const [human, setHuman] = useState<Color>(restored ? (restored.saved.human as Color) : WHITE);
  const [opp, setOpp] = useState<BotDef>(() => (restored ? botById(restored.saved.bot) : picked));
  const clockRef = useRef<ChessClock>(null as unknown as ChessClock);
  if (!clockRef.current) {
    const c = new ChessClock(timeControlById(restored?.saved.tc ?? cfg.tc));
    if (restored) c.restore(restored.saved.left, null, 0);
    clockRef.current = c;
  }
  const [seed, setSeed] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [firstWin, setFirstWin] = useState(false);
  const [flipped, setFlipped] = useState(() => restored?.saved.human === BLACK);
  const [now, setNow] = useState(() => performance.now());
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [botThinking, setBotThinking] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(restored?.saved.hintsUsed ?? 0);
  const [confirmResign, setConfirmResign] = useState(false);
  const [speech, setSpeech] = useState<Speech | null>(null);
  const chat = useRef<ChatMemory>(newChatMemory());
  const lastBotEval = useRef<number | null>(null);
  const drawAskedAt = useRef(-DRAW_COOLDOWN);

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
  const oppKey = opp.id as BotKey;
  const oppName = A.bots.names[oppKey];

  useEffect(() => onLiveChange(live), [live, onLiveChange]);

  // Süren oyunu her hamlede ve sayfa kapanırken kaydet; bitince/bırakınca sil
  const persist = useCallback(() => {
    const c = clockRef.current;
    const n = performance.now();
    const ctx = game.context;
    saveGame({
      bot: opp.id,
      human: human as 0 | 1,
      tc: c.tc.id,
      startFen: ctx.startFen,
      moves: ctx.moves,
      left: isTimed(c.tc) ? [c.timeLeft(WHITE, n), c.timeLeft(BLACK, n)] : [0, 0],
      hintsUsed,
    });
  }, [game, opp.id, human, hintsUsed]);
  useEffect(() => {
    if (live) persist();
  }, [live, persist, game.moveCount]);
  useEffect(() => {
    if (!live) return undefined;
    const onHide = () => persist();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [live, persist]);

  // --- Konuşma balonu ---
  const say = useCallback(
    (ev: LineEvent | 'greet', ply: number) => {
      const text = ev === 'greet' ? A.bots.greet[oppKey] : nextLine(A.bots.lines[opp.archetype][ev], ev, chat.current, ply);
      if (ev === 'greet') chat.current.lastPly = ply;
      setSpeech({ text, id: Date.now() });
    },
    [A, oppKey, opp.archetype],
  );
  useEffect(() => {
    if (!speech) return undefined;
    const t = window.setTimeout(() => setSpeech((s) => (s?.id === speech.id ? null : s)), 4200);
    return () => window.clearTimeout(t);
  }, [speech]);

  // Başka ekrana geçince saat durur, dönünce kaldığı yerden devam eder.
  const pausedSide = useRef<Color | null>(restored && isTimed(clockRef.current.tc) && restored.saved.moves.length > 0 ? restored.game.pos.turn : null);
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
      clearSavedGame();
      setOutcome(o);
      setBotThinking(false);
      setHint(null);
      setConfirmResign(false);
      sfx.end();
      haptics.end();
      const before = botStore.get();
      const wasBeaten = isBeaten(before, opp.id);
      botStore.set((p) => recordGame(p, opp.id, o.kind, dayNumber(new Date())));
      setFirstWin(o.kind === 'win' && !wasBeaten);
      const ev: LineEvent = o.kind === 'win' ? 'defeated' : o.kind === 'loss' ? 'won' : 'draw';
      setSpeech({ text: nextLine(A.bots.lines[opp.archetype][ev], ev, chat.current, 999), id: Date.now() });
    },
    [clock, manager, opp, A],
  );

  const applyMove = useCallback(
    (m: number, mover: Color): MoveResult => {
      const cap = moveFlags(m) & 3 ? (game.pos.board[moveTo(m)] & 7) || 1 : 0;
      const r = game.play(m);
      clock.press(mover, performance.now());
      moveFeedback(r);
      setHint(null);
      setConfirmResign(false);
      bump();
      const o = outcomeOf(r.status, human);
      if (o) {
        finish(o);
        return r;
      }
      const byBot = mover !== human;
      const ev = pickEvent({ ply: game.moveCount, byBot, captured: cap, check: r.check, botEval: byBot ? lastBotEval.current : null }, chat.current);
      if (byBot) chat.current.lastEval = lastBotEval.current;
      if (ev) say(ev, game.moveCount);
      return r;
    },
    [game, clock, bump, human, finish, say],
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
    const spec = opp.spec;
    (async () => {
      const t0 = performance.now();
      const budget = timed ? moveBudgetMs(clock.timeLeft(bot, t0), clock.tc.incMs, ply) : null;
      let uci: string | null = null;
      if (settings.book && ply < 24 && spec.marginCp < 300) uci = getBook().pick(game.pos, seed)?.uci ?? null;
      if (!uci) {
        // Arama başka bir istekle iptal edilirse (ör. ayar değişti) birkaç kez yeniden dene
        let lines = null;
        for (let i = 0; i < 3 && !lines; i++) {
          lines = await manager.searchLines(ctx, searchLimits(spec, budget));
          if (!alive) return; // ekran değişti: yeniden etkinleşince arama baştan başlar
        }
        pending = false;
        uci = lines ? chooseMove(lines, spec) : null;
        const chosen = lines?.find((l) => l.pv[0] === uci) ?? lines?.[0];
        lastBotEval.current = chosen ? Math.max(-5000, Math.min(5000, lineValue(chosen))) : lastBotEval.current;
      }
      const wait = humanDelayMs(spec, budget) - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
      if (!alive || game.fen !== fenNow) return;
      let m = uci ? parseUciMove(game.pos, uci) : null;
      if (m === null) m = game.legalMoves()[0] ?? null; // motor cevap veremediyse (çok nadir) yasal ilk hamle
      setBotThinking(false);
      if (m !== null) applyMove(m, bot);
    })();
    return () => {
      alive = false;
      if (pending) manager.stop(); // başka ekrana geçildi ya da oyun değişti: yarım aramayı bırak
      setBotThinking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager, live, active, ctxKey, bot, opp, seed]);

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
  const start = useCallback(
    (botDef: BotDef = picked) => {
      sfx.unlock();
      manager?.stop();
      const color: Color = cfg.color === 'w' ? WHITE : cfg.color === 'b' ? BLACK : Math.random() < 0.5 ? WHITE : BLACK;
      clockRef.current = new ChessClock(timeControlById(cfg.tc));
      chat.current = newChatMemory();
      lastBotEval.current = null;
      drawAskedAt.current = -DRAW_COOLDOWN;
      setGame(new Game());
      setOpp(botDef);
      setHuman(color);
      setFlipped(color === BLACK);
      setSeed(Math.floor(Math.random() * 2 ** 31));
      setOutcome(null);
      setFirstWin(false);
      setHint(null);
      setHintsUsed(0);
      setBotThinking(false);
      setConfirmResign(false);
      setPhase('play');
      setSpeech({ text: A.bots.greet[botDef.id as BotKey], id: Date.now() });
      sfx.castle();
    },
    [cfg, manager, picked, A],
  );

  const toPick = useCallback(() => {
    manager?.stop();
    clearSavedGame();
    clock.stop(performance.now());
    setBotThinking(false);
    setHint(null);
    setSpeech(null);
    setPhase('pick');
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

  // --- Beraberlik teklifi: bot kendi değerlendirmesine göre kabul eder; reddedince bir süre yeni teklif yok ---
  const canOfferDraw = live && humanTurn && Math.abs(game.moveCount - drawAskedAt.current) >= DRAW_COOLDOWN;
  const offerDraw = useCallback(() => {
    if (!canOfferDraw) return;
    drawAskedAt.current = game.moveCount;
    if (botAcceptsDraw(lastBotEval.current, game.moveCount, opp.rating)) finish({ kind: 'draw', reason: 'agreement' });
    else {
      setSpeech({ text: A.bots.drawDeclined, id: Date.now() });
      bump();
    }
  }, [canOfferDraw, game, opp.rating, finish, A, bump]);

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
  const clockText = (c: Color) => (timed ? formatClock(clock.timeLeft(c, live ? now : performance.now())) : null);
  const low = (c: Color) => timed && clock.timeLeft(c, now) < 10_000;
  const moves = game.moveList;
  // İlk birkaç oyunda yeni başlayanlara taşların nasıl oynandığını hatırlat
  const newbie = Object.values(botStore.get().records).reduce((n, r) => n + r.played, 0) < 3;
  const caps = (c: Color) => captured(input.pieces, c as 0 | 1);
  const topColor = (flipped ? WHITE : BLACK) as Color;
  const botColor = bot;

  const botStrip = (below: boolean) => (
    <div className={`strip-wrap${below ? ' below' : ''}`}>
      <PlayerStrip
        avatar={<Portrait spec={opp.portrait} size={44} />}
        name={<span className="who">{oppName}</span>}
        extra={<span className="rating">{A.bots.rating(opp.rating)}</span>}
        sub={botThinking ? <span className="think on" aria-label={T.botThinking}><i /><i /><i /></span> : null}
        active={live && game.pos.turn === botColor}
        clock={clockText(botColor)}
        low={low(botColor)}
        caps={caps(botColor)}
        capColor={(botColor ^ 1) as 0 | 1}
        testid="strip-bot"
        clockTestid="clock-bot"
      />
      {speech && (
        <div className="speech" key={speech.id} role="status" data-testid="bot-speech">
          {speech.text}
        </div>
      )}
    </div>
  );
  const youStrip = (
    <PlayerStrip
      avatar={
        <span className={`you-avatar ${human === WHITE ? 'w' : 'b'}`}>
          <PieceSvg code={KING | (human === BLACK ? 8 : 0)} />
        </span>
      }
      name={<span className="who">{T.you}</span>}
      sub={live && game.pos.turn === human ? <span className="your-turn">{T.yourTurn}</span> : null}
      active={live && game.pos.turn === human}
      clock={clockText(human)}
      low={low(human)}
      caps={caps(human)}
      capColor={(human ^ 1) as 0 | 1}
      testid="strip-you"
      clockTestid="clock-you"
    />
  );

  // --- Rakip seçimi ---
  if (phase === 'pick') {
    const pk = picked.id as BotKey;
    const rec = progress.records[picked.id];
    const rw = rewardsOfBot(picked.id);
    return (
      <div className="app pick" onPointerDown={() => sfx.unlock()} data-testid="bot-setup">
        <AppBar
          onBack={onBack}
          title={<h1 className="screen-title">{A.bots.pick}</h1>}
          right={<span className="pill gold">{A.home.conquered(beatenCount(progress), BOTS.length)}</span>}
          onSettings={() => setSettingsOpen(true)}
        />
        <div className="roster-grid" role="radiogroup" aria-label={A.bots.pick}>
          {BOTS.map((b) => {
            const won = isBeaten(progress, b.id);
            return (
              <button
                key={b.id}
                role="radio"
                aria-checked={b.id === picked.id}
                className={`roster-card${b.id === picked.id ? ' on' : ''}${won ? ' won' : ''}`}
                onClick={() => botStore.set((p) => ({ ...p, last: b.id }))}
                data-testid={`bot-${b.id}`}
              >
                <Portrait spec={b.portrait} size={60} />
                {won && (
                  <span className="seal" aria-label={A.bots.beaten}>
                    <IconCheck />
                  </span>
                )}
                <span className="roster-rating">{b.rating}</span>
              </button>
            );
          })}
        </div>

        <section className="bot-detail" data-testid="bot-detail">
          <div className="bot-detail-head">
            <Portrait spec={picked.portrait} size={92} beaten={isBeaten(progress, picked.id)} />
            <div>
              <h2 className="bot-name" data-testid="bot-name">{A.bots.names[pk]}</h2>
              <p className="bot-title">
                {A.bots.titles[pk]} <span className="rating">{A.bots.rating(picked.rating)}</span>
                {isBeaten(progress, picked.id) && <span className="beaten-chip"><IconCheck /> {A.bots.beaten}</span>}
              </p>
              <p className="bot-bio">{A.bots.bios[pk]}</p>
            </div>
          </div>
          <p className="bot-quote">“{A.bots.greet[pk]}”</p>
          <div className="bot-foot">
            {rec && rec.played > 0 && <span className="muted small">{A.bots.record(rec.won, rec.drawn, rec.played)}</span>}
            {(rw.boards.length > 0 || rw.pieces.length > 0) && (
              <button className="reward-chip" onClick={onTreasury} data-testid="bot-reward">
                {rw.boards.map((b) => (
                  <span key={b.id} className="vault-swatch board tiny" data-theme={b.id} aria-hidden="true">
                    <i className="sq-l" /><i className="sq-d" /><i className="sq-d" /><i className="sq-l" />
                  </span>
                ))}
                {rw.pieces.map((p) => (
                  <span key={p.id} className="tiny-piece board" data-pieces={p.id} aria-hidden="true">
                    <PieceSvg code={KNIGHT} shape={p.shape} />
                  </span>
                ))}
                <span>
                  {isBeaten(progress, picked.id) ? A.bots.newUnlock : A.bots.rewards}: {[...rw.boards.map((b) => A.treasury.boardNames[b.id]), ...rw.pieces.map((p) => A.treasury.pieceNames[p.id])].join(', ')}
                </span>
              </button>
            )}
          </div>
        </section>

        <section className="options">
          <h3 className="set-label">{A.bots.playAs}</h3>
          <div className="seg color-seg" role="group" aria-label={A.bots.playAs}>
            {(['w', 'b', 'r'] as ColorChoice[]).map((c) => (
              <button key={c} className={cfg.color === c ? 'on' : ''} onClick={() => setCfg({ ...cfg, color: c })} data-testid={`color-${c}`}>
                <span className={`color-dot ${c}`} aria-hidden="true" />
                {T.colors[c]}
              </button>
            ))}
          </div>
          <h3 className="set-label">{A.bots.timeTitle}</h3>
          <div className="tc-groups" role="group" aria-label={A.bots.timeTitle}>
            {TC_GROUPS.map((g) => (
              <div key={g} className="tc-row">
                <span className="tc-group">{A.bots.tcGroups[g]}</span>
                <span className="tc-chips">
                  {TIME_CONTROLS.filter((t) => t.group === g).map((t) => (
                    <button key={t.id} className={`tc-chip${cfg.tc === t.id ? ' on' : ''}`} onClick={() => setCfg({ ...cfg, tc: t.id })} data-testid={`tc-${t.id}`} aria-pressed={cfg.tc === t.id}>
                      {t.id === 'none' ? '∞' : t.id}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>

        <div className="sticky-cta">
          <button className="cta" onClick={() => start(picked)} disabled={!manager} data-testid="bot-start">
            {A.bots.challenge(A.bots.names[pk])}
          </button>
        </div>
        <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} engine={engine.status} engineError={engine.error} fen={fen} />
      </div>
    );
  }

  // --- Oyun ---
  const rw = rewardsOfBot(opp.id);
  // Kazanınca bir sonraki yenilmemiş rakibe tek dokunuşla geç
  const nextId = outcome?.kind === 'win' ? nextChallenger(progress) : null;
  const nextUp = nextId && nextId !== opp.id && !isBeaten(progress, nextId) ? botById(nextId) : null;
  const resultCard = outcome && (
    <div className={`result-veil ${outcome.kind}`} data-testid="bot-result" aria-live="polite">
      {outcome.kind === 'win' && <Burst big={firstWin} />}
      <div className="result-card">
        <div className="result-portrait">
          <Portrait spec={opp.portrait} size={84} beaten={outcome.kind === 'win'} />
          {outcome.kind === 'win' && (
            <span className={`seal big${firstWin ? ' stamp' : ''}`} aria-hidden="true">
              <IconCheck />
            </span>
          )}
        </div>
        <h2 className="end-title">{T.result[outcome.kind]}</h2>
        <p className="result-reason">
          {outcome.reason === 'agreement' ? A.bots.drawAgreed : T.reason[outcome.reason]} {T.hintsUsed(hintsUsed)}.
        </p>
        {firstWin && <p className="first-win">{A.bots.firstWin(oppName)}</p>}
        {firstWin && (rw.boards.length > 0 || rw.pieces.length > 0) && (
          <button className="reward-chip glow" onClick={onTreasury} data-testid="result-reward">
            {A.bots.newUnlock}: {[...rw.boards.map((b) => A.treasury.boardNames[b.id]), ...rw.pieces.map((p) => A.treasury.pieceNames[p.id])].join(', ')}
          </button>
        )}
        {nextUp && (
          <button
            className="btn next-bot"
            onClick={() => {
              botStore.set((p) => ({ ...p, last: nextUp.id }));
              start(nextUp);
            }}
            data-testid="bot-next"
          >
            <Portrait spec={nextUp.portrait} size={28} />
            {A.bots.nextBot(A.bots.names[nextUp.id as BotKey])}
          </button>
        )}
        <div className="row-gap">
          <button className={`btn${nextUp ? ' ghost' : ''}`} onClick={() => start(opp)} data-testid="bot-rematch">{T.newGame}</button>
          <button className="btn ghost" onClick={() => onAnalyze(game.context.startFen, game.context.moves)} data-testid="bot-analyze">
            {T.analyze}
          </button>
        </div>
        <button className="link-btn" onClick={toPick} data-testid="bot-other">{A.bots.pick}</button>
      </div>
    </div>
  );

  const tcLabel = timed ? clock.tc.id : T.untimed;
  return (
    <div className="app play" onPointerDown={() => sfx.unlock()}>
      <AppBar onBack={onBack} title={<span className="appbar-sub">{timed ? `${A.bots.tcGroups[clock.tc.group]} · ${tcLabel}` : A.bots.tcGroups[clock.tc.group]}</span>} onSettings={() => setSettingsOpen(true)} />
      <main className="stage">
        <div className="board-box">
          {topColor === bot ? botStrip(false) : youStrip}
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
              arrows={arrows}
              canDrag={input.canDrag}
              onTap={input.onTap}
              onDragStart={input.onDragStart}
              onDrop={input.onDrop}
            >
              {input.promoNode}
              {resultCard}
            </Board>
          </div>
          {topColor === bot ? youStrip : botStrip(true)}
        </div>
        <div className="panel">
          <MoveList sans={moves.sans} firstPly={moves.firstPly} count={moves.sans.length} label={A.board.moves} />
          {(hintLoading || hintView || (game.moveCount === 0 && live && (timed || newbie))) && (
            <section className="hint-line" data-testid="bot-status" aria-live="polite">
              {hintLoading && <p className="coach-text muted">{T.hintLoading}</p>}
              {hintView?.step === 1 && <p className="coach-text" data-testid="hint-text">{T.hintPiece}</p>}
              {hintView?.step === 2 && (
                <p className="coach-text" data-testid="hint-text">
                  <span className="san-chip small" data-testid="hint-san">{hintView.san}</span> {hintView.expl?.text ?? ''}
                </p>
              )}
              {!hintLoading && !hintView && (
                <p className="coach-text muted">{newbie ? (timed ? `${A.board.tapTip} ${T.waitingFirst}` : A.board.tapTip) : T.waitingFirst}</p>
              )}
            </section>
          )}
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
            {live ? (
              <button className="ctl" onClick={offerDraw} disabled={!canOfferDraw} aria-label={A.bots.drawOffer} data-testid="btn-draw">
                <IconHalf />
                <span>{A.bots.drawOffer}</span>
              </button>
            ) : (
              <button className="ctl" onClick={toPick} aria-label={T.newGame} data-testid="btn-new">
                <IconPlus />
                <span>{T.newGame}</span>
              </button>
            )}
          </nav>
        </div>
      </main>
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} engine={engine.status} engineError={engine.error} fen={fen} />
    </div>
  );
}

/** Zafer anında altın yıldız patlaması (yalnız CSS; hareket azaltma tercihinde gizlenir). */
const BURST = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * 360 + (i % 2 ? 7 : -5);
  return { a, d: 90 + ((i * 37) % 70), s: 0.6 + ((i * 13) % 7) / 10, delay: (i % 5) * 0.04 };
});
function Burst({ big }: { big: boolean }) {
  return (
    <div className={`burst${big ? ' big' : ''}`} aria-hidden="true">
      {BURST.map((b, i) => (
        <i key={i} style={{ '--a': `${b.a}deg`, '--d': `${b.d}px`, '--s': b.s, '--delay': `${b.delay}s` } as CSSProperties} />
      ))}
    </div>
  );
}
