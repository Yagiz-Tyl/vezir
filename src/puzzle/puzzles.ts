// Günlük bulmaca ve alıştırma: veri ayrıştırma, seviye, günün seçimi, hamle kontrolü, seri (React'ten bağımsız).
// Veri: public/bulmaca/bulmacalar.txt (Lichess açık bulmaca veritabanından, CC0). Satır biçimi:
//   kimlik|FEN (çözenin sırası)|çözüm UCI hamleleri (boşlukla; çözen, rakip, çözen, ...)|puan|temalar
import { Position } from '../chess/position.ts';
import { parseUciMove } from '../chess/notation.ts';

export type PuzzleLevel = 'kolay' | 'orta' | 'zor';
export const PUZZLE_LEVELS: readonly PuzzleLevel[] = ['kolay', 'orta', 'zor'];

export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
}

/** Seviye sınırları (Lichess bulmaca puanı): Kolay < 1300 ≤ Orta < 1900 ≤ Zor. */
export function levelOf(rating: number): PuzzleLevel {
  return rating < 1300 ? 'kolay' : rating < 1900 ? 'orta' : 'zor';
}

export function parsePuzzles(text: string): Puzzle[] {
  const out: Puzzle[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [id, fen, moves, rating, themes] = line.split('|');
    if (!id || !fen || !moves) continue;
    out.push({ id, fen, moves: moves.split(' ').filter(Boolean), rating: Number(rating) || 1500, themes: themes ? themes.split(' ').filter(Boolean) : [] });
  }
  return out;
}

export function groupByLevel(list: Puzzle[]): Record<PuzzleLevel, Puzzle[]> {
  const g: Record<PuzzleLevel, Puzzle[]> = { kolay: [], orta: [], zor: [] };
  for (const p of list) g[levelOf(p.rating)].push(p);
  return g;
}

/** Yerel takvim günü (1970'ten beri gün sayısı): gün değişimi kullanıcının saatine göre olur. */
export function dayNumber(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

const LEVEL_SALT: Record<PuzzleLevel, number> = { kolay: 11, orta: 503, zor: 1709 };

/**
 * Günün bulmacası: aynı gün aynı seviyede herkese aynı bulmaca. Ardışık günler listeyi tekrarsız dolaşır
 * (adım asal ve liste boyundan küçük → tam devir).
 */
export function dailyIndex(n: number, day: number, level: PuzzleLevel): number {
  if (n <= 0) return -1;
  const step = n % 7919 === 0 ? 7907 : 7919;
  return (((day * step + LEVEL_SALT[level]) % n) + n) % n;
}

export type MoveVerdict = 'correct' | 'solved' | 'wrong';

/**
 * Çözenin `step`. hamlesini (çözüm dizisinde çift sıra) kontrol eder. `pos`: hamleden önceki konum.
 * Beklenen hamle doğrudur; başka bir hamle ancak mat ediyorsa kabul edilir (bulmaca biter).
 */
export function checkMove(p: Puzzle, step: number, pos: Position, uci: string): MoveVerdict {
  const expected = p.moves[step];
  if (uci === expected) return step + 1 >= p.moves.length ? 'solved' : 'correct';
  const m = parseUciMove(pos, uci);
  if (m === null) return 'wrong';
  const after = pos.clone();
  if (!after.makeMove(m)) return 'wrong';
  const st = after.status();
  return st.kind === 'checkmate' ? 'solved' : 'wrong';
}

/** Çözümün tüm hamleleri FEN'den yasal mı? (veri doğrulaması) */
export function validPuzzle(p: Puzzle): boolean {
  const r = Position.parseFen(p.fen);
  if (!r.ok || !p.moves.length) return false;
  const pos = r.position;
  for (const u of p.moves) {
    const m = parseUciMove(pos, u);
    if (m === null || !pos.makeMove(m)) return false;
  }
  return true;
}

// ------------------------------------------------------------------ İlerleme (seri, çözülenler)
export interface PuzzleProgress {
  level: PuzzleLevel;
  /** Günlük bulmacanın çözüldüğü günler (en yeni sonda, en çok 400) */
  dailyDays: number[];
  bestStreak: number;
  /** Alıştırmada çözülen bulmaca kimlikleri (en çok 3000) */
  solved: string[];
}

export const DEFAULT_PROGRESS: PuzzleProgress = { level: 'orta', dailyDays: [], bestStreak: 0, solved: [] };
const ID_RE = /^[A-Za-z0-9]{1,12}$/;

export function sanitizeProgress(raw: unknown): PuzzleProgress {
  const out: PuzzleProgress = { ...DEFAULT_PROGRESS, dailyDays: [], solved: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.level === 'string' && (PUZZLE_LEVELS as readonly string[]).includes(r.level)) out.level = r.level as PuzzleLevel;
  if (Array.isArray(r.dailyDays)) out.dailyDays = [...new Set(r.dailyDays.filter((d): d is number => Number.isInteger(d) && d > 0))].sort((a, b) => a - b).slice(-400);
  if (Number.isInteger(r.bestStreak) && (r.bestStreak as number) >= 0) out.bestStreak = Math.min(r.bestStreak as number, 100_000);
  if (Array.isArray(r.solved)) out.solved = [...new Set(r.solved.filter((s): s is string => typeof s === 'string' && ID_RE.test(s)))].slice(-3000);
  return out;
}

/** Bugünkü seri: bugün çözüldüyse bugünden, değilse dünden geriye kesintisiz günler. */
export function streakOf(days: number[], today: number): number {
  const set = new Set(days);
  let d = set.has(today) ? today : today - 1;
  let n = 0;
  while (set.has(d)) {
    n++;
    d--;
  }
  return n;
}

export function recordDaily(p: PuzzleProgress, today: number): PuzzleProgress {
  if (p.dailyDays.includes(today)) return p;
  const dailyDays = [...p.dailyDays, today].slice(-400);
  return { ...p, dailyDays, bestStreak: Math.max(p.bestStreak, streakOf(dailyDays, today)) };
}

export function recordSolved(p: PuzzleProgress, id: string): PuzzleProgress {
  if (p.solved.includes(id)) return p;
  return { ...p, solved: [...p.solved, id].slice(-3000) };
}

/** Alıştırma: seviyede henüz çözülmemiş bulmacalardan rastgele biri (hepsi çözüldüyse herhangi biri). */
export function nextPractice(list: Puzzle[], solved: string[], exclude: string[], rand: () => number = Math.random): Puzzle | null {
  if (!list.length) return null;
  const done = new Set([...solved, ...exclude]);
  const open = list.filter((p) => !done.has(p.id));
  const pool = open.length ? open : list.filter((p) => !exclude.includes(p.id));
  const src = pool.length ? pool : list;
  return src[Math.floor(rand() * src.length) % src.length];
}

const KEY = 'vezir/bulmaca/v1';
export function loadProgress(): PuzzleProgress {
  try {
    const t = globalThis.localStorage?.getItem(KEY);
    return sanitizeProgress(t ? JSON.parse(t) : null);
  } catch {
    return sanitizeProgress(null);
  }
}
export function saveProgress(p: PuzzleProgress): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* depolama kapalı olabilir */
  }
}
