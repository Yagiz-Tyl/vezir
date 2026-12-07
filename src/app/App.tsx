import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseUciMove } from '../chess/notation.ts';
import { Position } from '../chess/position.ts';
import { formatLine } from '../chess/notation.ts';
import { BLACK, KING, PAWN, START_FEN, WHITE, from64, moveFlags, moveFrom, movePromo, moveTo, type GameStatus } from '../chess/types.ts';
import { getBook, type BookPick } from '../book/book.ts';
import { coachService } from '../coach/coachService.ts';
import { pvSan, type CoachExplanation, type CoachInput } from '../coach/ruleCoach.ts';
import { formatScore, whiteCp } from '../engine/types.ts';
import { haptics } from '../audio/haptics.ts';
import { sfx } from '../audio/sfx.ts';
import { Game, type MoveResult, type PieceView } from '../state/game.ts';
import { cellsToFen, type Castling } from '../state/editor.ts';
import { useSettings } from '../state/settings.ts';
import { useAnalysis, useEngine } from '../state/useAnalysis.ts';
import { Board, type ArrowSpec, type TargetSpec } from '../ui/Board.tsx';
import { CoachCard } from '../ui/CoachCard.tsx';
import { Controls } from '../ui/Controls.tsx';
import { EditorPanel, type Tool } from '../ui/EditorPanel.tsx';
import { EvalBar } from '../ui/EvalBar.tsx';
import { AppBar } from '../ui/AppBar.tsx';
import { captured, PlayerStrip } from '../ui/PlayerStrip.tsx';
import { PieceSvg } from '../ui/pieces.tsx';
import { SettingsSheet } from '../ui/SettingsSheet.tsx';
import { MoveList } from '../ui/MoveList.tsx';
import { langInfo, messages, openingName, resolveLang, type Lang } from '../i18n/index.ts';
import { LangContext } from '../i18n/react.tsx';

function uciToIdx(sq: string): number {
  return (sq.charCodeAt(1) - 49) * 8 + (sq.charCodeAt(0) - 97);
}

function endCp(s: GameStatus): number | null {
  if (s.kind === 'checkmate') return s.winner === WHITE ? 30000 : -30000;
  if (s.kind === 'ongoing') return null;
  return 0;
}

function endLabel(s: GameStatus): string {
  if (s.kind === 'checkmate') return s.winner === WHITE ? '1-0' : '0-1';
  return '½-½';
}

function castlingOf(pos: Position): Castling {
  const c = pos.castling;
  return { K: !!(c & 1), Q: !!(c & 2), k: !!(c & 4), q: !!(c & 8) };
}

interface CoachState {
  fen: string;
  bestUci: string;
  expl: CoachExplanation;
  final: boolean;
  lang: Lang;
}

type SettingsState = ReturnType<typeof useSettings>;

/**
 * Analiz ekranı. `active` yanlışken (başka mod açıkken) ekran bağlı kalır ama motor analizi durur;
 * `settingsState` verilirse ayarlar kabuktan paylaşılır.
 */
