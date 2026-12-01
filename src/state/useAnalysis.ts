// Motoru başlatır ve her pozisyon değişiminde anında yeni analizi başlatır.
import { useEffect, useRef, useState } from 'react';
import { EngineManager, type EngineStatus, type Strength } from '../engine/manager.ts';
import type { EngineInfo } from '../engine/types.ts';

let managerPromise: Promise<EngineManager> | null = null;

/** Motor uygulama açılır açılmaz arka planda hazırlanır (tek örnek). */
function getManager(): Promise<EngineManager> {
  return (managerPromise ??= EngineManager.create());
}

export interface EngineHandle {
  manager: EngineManager | null;
  status: EngineStatus | null;
  error: string | null;
}

export function useEngine(): EngineHandle {
  const [handle, setHandle] = useState<EngineHandle>({ manager: null, status: null, error: null });
  useEffect(() => {
    let alive = true;
    let unsub: (() => void) | null = null;
    getManager().then(
      (manager) => {
        if (!alive) return;
        setHandle({ manager, status: manager.status, error: null });
        unsub = manager.subscribe(() => setHandle((h) => ({ ...h, status: manager.status })));
      },
      (e: unknown) => alive && setHandle({ manager: null, status: null, error: e instanceof Error ? e.message : 'Motor başlatılamadı' }),
    );
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);
  return handle;
}

export interface AnalysisState {
  /** Bu analizin ait olduğu pozisyon */
  fen: string;
  /** Karar verilene kadar boş; sonra [ana hat], alternatifler hazır olunca [ana hat, ...alternatifler]. */
  lines: EngineInfo[];
  thinking: boolean;
  /** Ana karar verildi (bundan sonra değişmez). */
  done: boolean;
  /** Alternatif hatlar da hazır. */
  altsReady: boolean;
  /** Yalnızca ilerleme göstergesi için: aramanın ulaştığı derinlik. */
  depth: number;
  /** Bu analizin istendiği güç */
  strength: Strength;
}

const EMPTY = (fen: string, strength: Strength): AnalysisState => ({
  fen, lines: [], thinking: false, done: false, altsReady: false, depth: 0, strength,
});

export interface GameContext {
  startFen: string;
  moves: string[];
}

export function useAnalysis(
  manager: EngineManager | null,
  fen: string,
  context: GameContext,
  strength: Strength,
  enabled: boolean,
): AnalysisState {
  const [state, setState] = useState<AnalysisState>(() => EMPTY(fen, strength));
  const ctxRef = useRef(context);
  ctxRef.current = context;
  const ctxKey = context.startFen + '|' + context.moves.join(' ');

  useEffect(() => {
    if (!manager || !enabled) {
      manager?.stop();
      setState(EMPTY(fen, strength));
      return;
    }
    setState({ ...EMPTY(fen, strength), thinking: true });
    let alive = true;
    const same = (prev: AnalysisState) => prev.fen === fen && prev.strength === strength;

    manager
      .analyze({ fen, startFen: ctxRef.current.startFen, moves: ctxRef.current.moves }, strength, {
        // Ara sonuçlar yalnızca derinlik göstergesini ilerletir; hamle/ok/skor SIZMAZ.
        onProgress: (depth) => alive && setState((prev) => (same(prev) && depth > prev.depth ? { ...prev, depth } : prev)),
        onDecided: (main) => alive && setState((prev) => (same(prev) ? { ...prev, lines: [main], done: true, thinking: false } : prev)),
        onLines: (lines) =>
          alive &&
          setState((prev) => {
            if (!same(prev) || !prev.done) return prev;
            const main = prev.lines[0];
            if (!main || lines[0]?.pv[0] !== main.pv[0]) return prev; // ana karar asla değişmez
            // Alternatif, ana hamleden iyi görünemez (ayrı aramalar arası gürültü): skoru üst sınırla
            const cap = main.score.cp;
            const rest = lines.slice(1).map((l) => (cap !== undefined && main.score.mate === undefined && l.score.cp !== undefined && l.score.cp > cap ? { ...l, score: { cp: cap } } : l));
            return { ...prev, lines: [main, ...rest], altsReady: true };
          }),
      })
      .then((res) => {
        if (!alive || res.cancelled) return;
        setState((prev) => (same(prev) ? { ...prev, thinking: false, done: prev.done || !!res.main, altsReady: true } : prev));
      });

    return () => {
      alive = false;
    };
  }, [manager, fen, ctxKey, strength, enabled]);

  return state;
}
