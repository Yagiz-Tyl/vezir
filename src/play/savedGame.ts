// Süren bot oyununun kaydı: sayfa yenilenince ya da uygulama kapanıp açılınca oyun kaldığı yerden sürer.
import { parseUciMove } from '../chess/notation.ts';
import { BOTS } from '../bots/roster.ts';
import { Game } from '../state/game.ts';
import { TIME_CONTROLS } from './timeControl.ts';

const KEY = 'vezir/bot/oyun/v1';

export interface SavedBotGame {
  bot: string;
  /** İnsanın rengi (0 beyaz, 1 siyah) */
  human: 0 | 1;
  tc: string;
  startFen: string;
  moves: string[];
  /** Kalan süreler (ms), [beyaz, siyah] */
  left: [number, number];
  hintsUsed: number;
}

const BOT_IDS = new Set(BOTS.map((b) => b.id));
const TC_IDS = new Set(TIME_CONTROLS.map((t) => t.id));
const ms = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, 6 * 3600_000) : null);

/** Kaydı doğrular; oyun yeniden kurulamıyorsa null. */
export function parseSavedGame(raw: unknown): { saved: SavedBotGame; game: Game } | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.bot !== 'string' || !BOT_IDS.has(r.bot)) return null;
  if (r.human !== 0 && r.human !== 1) return null;
  if (typeof r.tc !== 'string' || !TC_IDS.has(r.tc)) return null;
  if (typeof r.startFen !== 'string' || !Array.isArray(r.moves) || r.moves.length > 1200) return null;
  const left = Array.isArray(r.left) ? [ms(r.left[0]), ms(r.left[1])] : [null, null];
  if (left[0] === null || left[1] === null) return null;
  const game = new Game();
  if (game.load(r.startFen)) return null;
  for (const u of r.moves) {
    if (typeof u !== 'string') return null;
    const m = parseUciMove(game.pos, u);
    if (m === null) return null;
    game.play(m);
  }
  if (game.status().kind !== 'ongoing') return null;
  const hintsUsed = typeof r.hintsUsed === 'number' && r.hintsUsed >= 0 ? Math.min(999, Math.floor(r.hintsUsed)) : 0;
  return {
    saved: { bot: r.bot, human: r.human, tc: r.tc, startFen: r.startFen, moves: r.moves as string[], left: [left[0], left[1]], hintsUsed },
    game,
  };
}

export function loadSavedGame(): { saved: SavedBotGame; game: Game } | null {
  try {
    const t = globalThis.localStorage?.getItem(KEY);
    return t ? parseSavedGame(JSON.parse(t)) : null;
  } catch {
    return null;
  }
}

export function hasSavedGame(): boolean {
  return loadSavedGame() !== null;
}

export function saveGame(g: SavedBotGame): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(g));
  } catch {
    /* depolama kapalı olabilir */
  }
}

export function clearSavedGame(): void {
  try {
    globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* yok say */
  }
}
