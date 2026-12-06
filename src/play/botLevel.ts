// Bot seviyeleri: düğüm sınırı + çok hatlı aramadan kontrollü "insanca" hamle seçimi.
// Motorun kendisi değişmez; zayıf seviyeler yalnızca daha az düşünür ve bazen ikinci/üçüncü seçeneği oynar.
import type { EngineInfo } from '../engine/types.ts';

export type BotLevel = 'kolay' | 'orta' | 'zor' | 'tam';
export const BOT_LEVELS: readonly BotLevel[] = ['kolay', 'orta', 'zor', 'tam'];

export interface LevelSpec {
  /** Düğüm sınırı (0 = yalnız süre bütçesi) */
  nodes: number;
  /** Süresiz oyunda en çok düşünme (ms) */
  untimedMs: number;
  /** Kaç aday hat aranır */
  multipv: number;
  /** En iyiden bu kadar (cp) kötü adaylar oynanabilir */
  marginCp: number;
  /** Seçim yumuşaklığı: büyükse kötü adaylar daha sık seçilir */
  temperature: number;
  /** Ara sıra büyük hata: bu olasılıkla `blunderCp`'ye kadar kötü aday da seçilebilir */
  blunderChance: number;
  blunderCp: number;
  /** Tek hamlede/zorunlu matı görür mü? (en zayıf botlar bazen kaçırır) */
  seesMate?: boolean;
}

/** Seviye adı ya da doğrudan ayar (bot kadrosu kendi ayarlarını verir). */
export type LevelLike = BotLevel | LevelSpec;
const specOf = (l: LevelLike): LevelSpec => (typeof l === 'string' ? LEVELS[l] : l);

export const LEVELS: Record<BotLevel, LevelSpec> = {
  kolay: { nodes: 1_500, untimedMs: 1_500, multipv: 5, marginCp: 180, temperature: 90, blunderChance: 0.18, blunderCp: 450, seesMate: false },
  orta: { nodes: 12_000, untimedMs: 2_000, multipv: 4, marginCp: 70, temperature: 35, blunderChance: 0.05, blunderCp: 200 },
  zor: { nodes: 150_000, untimedMs: 3_000, multipv: 2, marginCp: 15, temperature: 8, blunderChance: 0, blunderCp: 0 },
  tam: { nodes: 0, untimedMs: 5_000, multipv: 1, marginCp: 0, temperature: 1, blunderChance: 0, blunderCp: 0 },
};

/** Skoru tek ölçeğe çevirir (hamle sırası olan taraf açısından; mat çok büyük sayı). */
export function lineValue(l: EngineInfo): number {
  const s = l.score;
  if (s.mate !== undefined) return s.mate > 0 ? 100_000 - s.mate : -100_000 - s.mate;
  return s.cp ?? 0;
}

/**
 * Aday hatlardan seviyeye göre bir hamle seçer. `rand` [0,1) üretir (testlerde sabitlenebilir).
 * Kurallar: mat eden hamle varsa ve seviye "kolay" değilse onu oynar; mat yiyen hat yalnızca başka seçenek yoksa seçilir.
 */
export function chooseMove(lines: EngineInfo[], level: LevelLike, rand: () => number = Math.random): string | null {
  const cands = lines.filter((l) => l.pv[0]);
  if (!cands.length) return null;
  const spec = specOf(level);
  const sorted = [...cands].sort((a, b) => lineValue(b) - lineValue(a));
  const best = sorted[0];
  if (spec.marginCp <= 0 || sorted.length === 1) return best.pv[0];
  const bestV = lineValue(best);
  if (best.score.mate !== undefined && best.score.mate > 0 && spec.seesMate !== false) return best.pv[0];
  const margin = rand() < spec.blunderChance ? spec.blunderCp : spec.marginCp;
  const pool = sorted.filter((l) => {
    const v = lineValue(l);
    if (l.score.mate !== undefined && l.score.mate < 0 && bestV > -50_000) return false; // mat yemeyi seçme
    return bestV - v <= margin;
  });
  if (pool.length <= 1) return best.pv[0];
  const w = pool.map((l) => Math.exp(-Math.min(bestV - lineValue(l), 2000) / spec.temperature));
  let r = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= w[i];
    if (r <= 0) return pool[i].pv[0];
  }
  return pool[pool.length - 1].pv[0];
}

/** Bu hamle için arama sınırları: süreli oyunda saat bütçesi, değilse seviyenin süresi; düğüm sınırı seviyeden. */
export function searchLimits(level: LevelLike, budgetMs: number | null): { movetimeMs: number; maxNodes?: number; multipv: number } {
  const spec = specOf(level);
  const movetimeMs = budgetMs ?? spec.untimedMs;
  return { movetimeMs, maxNodes: spec.nodes || undefined, multipv: spec.multipv };
}

/** Zayıf seviyeler anında oynamasın (insanca bekleme), ama süresinin küçük bir kısmından fazlasını da harcamasın. */
export function humanDelayMs(level: LevelLike, budgetMs: number | null, rand: () => number = Math.random): number {
  const spec = specOf(level);
  if (spec.marginCp <= 0 && !spec.nodes) return 0;
  const base = 350 + rand() * 650;
  return budgetMs === null ? base : Math.min(base, budgetMs * 0.5);
}
