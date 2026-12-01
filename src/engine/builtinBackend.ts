// Dahili motorun ana iş parçacığı tarafı. İki worker tutar: biri çalışır, diğeri hazır bekler.
// Çalışan arama iptal edilince worker sonlandırılır ve yedek anında devreye girer; böylece
// kullanıcı taş oynattığı anda yeni analiz bekleme olmadan başlar.
import type { EngineBackend, EngineInfo, SearchRequest, SearchResult } from './types.ts';

interface Pending {
  id: number;
  onInfo: (info: EngineInfo) => void;
  resolve: (r: SearchResult) => void;
}

export class BuiltinBackend implements EngineBackend {
  readonly kind = 'builtin' as const;
  readonly label = 'Dahili motor';

  private active: Worker | null = null;
  private spare: Worker | null = null;
  private pending: Pending | null = null;
  private disposed = false;

  constructor(private readonly workerUrl: string) {}

  async init(): Promise<void> {
    this.active = this.spawn();
    await this.whenReady(this.active);
    this.spare = this.spawn();
  }

  private spawn(): Worker {
    const w = new Worker(this.workerUrl);
    w.onmessage = (e: MessageEvent) => this.handle(w, e.data);
    w.onerror = () => {
      if (w === this.active && this.pending) {
        const p = this.pending;
        this.pending = null;
        p.resolve({ cancelled: true, bestmove: null });
      }
    };
    return w;
  }

  private whenReady(w: Worker): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Dahili motor başlatılamadı')), 8000);
      const prev = w.onmessage;
      w.onmessage = (e: MessageEvent) => {
        if (e.data?.type === 'ready') {
          clearTimeout(timer);
          w.onmessage = prev;
          resolve();
        }
      };
      w.onerror = (err) => {
        clearTimeout(timer);
        reject(new Error(err.message || 'Worker hatası'));
      };
    });
  }

  private handle(w: Worker, data: { type: string; id: number; line?: Omit<EngineInfo, 'id'>; move?: string | null }) {
    if (w !== this.active || !this.pending || data.id !== this.pending.id) return;
    if (data.type === 'info' && data.line) {
      this.pending.onInfo({ ...data.line, id: data.id });
    } else if (data.type === 'bestmove' || data.type === 'error') {
      const p = this.pending;
      this.pending = null;
      p.resolve({ cancelled: data.type === 'error', bestmove: data.move ?? null });
    }
  }

  search(req: SearchRequest, onInfo: (info: EngineInfo) => void): Promise<SearchResult> {
    if (this.disposed || !this.active) return Promise.resolve({ cancelled: true, bestmove: null });
    if (this.pending) this.cancel();
    return new Promise((resolve) => {
      this.pending = { id: req.id, onInfo, resolve };
      this.active!.postMessage({
        type: 'go',
        id: req.id,
        fen: req.fen,
        depth: req.depth,
        movetimeMs: req.movetimeMs,
        multipv: req.multipv,
        startFen: req.startFen,
        moves: req.moves,
        excludeRoot: req.excludeRoot,
        maxNodes: req.maxNodes,
      });
    });
  }

  cancel(): void {
    if (!this.pending) return;
    const p = this.pending;
    this.pending = null;
    p.resolve({ cancelled: true, bestmove: null });
    this.active?.terminate();
    this.active = this.spare ?? this.spawn();
    this.spare = this.disposed ? null : this.spawn();
  }

  dispose(): void {
    this.disposed = true;
    this.pending?.resolve({ cancelled: true, bestmove: null });
    this.pending = null;
    this.active?.terminate();
    this.spare?.terminate();
    this.active = this.spare = null;
  }
}
