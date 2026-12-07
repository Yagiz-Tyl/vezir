// Oyuncunun ilerlemesi: botlara karşı sonuçlar, bulmaca ilerlemesi ve bunlardan açılan koleksiyon öğeleri.
// React'ten bağımsız saf kısım + ekranların paylaştığı depolar.
import { BOTS } from '../bots/roster.ts';
import { loadProgress, saveProgress, type PuzzleProgress } from '../puzzle/puzzles.ts';
import { createStore } from './store.ts';

export interface BotRecord {
  played: number;
  won: number;
  drawn: number;
  /** İlk galibiyetin günü (1970'ten beri gün; yoksa 0) */
  firstWin: number;
}

export interface BotProgress {
  records: Record<string, BotRecord>;
  /** Son seçilen bot */
  last: string;
}

export const DEFAULT_BOT_PROGRESS: BotProgress = { records: {}, last: 'yeniceri' };
const BOT_IDS = new Set(BOTS.map((b) => b.id));
const n = (v: unknown, max = 1e6) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, max) : 0);

export function sanitizeBotProgress(raw: unknown): BotProgress {
  const out: BotProgress = { records: {}, last: DEFAULT_BOT_PROGRESS.last };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.last === 'string' && BOT_IDS.has(r.last)) out.last = r.last;
  const recs = r.records;
  if (recs && typeof recs === 'object' && !Array.isArray(recs)) {
    for (const id of Object.keys(recs)) {
      if (!BOT_IDS.has(id)) continue;
      const x = (recs as Record<string, unknown>)[id];
      if (!x || typeof x !== 'object') continue;
      const o = x as Record<string, unknown>;
      const rec: BotRecord = { played: n(o.played), won: n(o.won), drawn: n(o.drawn), firstWin: n(o.firstWin) };
      rec.won = Math.min(rec.won, rec.played);
      rec.drawn = Math.min(rec.drawn, rec.played - rec.won);
      out.records[id] = rec;
    }
  }
  return out;
}

export type GameResult = 'win' | 'draw' | 'loss';

export function recordGame(p: BotProgress, botId: string, result: GameResult, day: number): BotProgress {
  const cur = p.records[botId] ?? { played: 0, won: 0, drawn: 0, firstWin: 0 };
  const next: BotRecord = {
    played: cur.played + 1,
    won: cur.won + (result === 'win' ? 1 : 0),
    drawn: cur.drawn + (result === 'draw' ? 1 : 0),
    firstWin: cur.firstWin || (result === 'win' ? day : 0),
  };
  return { ...p, records: { ...p.records, [botId]: next } };
}

export const isBeaten = (p: BotProgress, id: string): boolean => (p.records[id]?.won ?? 0) > 0;
export const beatenCount = (p: BotProgress): number => BOTS.filter((b) => isBeaten(p, b.id)).length;

/** Önerilen rakip: yenilmemiş en zayıf bot (hepsi yenildiyse en güçlüsü). */
export function nextChallenger(p: BotProgress): string {
  return (BOTS.find((b) => !isBeaten(p, b.id)) ?? BOTS[BOTS.length - 1]).id;
}

const BOT_KEY = 'vezir/botlar/v1';
function loadBots(): BotProgress {
  try {
    const t = globalThis.localStorage?.getItem(BOT_KEY);
    return sanitizeBotProgress(t ? JSON.parse(t) : null);
  } catch {
    return sanitizeBotProgress(null);
  }
}
function saveBots(p: BotProgress): void {
  try {
    globalThis.localStorage?.setItem(BOT_KEY, JSON.stringify(p));
  } catch {
    /* depolama kapalı olabilir */
  }
}

export const botStore = createStore<BotProgress>(loadBots, saveBots);
export const puzzleStore = createStore<PuzzleProgress>(loadProgress, saveProgress);
