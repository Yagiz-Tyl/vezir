// Motor yöneticisi: Stockfish (WASM) varsa onu, yoksa dahili motoru seçer; analiz isteklerini
// numaralandırır ve eski istekleri iptal eder (yarış koşullarına karşı).
import { BuiltinBackend } from './builtinBackend.ts';
import { UciBackend } from './uciBackend.ts';
import type { EngineBackend, EngineInfo, EngineKind, SearchResult } from './types.ts';

export type Strength = 'fast' | 'balanced' | 'deep';

export const STRENGTH_LABEL: Record<Strength, string> = {
  fast: 'Hızlı',
  balanced: 'Dengeli',
  deep: 'Derin analiz',
};

interface Budget {
  /** Ana karar: tek hat, tam bütçe. Karar bir kez verilir ve bir daha değişmez. */
  depth: number;
  /** Güvenlik süre sınırı (yavaş cihazda takılmayı önler) */
  movetimeMs: number;
  /** Dahili motor: karar için düğüm bütçesi (aynı girdi → aynı karar). Stockfish'te kullanılmaz. */
  nodes: number;
  /** Alternatif hatlar (karardan sonra, ana hamle hariç aranır); 0 = yok. */
  alts: number;
  altDepth: number;
  altMs: number;
  altNodes: number;
}

// Dahili motor JS'te çalıştığı için bütçeleri Stockfish'ten düşüktür.
// Stockfish tek aramada MultiPV ile çalışır (güçlü olduğu için ana hamle kalitesi etkilenmez).
const BUDGETS: Record<'stockfish', Record<Strength, Budget>> = {
  stockfish: {
    fast: { depth: 16, movetimeMs: 1200, nodes: 0, alts: 2, altDepth: 0, altMs: 0, altNodes: 0 },
    balanced: { depth: 22, movetimeMs: 3500, nodes: 0, alts: 2, altDepth: 0, altMs: 0, altNodes: 0 },
    deep: { depth: 30, movetimeMs: 12000, nodes: 0, alts: 3, altDepth: 0, altMs: 0, altNodes: 0 },
  },
};

/** Dahili motor için hedef düşünme süreleri (saniye). Düğüm bütçesi = cihaz hızı × süre (aynı cihazda aynı karar). */
const TARGET_SECONDS: Record<Strength, number> = { fast: 1.5, balanced: 5, deep: 20 };
export const DEFAULT_NPS = 250_000;

/** Ölçülen düğüm/sn değerinden dahili motorun bütçesini üretir. */
export function builtinBudget(strength: Strength, nps: number): Budget {
  const sec = TARGET_SECONDS[strength];
  const quant = 10_000;
  const nodes = Math.min(30_000_000, Math.max(150_000, Math.round((nps * sec) / quant) * quant));
  const altNodes = Math.max(60_000, Math.round((nodes * 0.4) / quant) * quant);
  return {
    depth: 60,
    movetimeMs: Math.round(sec * 3000), // yalnızca güvenlik sınırı
    nodes,
    alts: strength === 'deep' ? 3 : 2,
    altDepth: 40,
    altMs: Math.round(sec * 1500),
    altNodes,
  };
}

export interface AnalysisContext {
  fen: string;
  startFen?: string;
  moves?: string[];
}

export interface AnalysisCallbacks {
  /** Arama ilerlerken (yalnızca derinlik göstergesi için); hamle/ok göstermek için KULLANILMAZ. */
  onProgress?: (depth: number) => void;
  /** Ana karar verildi: bundan sonra değişmez. */
  onDecided?: (main: EngineInfo) => void;
  /** Alternatif hatlar hazır: [ana hat, ...alternatifler]. */
  onLines?: (lines: EngineInfo[]) => void;
}

export interface EngineStatus {
  kind: EngineKind;
  label: string;
  /** Stockfish aranıp bulunamadıysa nedeni (kullanıcıya ipucu için). */
  note?: string;
  /** Notun dil bağımsız kodu (arayüz seçili dilde gösterir). */
  noteKey?: 'sfFailed' | 'sfTimeout';
}

interface Manifest {
  script: string;
  name?: string;
}

