// Stockfish (WASM) adaptörü: nmrugg/stockfish.js gibi UCI'yi postMessage üzerinden konuşan
// bir Web Worker'ı yönetir. Komutlar seri bir durum makinesiyle gönderilir:
//   booting → idle → searching → stopping → idle
// `stop` asenkron olduğundan eski aramanın `bestmove`'u gelmeden yeni `position/go` gönderilmez.
// Motor makul sürede yanıt vermezse worker sonlandırılıp yeniden başlatılır.
import { parseBestMove, parseUciInfo } from './uci.ts';
import type { EngineBackend, EngineInfo, SearchRequest, SearchResult } from './types.ts';

interface Job {
  req: SearchRequest;
  onInfo: (info: EngineInfo) => void;
  resolve: (r: SearchResult) => void;
}

const STOP_TIMEOUT_MS = 500;
const INIT_TIMEOUT_MS = 20000;

export class UciBackend implements EngineBackend {
  readonly kind = 'stockfish' as const;
  private worker: Worker | null = null;
  private state: 'booting' | 'idle' | 'searching' | 'stopping' = 'idle';
  private current: Job | null = null;
  private queued: Job | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private waiters: Array<(line: string) => boolean> = [];
  private multipv = 0;
  private isDead = false;

  constructor(
    private readonly scriptUrl: string,
    readonly label: string,
  ) {}

  /** Yeniden başlatma da başarısız olduysa true: yöneticinin yedek motora geçmesi gerekir. */
  get dead(): boolean {
    return this.isDead;
  }

  async init(): Promise<void> {
    await this.boot();
    this.runQueued();
  }

  private spawn(): Worker {
    const w = new Worker(this.scriptUrl);
    w.onmessage = (e: MessageEvent) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data?.data ?? '');
      if (line) this.onLine(line);
    };
    return w;
  }

  private send(cmd: string): void {
    this.worker?.postMessage(cmd);
  }

  /** Verilen koşulu sağlayan ilk satırı bekler. */
  private waitFor(match: (line: string) => boolean, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Stockfish yanıt vermedi')), timeoutMs);
      this.waiters.push((line) => {
        if (!match(line)) return false;
        clearTimeout(timer);
        resolve();
        return true;
      });
    });
  }

  private async boot(): Promise<void> {
    this.worker?.terminate();
    this.waiters = [];
    // Açılış sürerken gelen aramalar sırada bekler; komutlar hazır olmadan motora gönderilmez.
    this.state = 'booting';
    this.multipv = 0;
    const w = (this.worker = this.spawn());
    // Betik yüklenemez ya da başlangıçta hata verirse 20 sn beklemeden hemen reddet.
    let fail: (e: Error) => void = () => {};
    const failed = new Promise<never>((_, reject) => {
      fail = reject;
    });
    w.onerror = () => fail(new Error('Stockfish çalışanı başlatılamadı'));
    const uciok = this.waitFor((l) => l.startsWith('uciok'), INIT_TIMEOUT_MS);
    this.send('uci');
    await Promise.race([uciok, failed]);
    this.send('setoption name Hash value 32');
    const ready = this.waitFor((l) => l.startsWith('readyok'), INIT_TIMEOUT_MS);
    this.send('isready');
    await Promise.race([ready, failed]);
    w.onerror = () => {};
    this.state = 'idle';
  }

  private onLine(line: string): void {
    for (let i = 0; i < this.waiters.length; i++) {
      if (this.waiters[i](line)) {
        this.waiters.splice(i, 1);
        break;
      }
    }
    const job = this.current;
    if (!job) return;

    if (line.startsWith('info')) {
      if (this.state !== 'searching') return;
      const info = parseUciInfo(line);
      if (info) job.onInfo({ ...info, id: job.req.id });
    } else if (line.startsWith('bestmove')) {
      if (this.stopTimer) clearTimeout(this.stopTimer);
      this.stopTimer = null;
      const cancelled = this.state === 'stopping';
      this.current = null;
      this.state = 'idle';
      job.resolve({ cancelled, bestmove: cancelled ? null : parseBestMove(line) });
      this.runQueued();
    }
  }

  search(req: SearchRequest, onInfo: (info: EngineInfo) => void): Promise<SearchResult> {
    return new Promise((resolve) => {
      if (this.isDead) {
        resolve({ cancelled: true, bestmove: null });
        return;
      }
      const job: Job = { req, onInfo, resolve };
      if (this.queued) this.queued.resolve({ cancelled: true, bestmove: null });
      this.queued = job;
      if (this.state === 'idle') this.runQueued();
      else this.requestStop();
    });
  }

  private requestStop(): void {
    if (this.state !== 'searching') return;
    this.state = 'stopping';
    this.send('stop');
    this.stopTimer = setTimeout(() => void this.hardReset(), STOP_TIMEOUT_MS);
  }

  private runQueued(): void {
    const job = this.queued;
    if (!job || this.state !== 'idle') return;
    this.queued = null;
    this.current = job;
    this.state = 'searching';
    if (this.multipv !== job.req.multipv) {
      this.send(`setoption name MultiPV value ${job.req.multipv}`);
      this.multipv = job.req.multipv;
    }
    this.send(
      job.req.startFen && job.req.moves?.length
        ? `position fen ${job.req.startFen} moves ${job.req.moves.join(' ')}`
        : `position fen ${job.req.fen}`,
    );
    this.send(`go depth ${job.req.depth} movetime ${job.req.movetimeMs}`);
  }

  /** Motor `stop`a yanıt vermedi: worker'ı yeniden başlat ve bekleyen işi çalıştır. */
  private async hardReset(): Promise<void> {
    const old = this.current;
    this.current = null;
    old?.resolve({ cancelled: true, bestmove: null });
    try {
      await this.boot();
    } catch {
      this.isDead = true;
      this.worker?.terminate();
      this.worker = null;
      this.queued?.resolve({ cancelled: true, bestmove: null });
      this.queued = null;
      return;
    }
    this.runQueued();
  }

  cancel(): void {
    if (this.queued) {
      this.queued.resolve({ cancelled: true, bestmove: null });
      this.queued = null;
    }
    this.requestStop();
  }

  dispose(): void {
    this.queued?.resolve({ cancelled: true, bestmove: null });
    this.current?.resolve({ cancelled: true, bestmove: null });
    this.queued = this.current = null;
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.worker?.terminate();
    this.worker = null;
  }
}
