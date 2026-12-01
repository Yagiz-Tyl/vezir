// Motor katmanının ortak türleri. Hem dahili motor hem Stockfish (UCI) bu arayüzü uygular.

/** Skor, hamle sırası olan tarafın açısındandır. `mate`: mata kalan hamle (negatif = mat yiyor). */
export interface Score {
  cp?: number;
  mate?: number;
}

export interface EngineInfo {
  id: number;
  depth: number;
  /** 1 tabanlı hat numarası */
  multipv: number;
  score: Score;
  /** UCI hamleleri */
  pv: string[];
  nodes: number;
  nps: number;
  timeMs: number;
}

export interface SearchRequest {
  id: number;
  fen: string;
  depth: number;
  movetimeMs: number;
  multipv: number;
  /** Oyunun başladığı FEN ve ondan sonra oynanan UCI hamleleri: tekrar / 50 hamle bilgisini motora taşır. */
  startFen?: string;
  moves?: string[];
  /** Kökte aranmayacak hamleler (UCI): alternatif hatları ana karardan ayrı hesaplamak için. */
  excludeRoot?: string[];
  /** Dahili motor: düğüm bütçesi (tekrarlanabilir karar). `movetimeMs` yalnızca güvenlik sınırı olur. */
  maxNodes?: number;
}

export interface SearchResult {
  /** Arama iptal edildiyse true; bu durumda bestmove güvenilmez. */
  cancelled: boolean;
  bestmove: string | null;
}

export type EngineKind = 'stockfish' | 'builtin';

export interface EngineBackend {
  readonly kind: EngineKind;
  readonly label: string;
  init(): Promise<void>;
  search(req: SearchRequest, onInfo: (info: EngineInfo) => void): Promise<SearchResult>;
  /** Çalışan aramayı hemen bırakır (sonuçlar artık yayınlanmaz). */
  cancel(): void;
  dispose(): void;
}

/** Skoru beyaz perspektifine çevirir (santipiyon; mat için ±(30000 - mat uzaklığı)). */
export function whiteCp(score: Score, whiteToMove: boolean): number {
  const stm = score.mate !== undefined
    ? Math.sign(score.mate) * (30000 - Math.min(Math.abs(score.mate), 1000))
    : (score.cp ?? 0);
  return whiteToMove ? stm : -stm;
}

/** Beyaz perspektifinden gösterim: "+0.35", "-1.20", "M3", "-M2". */
export function formatScore(score: Score, whiteToMove: boolean): string {
  if (score.mate !== undefined) {
    const m = whiteToMove ? score.mate : -score.mate;
    return `${m < 0 ? '-' : ''}M${Math.abs(m)}`;
  }
  const cp = whiteToMove ? (score.cp ?? 0) : -(score.cp ?? 0);
  const v = (cp / 100).toFixed(2);
  return cp > 0 ? `+${v}` : v;
}