export function App({ onBack, initialGame, active = true, settingsState }: { onBack?: () => void; initialGame?: Game; active?: boolean; settingsState?: SettingsState } = {}) {
  const [game] = useState(() => initialGame ?? new Game());
  // Geri alınan hamleler (ileri gitmek için): future[0] bir sonraki hamle
  const future = useRef<string[]>([]);
  // Oyun başına çeşitlilik tohumu: aynı oyunda kitap kararı sabit, yeni oyunda farklı açılış
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));

  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const ownSettings = useSettings();
  const [settings, update] = settingsState ?? ownSettings;
  const lang = resolveLang(settings.lang);
  const t = messages(lang).ui;
  const A = messages(lang).arena;
  useEffect(() => {
    document.documentElement.lang = langInfo(lang).tag;
    document.title = messages(lang).ui.about.split(' · ')[0];
  }, [lang]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number; moves: number[] } | null>(null);

  // --- Düzenleme modu ---
  const [mode, setMode] = useState<'play' | 'edit'>('play');
  const [editPieces, setEditPieces] = useState<PieceView[]>([]);
  const [tool, setTool] = useState<Tool>(null);
  const [editTurn, setEditTurn] = useState<'w' | 'b'>('w');
  const [editCastling, setEditCastling] = useState<Castling>({ K: false, Q: false, k: false, q: false });
  const [editError, setEditError] = useState<string | null>(null);
  const editId = useRef(10_000);

  // --- Koç ---
  const [coach, setCoach] = useState<CoachState | null>(null);
  const [asking, setAsking] = useState(false);
  const [askNote, setAskNote] = useState<{ fen: string; text: string } | null>(null);
  const evalMap = useRef(new Map<string, number>());
  const lastCp = useRef<{ cp: number; label: string } | null>(null);

  const engine = useEngine();

  useEffect(() => {
    sfx.setEnabled(settings.sound);
    haptics.setEnabled(settings.haptics);
  }, [settings.sound, settings.haptics]);

  const fen = game.fen;
  const status = game.status();
  const playing = active && mode === 'play' && status.kind === 'ongoing';
  const whiteToMove = game.pos.turn === WHITE;

  // Motor kararını verene kadar hiçbir hamle, ok, skor ya da yorum gösterilmez:
  // `lines` yalnızca ana karar TAMAMLANDIKTAN sonra dolar (kararsız ara sonuçlar kullanıcıya sızmaz).
  const analysis = useAnalysis(engine.manager, fen, game.context, settings.strength, playing);
  const valid = analysis.fen === fen;
  const engineDecided = valid && analysis.done;
  const lines = engineDecided ? analysis.lines : [];
  const engineTop = lines[0];

  // Açılış kitabı: bilinen konumlarda hamle anında ve kararlı verilir (motor yalnızca değerlendirme için çalışır).
  const bookPick = useMemo<BookPick | null>(() => {
    if (!settings.book || !playing) return null;
    return getBook().pick(game.pos, settings.variety ? seed : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, playing, settings.book, settings.variety, seed]);
  const openingInfo = useMemo(() => {
    const o = settings.book ? getBook().nameForGame(game.positionsSoFar()) : null;
    return o ? { name: openingName(o.name, lang), eco: o.eco } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, settings.book, lang]);

  const decided = !!bookPick || engineDecided;
  const topUci = bookPick ? bookPick.uci : engineTop?.pv[0];
  const topCp = engineTop ? whiteCp(engineTop.score, whiteToMove) : null;
  const topLabel = engineTop ? formatScore(engineTop.score, whiteToMove) : '';
  if (engineTop && topCp !== null) lastCp.current = { cp: topCp, label: topLabel };
  useEffect(() => {
    if (engineTop && topCp !== null) evalMap.current.set(fen, topCp);
  }, [fen, engineTop, topCp]);

  // --- Koç açıklaması: yalnızca karar verildikten sonra, kural tabanlı ve anında ---
  const coachRef = useRef<CoachState | null>(null);
  coachRef.current = coach;

  const makeInput = useCallback((): CoachInput | null => {
    if (!topUci) return null;
    const prevFen = game.prevFen;
    const prevCp = prevFen ? evalMap.current.get(prevFen) : undefined;
    const engineAgrees = !!engineTop && engineTop.pv[0] === topUci;
    return {
      fen,
      bestUci: topUci,
      pv: engineAgrees ? engineTop!.pv : [topUci],
      score: engineTop ? engineTop.score : {},
      noScore: !engineTop,
      prev: prevCp !== undefined && game.lastSan ? { whiteCp: prevCp, lastMoveSan: game.lastSan } : null,
      book: bookPick
        ? { name: (bookPick.name ? openingName(bookPick.name, lang) : openingInfo?.name) ?? t.bookFallbackName, eco: bookPick.eco ?? openingInfo?.eco ?? '', alternatives: bookPick.alternatives.map((a) => a.san) }
        : null,
      openingName: openingInfo?.name ?? null,
      lang,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, engineTop, topUci, bookPick, openingInfo, lang]);

  useEffect(() => {
    if (!decided || !topUci) return;
    const cur = coachRef.current;
    const scoreKey = engineTop ? 'e' : 'n';
    if (cur && cur.fen === fen && cur.bestUci === topUci && cur.final === (scoreKey === 'e') && cur.lang === lang) return;
    const input = makeInput();
    const expl = input ? coachService.quick(input) : null;
    if (expl) setCoach({ fen, bestUci: topUci, expl, final: scoreKey === 'e', lang });
  }, [decided, topUci, fen, makeInput, engineTop, lang]);

  // "AI Koça Sor": hamle DEĞİŞMEZ. Aynı kararın daha ayrıntılı, öğretici açıklamasını (ve varsa Claude yorumunu) getirir.
  const ask = useCallback(() => {
    sfx.unlock();
    const input = makeInput();
    if (!input) return;
    setAskNote(null);
    setAsking(true);
    const key = settings.apiKey;
    const thisFen = fen;
    void coachService.ask(input, key ? { apiKey: key, model: settings.model } : null).then((expl) => {
      setAsking(false);
      if (expl) setCoach({ fen: thisFen, bestUci: input.bestUci, expl, final: true, lang });
      setAskNote({
        fen: thisFen,
        text: !key ? t.askNoKey : expl?.source === 'ai' ? '' : t.askFailed,
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, makeInput, settings.apiKey, settings.model, lang]);

  // Pozisyon ya da dil değişince bekleyen soruyu ve notu bırak.
  useEffect(() => {
    setAsking(false);
  }, [fen]);
  useEffect(() => {
    setAskNote(null);
  }, [lang]);

  const coachView = coach && coach.fen === fen && coach.lang === lang && decided ? coach : null;

  // --- Türetilmiş görünümler ---
  const bestSan = useMemo(
    () => (bookPick ? bookPick.san : engineTop && topUci ? pvSan(fen, [topUci])[0] ?? null : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen, topUci, engineTop, bookPick],
  );
  // İkinci seçenek: kitap konumunda kitabın en yaygın alternatifi, yoksa motorun 2. hattı.
  const secondUci = bookPick ? bookPick.alternatives[0]?.uci : lines[1]?.pv[0];
  const secondView = useMemo(() => {
    if (bookPick) {
      const alt = bookPick.alternatives[0];
      return alt ? { san: alt.san, scoreLabel: '' } : null;
    }
    const s = lines[1];
    if (!s || !s.pv[0] || !engineTop) return null;
    const san = pvSan(fen, [s.pv[0]])[0];
    return san ? { san, scoreLabel: formatScore(s.score, whiteToMove) } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, bookPick, lines[1]?.pv[0], lines[1]?.score.cp, lines[1]?.score.mate, whiteToMove, !!engineTop]);
  const lineText = useMemo(() => {
    // Ana hat yalnızca gösterilen hamleyle başlıyorsa gösterilir (kitap hamlesi motor hattından farklı olabilir).
    if (!engineTop || !topUci || engineTop.pv[0] !== topUci) return '';
    const sans = pvSan(fen, engineTop.pv.slice(0, 6));
    const r = Position.parseFen(fen);
    return r.ok ? formatLine(r.position, sans) : '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, topUci, engineTop?.pv.join(' ')]);

  const arrows = useMemo<ArrowSpec[]>(() => {
    if (!settings.arrows || !playing || !decided || !topUci) return [];
    const out: ArrowSpec[] = [{ from: uciToIdx(topUci.slice(0, 2)), to: uciToIdx(topUci.slice(2, 4)), kind: 'best' }];
    if (secondUci && secondUci !== topUci) out.push({ from: uciToIdx(secondUci.slice(0, 2)), to: uciToIdx(secondUci.slice(2, 4)), kind: 'second' });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.arrows, playing, topUci, secondUci, decided]);

  const livePieces = useMemo(() => game.pieces(), [game, fen]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = useMemo<TargetSpec[]>(() => {
    if (selected === null || mode !== 'play') return [];
    const seen = new Map<number, boolean>();
    for (const m of game.legalFrom(selected)) {
      const to = moveTo(m);
      seen.set(to, (moveFlags(m) & 3) !== 0);
    }
    return [...seen.entries()].map(([to, capture]) => ({ idx: (to >> 4) * 8 + (to & 7), capture }));
  }, [game, fen, selected, mode]);

  // --- Hamle oynama ---
  const afterMove = useCallback(
    (r: MoveResult) => {
      if (r.status.kind !== 'ongoing') {
        sfx.end();
        haptics.end();
      } else if (r.check) {
        sfx.check();
        haptics.check();
      } else if (r.promotion) {
        sfx.promote();
        haptics.move();
      } else if (r.castle) {
        sfx.castle();
        haptics.move();
      } else if (r.capture) {
        sfx.capture();
        haptics.capture();
      } else {
        sfx.move();
        haptics.move();
      }
      // Geri alınmış hatta aynı hamle oynandıysa ileri yığını korunur, farklıysa yeni hat başlar
      if (future.current[0] === r.uci) future.current.shift();
      else future.current = [];
      setSelected(null);
      setPromo(null);
      setAskNote(null);
      bump();
    },
    [bump],
  );

  const attemptMove = useCallback(
    (from: number, to: number) => {
      const t = from64(to);
      const cands = game.legalFrom(from).filter((m) => moveTo(m) === t);
      if (cands.length === 0) {
        sfx.illegal();
        haptics.illegal();
        setSelected(null);
        return;
      }
      if (cands.some((m) => movePromo(m))) {
        setPromo({ from, to, moves: cands });
        return;
      }
      afterMove(game.play(cands[0]));
    },
    [game, afterMove],
  );

  const ownPiece = useCallback(
    (idx: number) => {
      const p = livePieces.find((x) => x.idx === idx);
      return !!p && (p.code >> 3) === game.pos.turn;
    },
    [livePieces, game],
  );

  // --- Düzenleme yardımcıları ---
  const placeAt = useCallback((pieces: PieceView[], idx: number, code: number): PieceView[] | string => {
    const rank = idx >> 3;
    if ((code & 7) === PAWN && (rank === 0 || rank === 7)) return t.pawnRankError;
    let next = pieces.filter((p) => p.idx !== idx);
    if ((code & 7) === KING) next = next.filter((p) => p.code !== code);
    next.push({ id: ++editId.current, code, idx });
    return next;
  }, [t]);

  const onTap = useCallback(
    (idx: number) => {
      if (mode === 'edit') {
        setEditError(null);
        setEditPieces((cur) => {
          const here = cur.find((p) => p.idx === idx);
          if (tool === 'erase') return cur.filter((p) => p.idx !== idx);
          if (typeof tool === 'number') {
            if (here && here.code === tool) return cur.filter((p) => p.idx !== idx);
            const r = placeAt(cur, idx, tool);
            if (typeof r === 'string') {
              setEditError(r);
              return cur;
            }
            return r;
          }
          return cur;
        });
        sfx.move();
        haptics.select();
        return;
      }
      if (promo || status.kind !== 'ongoing') return;
      if (selected !== null && idx === selected) {
        setSelected(null);
        return;
      }
      if (selected !== null && targets.some((t) => t.idx === idx)) {
        attemptMove(selected, idx);
        return;
      }
      if (ownPiece(idx)) {
        setSelected(idx);
        haptics.select();
        return;
      }
      setSelected(null);
    },
    [mode, tool, promo, status.kind, selected, targets, attemptMove, ownPiece, placeAt],
  );

  const canDrag = useCallback(
    (idx: number) => (mode === 'edit' ? true : !promo && status.kind === 'ongoing' && ownPiece(idx)),
    [mode, promo, status.kind, ownPiece],
  );

  const onDragStart = useCallback(
    (idx: number) => {
      if (mode === 'play') {
        setSelected(idx);
        haptics.select();
      }
    },
    [mode],
  );

  const onDrop = useCallback(
    (from: number, to: number) => {
      if (mode === 'edit') {
        setEditError(null);
        setEditPieces((cur) => {
          const piece = cur.find((p) => p.idx === from);
          if (!piece) return cur;
          if (to < 0) return cur.filter((p) => p.idx !== from);
          if (to === from) return cur;
          const rank = to >> 3;
          if ((piece.code & 7) === PAWN && (rank === 0 || rank === 7)) {
            setEditError(t.pawnRankError);
            return cur;
          }
          return cur.filter((p) => p.idx !== to && p.id !== piece.id).concat({ ...piece, idx: to });
        });
        sfx.move();
        return;
      }
      if (to < 0 || to === from) return;
      attemptMove(from, to);
    },
    [mode, attemptMove, t],
  );

  // --- Komutlar ---
  const undo = useCallback(() => {
    const last = game.context.moves.at(-1);
    if (game.undo()) {
      if (last) future.current.unshift(last);
      setSelected(null);
      setPromo(null);
      setAskNote(null);
      sfx.move();
      haptics.select();
      bump();
    }
  }, [game, bump]);

  // Hamle listesinden bir hamleye dokununca o konuma git (geri ya da ileri; hat kaybolmaz)
  const jumpTo = useCallback(
    (ply: number) => {
      let n = game.moveCount;
      while (n > ply) {
        const last = game.context.moves.at(-1);
        if (!game.undo()) break;
        if (last) future.current.unshift(last);
        n--;
      }
      while (n < ply && future.current.length) {
        const m = parseUciMove(game.pos, future.current[0]);
        if (m === null) {
          future.current = [];
          break;
        }
        game.play(m);
        future.current.shift();
        n++;
      }
      setSelected(null);
      setPromo(null);
      setAskNote(null);
      sfx.move();
      haptics.select();
      bump();
    },
    [game, bump],
  );

  const reset = useCallback(() => {
    future.current = [];
    game.reset();
    setSeed(Math.floor(Math.random() * 2 ** 31));
    setSelected(null);
    setPromo(null);
    setAskNote(null);
    setCoach(null);
    evalMap.current.clear();
    lastCp.current = null;
    sfx.castle();
    bump();
  }, [game, bump]);

  const enterEdit = useCallback(() => {
    setEditPieces(game.pieces().map((p) => ({ ...p })));
    setEditTurn(game.pos.turn === BLACK ? 'b' : 'w');
    setEditCastling(castlingOf(game.pos));
    setEditError(null);
    setTool(null);
    setSelected(null);
    setPromo(null);
    setMode('edit');
  }, [game]);

  const finishEdit = useCallback(() => {
    const cells = new Array<number>(64).fill(0);
    for (const p of editPieces) cells[p.idx] = p.code;
    const err = game.load(cellsToFen(cells, editTurn, editCastling));
    if (!err) future.current = [];
    if (err) {
      setEditError(t.fenErrors[err]);
      return;
    }
    evalMap.current.clear();
    lastCp.current = null;
    setCoach(null);
    setAskNote(null);
    setSeed(Math.floor(Math.random() * 2 ** 31));
    setMode('play');
    sfx.castle();
    bump();
  }, [editPieces, editTurn, editCastling, game, bump, t]);

  const startEdit = useCallback(() => {
    const g = new Game(START_FEN);
    setEditPieces(g.pieces().map((p) => ({ ...p, id: ++editId.current })));
    setEditTurn('w');
    setEditCastling({ K: true, Q: true, k: true, q: true });
    setEditError(null);
  }, []);

  const loadFen = useCallback(
    (text: string): string | null => {
      const err = game.load(text);
      if (!err) future.current = [];
      if (err) return t.fenErrors[err];
      evalMap.current.clear();
      lastCp.current = null;
      setCoach(null);
      setAskNote(null);
      setSeed(Math.floor(Math.random() * 2 ** 31));
      setSelected(null);
      setPromo(null);
      setMode('play');
      bump();
      window.setTimeout(() => setSettingsOpen(false), 450);
      return null;
    },
    [game, bump, t],
  );

  // --- Görünüm verileri ---
  const over = endCp(status);
  const barCp = mode === 'edit' ? null : over ?? topCp ?? lastCp.current?.cp ?? null;
  const barLabel = over !== null ? endLabel(status) : top ? topLabel : lastCp.current?.label ?? '';
  const thinking = playing && !engineDecided;
  const bestView = bestSan && decided ? { san: bestSan, scoreLabel: engineTop ? topLabel : '' } : null;
  const note = askNote && askNote.fen === fen && askNote.text ? askNote.text : null;
  const engineName = engine.status ? (engine.status.kind === 'builtin' ? t.engineBuiltin : engine.status.label) : null;
  // Başlangıç konumunda, hiç hamle yapılmadan koç yorum yapmaz (yalnız kısa bir davet).
  const atStart = mode === 'play' && !game.canUndo && fen === START_FEN;
  const caps = (c: 0 | 1) => captured(livePieces, c);
  const strip = (c: 0 | 1) => (
    <PlayerStrip
      avatar={
        <span className={`you-avatar ${c === WHITE ? 'w' : 'b'}`}>
          <PieceSvg code={KING | (c === BLACK ? 8 : 0)} />
        </span>
      }
      name={<span className="who">{c === WHITE ? A.board.white : A.board.black}</span>}
      sub={mode === 'play' && status.kind === 'ongoing' && game.pos.turn === c ? <span className="your-turn">{A.board.toMove}</span> : null}
      active={mode === 'play' && status.kind === 'ongoing' && game.pos.turn === c}
      caps={caps(c)}
      capColor={(c ^ 1) as 0 | 1}
      testid={c === WHITE ? 'strip-white' : 'strip-black'}
    />
  );

  return (
    <LangContext.Provider value={lang}>
    <div className={`app${mode === 'edit' ? ' editing' : ''}`} onPointerDown={() => sfx.unlock()}>
      <AppBar
        onBack={onBack}
        title={<span className="appbar-sub">{mode === 'edit' ? t.editingBoard : A.board.analysisTitle}</span>}
        onSettings={() => setSettingsOpen(true)}
      />

      <main className="stage">
        <div className="board-box">
          {strip(flipped ? WHITE : BLACK)}
          <div className="board-row">
          <EvalBar cp={barCp} label={barLabel} thinking={thinking} vertical flipped={flipped} />
          <div className="board-frame">
          <Board
            pieces={mode === 'edit' ? editPieces : livePieces}
            flipped={flipped}
            theme={settings.boardTheme}
            pieceSet={settings.pieceSet}
            coords={settings.coords}
            lastMove={mode === 'edit' ? null : game.lastMove}
            checkSq={mode === 'edit' ? -1 : game.checkSquare()}
            selected={mode === 'edit' ? null : selected}
            targets={targets}
            arrows={mode === 'edit' ? [] : arrows}
            canDrag={canDrag}
            onTap={onTap}
            onDragStart={onDragStart}
            onDrop={onDrop}
            editing={mode === 'edit'}
          >
            {promo && (
              <div className="promo" data-testid="promo">
                <div className="promo-card">
                  <span>{t.promotion}</span>
                  <div className="promo-row">
                    {[5, 4, 3, 2].map((pt) => (
                      <button
                        key={pt}
                        className="pal"
                        aria-label={t.pieces[pt]}
                        data-testid={`promo-${'.PNBRQK'[pt].toLowerCase()}`}
                        onClick={() => {
                          const m = promo.moves.find((x) => movePromo(x) === pt);
                          if (m !== undefined) afterMove(game.play(m));
                        }}
                      >
                        <PieceSvg code={pt | (game.pos.turn === BLACK ? 8 : 0)} />
                      </button>
                    ))}
                  </div>
                  <button className="link-btn" onClick={() => setPromo(null)}>
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}
          </Board>
          </div>
          </div>
          {strip(flipped ? BLACK : WHITE)}
        </div>

        <div className="panel">
          {mode !== 'edit' && (
            <MoveList
              sans={game.moveList.sans}
              firstPly={game.moveList.firstPly}
              count={game.moveList.sans.length}
              label={A.board.moves}
              future={future.current.length ? pvSan(fen, future.current) : undefined}
              onJump={jumpTo}
            />
          )}
          {mode === 'edit' ? (
            <EditorPanel
              tool={tool}
              setTool={setTool}
              turn={editTurn}
              setTurn={setEditTurn}
              castling={editCastling}
              setCastling={setEditCastling}
              error={editError}
              onClear={() => {
                setEditPieces([]);
                setEditError(null);
              }}
              onStart={startEdit}
              onDone={finishEdit}
              onCancel={() => setMode('play')}
            />
          ) : (
            <CoachCard
              status={status}
              best={bestView}
              second={secondView}
              explanation={coachView?.expl ?? null}
              line={lineText}
              thinking={thinking}
              depth={valid && !bookPick ? analysis.depth : 0}
              engineLabel={engineName ?? '…'}
              asking={asking}
              askNote={note}
              fromBook={!!bookPick}
              opening={openingInfo}
              idle={atStart && !note && !asking}
            />
          )}

          {mode === 'play' && (
            <Controls
              canUndo={game.canUndo}
              asking={asking}
              canAsk={status.kind === 'ongoing' && decided}
              onUndo={undo}
              onFlip={() => setFlipped((f) => !f)}
              onReset={reset}
              onEdit={enterEdit}
              onAsk={ask}
            />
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
        onLoadFen={loadFen}
      />
    </div>
    </LangContext.Provider>
  );
}