async function probeStockfish(): Promise<Manifest | null> {
  try {
    const res = await fetch('engine/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    const m = (await res.json()) as Manifest;
    if (!m?.script) return null;
    const head = await fetch(`engine/${m.script}`, { method: 'HEAD' });
    const type = head.headers.get('content-type') ?? '';
    return head.ok && !type.includes('text/html') ? m : null;
  } catch {
    return null;
  }
}

export class EngineManager {
  private seq = 0;
  /** Dahili motorun ölçülen hızı (düğüm/sn); bütçeleri belirler. */
  nps = DEFAULT_NPS;
  private listeners = new Set<() => void>();
  private fallback: Promise<void> | null = null;

  private constructor(
    private backend: EngineBackend,
    public status: EngineStatus,
  ) {}

  static async create(): Promise<EngineManager> {
    const manifest = await probeStockfish();
    if (manifest) {
      const sf = new UciBackend(`engine/${manifest.script}`, manifest.name ?? 'Stockfish');
      try {
        await sf.init();
        return new EngineManager(sf, { kind: 'stockfish', label: sf.label });
      } catch {
        /* Stockfish başlatılamadı → dahili motora düş */
        sf.dispose();
      }
    }
    const builtin = new BuiltinBackend('assets/engine.worker.js');
    await builtin.init();
    const mgr = new EngineManager(builtin, {
      kind: 'builtin',
      label: builtin.label,
      // Stockfish şimdilik rafta: dosyaları yoksa kullanıcıya geliştirici notu gösterilmez.
      note: manifest ? 'Stockfish başlatılamadı, dahili motor kullanılıyor.' : '',
      noteKey: manifest ? 'sfFailed' : undefined,
    });
    await mgr.calibrate();
    return mgr;
  }

  /** Dahili motorun hızını ölçer (bir kez; sonuç saklanır → aynı cihazda kararlar tekrarlanabilir). */
  async calibrate(): Promise<void> {
    if (this.status.kind !== 'builtin') return;
    try {
      const saved = Number(globalThis.localStorage?.getItem('cv.nps.v5'));
      if (saved > 20_000) { this.nps = saved; return; }
    } catch { /* depolama yok */ }
    const fen = 'r1bq1rk1/pp2ppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/R3K2R b KQ - 4 9';
    const run = async (nodes: number) => {
      const t0 = performance.now();
      const r = await Promise.race([
        this.backend.search({ id: -1, fen, depth: 40, movetimeMs: 4000, maxNodes: nodes, multipv: 1 }, () => {}),
        new Promise<SearchResult>((res) => setTimeout(() => res({ cancelled: true, bestmove: null }), 5000)),
      ]);
      return r.cancelled ? 0 : (nodes * 1000) / Math.max(1, performance.now() - t0);
    };
    await run(15_000); // ısınma (JIT)
    const nps = await run(60_000);
    if (nps > 20_000) {
      this.nps = Math.round(nps / 25_000) * 25_000 || 25_000;
      try { globalThis.localStorage?.setItem('cv.nps.v5', String(this.nps)); } catch { /* yok say */ }
    }
  }

  /** Durum (motor türü/etiketi) değişince çağrılır; çalışma sırasında yedek motora geçilirse kullanılır. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private get backendDead(): boolean {
    return this.backend instanceof UciBackend && this.backend.dead;
  }

  private fallbackToBuiltin(): Promise<void> {
    this.fallback ??= (async () => {
      const builtin = new BuiltinBackend('assets/engine.worker.js');
      await builtin.init();
      this.backend.dispose();
      this.backend = builtin;
      this.status = { kind: 'builtin', label: builtin.label, note: 'Stockfish yanıt vermedi; dahili motora geçildi.', noteKey: 'sfTimeout' };
      await this.calibrate();
      this.listeners.forEach((f) => f());
    })();
    return this.fallback;
  }

  /**
   * Yeni bir analiz başlatır; önceki analiz iptal edilir.
   * 1) Ana karar: tek hat, tüm bütçeyle aranır; bitince `onDecided` bir kez çağrılır.
   * 2) Alternatifler: ana hamle hariç ayrıca aranır; ana karar bundan etkilenmez.
   */
  async analyze(
    ctx: AnalysisContext,
    strength: Strength,
    cb: AnalysisCallbacks = {},
  ): Promise<SearchResult & { id: number; main: EngineInfo | null }> {
    const id = ++this.seq;
    const alive = () => id === this.seq;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (this.backendDead) await this.fallbackToBuiltin();
      if (!alive()) return { cancelled: true, bestmove: null, id, main: null };
      const kind = this.status.kind;
      const b = kind === 'builtin' ? builtinBudget(strength, this.nps) : BUDGETS.stockfish[strength];
      const base = { id, fen: ctx.fen, startFen: ctx.startFen, moves: ctx.moves };
      const best = new Map<number, EngineInfo>();
      const track = (info: EngineInfo, offset = 0) => {
        if (!alive()) return;
        const prev = best.get(info.multipv + offset);
        if (!prev || info.depth >= prev.depth) best.set(info.multipv + offset, { ...info, multipv: info.multipv + offset });
        cb.onProgress?.(info.depth);
      };

      if (kind === 'stockfish') {
        const r = await this.backend.search({ ...base, depth: b.depth, movetimeMs: b.movetimeMs, multipv: b.alts + 1 }, (i) => track(i));
        if (r.cancelled && alive() && this.backendDead) continue;
        if (r.cancelled || !alive()) return { ...r, id, cancelled: true, main: null };
        const lines = this.finalLines(best, r.bestmove);
        if (!lines.length) return { cancelled: false, bestmove: r.bestmove, id, main: null };
        cb.onDecided?.(lines[0]);
        cb.onLines?.(lines);
        return { cancelled: false, bestmove: lines[0].pv[0] ?? r.bestmove, id, main: lines[0] };
      }

      // Dahili motor — 1. aşama: ana karar
      const r1 = await this.backend.search({ ...base, depth: b.depth, movetimeMs: b.movetimeMs, maxNodes: b.nodes, multipv: 1 }, (i) => track(i));
      if (r1.cancelled && alive() && this.backendDead) continue;
      if (r1.cancelled || !alive()) return { ...r1, id, cancelled: true, main: null };
      const main = this.finalLines(best, r1.bestmove)[0] ?? null;
      if (!main) return { cancelled: false, bestmove: r1.bestmove, id, main: null };
      cb.onDecided?.(main);

      // 2. aşama: alternatifler (ana hamle hariç)
      if (b.alts > 0 && main.pv[0]) {
        const alt = new Map<number, EngineInfo>();
        const r2 = await this.backend.search(
          { ...base, depth: b.altDepth, movetimeMs: b.altMs, maxNodes: b.altNodes, multipv: b.alts, excludeRoot: [main.pv[0]] },
          (i) => {
            if (!alive()) return;
            const prev = alt.get(i.multipv + 1);
            if (!prev || i.depth >= prev.depth) alt.set(i.multipv + 1, { ...i, multipv: i.multipv + 1 });
          },
        );
        if (r2.cancelled || !alive()) return { cancelled: !alive(), bestmove: main.pv[0], id, main };
        const rest = [...alt.values()].sort((x, y) => x.multipv - y.multipv);
        cb.onLines?.([main, ...rest]);
      } else {
        cb.onLines?.([main]);
      }
      return { cancelled: false, bestmove: main.pv[0] ?? r1.bestmove, id, main };
    }
    return { cancelled: true, bestmove: null, id, main: null };
  }

  /**
   * Bota karşı oyun: tek arama, istenen sayıda hat (ana analiz akışından bağımsız; çalışan analizi iptal eder).
   * İptal edilirse null döner.
   */
  async searchLines(
    ctx: AnalysisContext,
    lim: { movetimeMs: number; maxNodes?: number; multipv: number },
  ): Promise<EngineInfo[] | null> {
    const id = ++this.seq;
    const alive = () => id === this.seq;
    if (this.backendDead) await this.fallbackToBuiltin();
    if (!alive()) return null;
    const best = new Map<number, EngineInfo>();
    const r = await this.backend.search(
      { id, fen: ctx.fen, startFen: ctx.startFen, moves: ctx.moves, depth: 60, movetimeMs: lim.movetimeMs, maxNodes: lim.maxNodes, multipv: lim.multipv },
      (info) => {
        if (!alive()) return;
        const prev = best.get(info.multipv);
        if (!prev || info.depth >= prev.depth) best.set(info.multipv, info);
      },
    );
    if (r.cancelled || !alive()) return null;
    const lines = this.finalLines(best, r.bestmove);
    if (!lines.length && r.bestmove) return [{ id, depth: 0, multipv: 1, score: { cp: 0 }, pv: [r.bestmove], nodes: 0, nps: 0, timeMs: 0 }];
    return lines;
  }

  /** Her hat için en derin bilgi; ana hat, motorun bildirdiği en iyi hamleyle tutarlı olmalıdır. */
  private finalLines(best: Map<number, EngineInfo>, bestmove: string | null): EngineInfo[] {
    const lines = [...best.values()].sort((a, b) => a.multipv - b.multipv);
    if (!lines.length) return lines;
    // Ana hat: son tamamlanan derinliğin 1. hattı. Bestmove ile uyuşmazsa bestmove esastır.
    if (bestmove && lines[0].pv[0] !== bestmove) {
      const idx = lines.findIndex((l) => l.pv[0] === bestmove);
      if (idx > 0) {
        const [m] = lines.splice(idx, 1);
        lines.unshift(m);
      }
    }
    const seen = new Set<string>();
    return lines
      .filter((l) => l.pv[0] && !seen.has(l.pv[0]) && (seen.add(l.pv[0]), true))
      .map((l, i) => ({ ...l, multipv: i + 1 }));
  }

  stop(): void {
    this.seq++;
    this.backend.cancel();
  }

  dispose(): void {
    this.backend.dispose();
  }
}
