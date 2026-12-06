// Tahta temaları ve taş setleri; bazıları görevlerle açılır (bot yenmek, bulmaca çözmek, seri).
import { BOTS } from '../bots/roster.ts';

export type BoardTheme = 'arduvaz' | 'ahsap' | 'zumrut' | 'cini' | 'kum' | 'lale' | 'mermer' | 'gece' | 'saray';
export type PieceSet = 'klasik' | 'kalem' | 'fildisi' | 'cini' | 'saray' | 'altin';
/** Taşların çizim biçimi: setler bunlardan birini kendi renkleriyle kullanır. */
export type PieceShape = 'klasik' | 'saray';

export type Unlock =
  | { kind: 'free' }
  | { kind: 'bot'; bot: string }
  | { kind: 'puzzles'; n: number }
  | { kind: 'streak'; n: number };

export interface BoardDef {
  id: BoardTheme;
  light: string;
  dark: string;
  unlock: Unlock;
}

export interface PieceDef {
  id: PieceSet;
  shape: PieceShape;
  unlock: Unlock;
}

const FREE: Unlock = { kind: 'free' };

export const BOARDS: readonly BoardDef[] = [
  { id: 'arduvaz', light: '#D9D4C7', dark: '#667589', unlock: FREE },
  { id: 'ahsap', light: '#EBD2A8', dark: '#A8734A', unlock: FREE },
  { id: 'zumrut', light: '#E8EFD8', dark: '#4F8F6B', unlock: FREE },
  { id: 'kum', light: '#F1E3C2', dark: '#C79B5E', unlock: { kind: 'bot', bot: 'bostanci' } },
  { id: 'cini', light: '#EEF3F0', dark: '#2F8F9D', unlock: { kind: 'puzzles', n: 10 } },
  { id: 'lale', light: '#F6E6DF', dark: '#C0607A', unlock: { kind: 'bot', bot: 'kalfa' } },
  { id: 'gece', light: '#C9D2E3', dark: '#2E3E66', unlock: { kind: 'streak', n: 3 } },
  { id: 'mermer', light: '#ECEBE7', dark: '#8E949C', unlock: { kind: 'bot', bot: 'kadi' } },
  { id: 'saray', light: '#F2DFB0', dark: '#8F2433', unlock: { kind: 'bot', bot: 'sultan' } },
];

export const PIECES: readonly PieceDef[] = [
  { id: 'klasik', shape: 'klasik', unlock: FREE },
  { id: 'kalem', shape: 'klasik', unlock: FREE },
  { id: 'fildisi', shape: 'klasik', unlock: { kind: 'bot', bot: 'yeniceri' } },
  { id: 'cini', shape: 'klasik', unlock: { kind: 'puzzles', n: 25 } },
  { id: 'saray', shape: 'saray', unlock: { kind: 'bot', bot: 'sipahi' } },
  { id: 'altin', shape: 'saray', unlock: { kind: 'bot', bot: 'valide' } },
];

export interface UnlockContext {
  beaten: ReadonlySet<string>;
  solved: number;
  bestStreak: number;
}

export function isUnlocked(u: Unlock, ctx: UnlockContext): boolean {
  switch (u.kind) {
    case 'free':
      return true;
    case 'bot':
      return ctx.beaten.has(u.bot);
    case 'puzzles':
      return ctx.solved >= u.n;
    case 'streak':
      return ctx.bestStreak >= u.n;
  }
}

/** Görevin ilerlemesi (0..1): kilitli öğelerde çubuk olarak gösterilir. */
export function unlockProgress(u: Unlock, ctx: UnlockContext): number {
  switch (u.kind) {
    case 'free':
      return 1;
    case 'bot':
      return ctx.beaten.has(u.bot) ? 1 : 0;
    case 'puzzles':
      return Math.min(1, ctx.solved / u.n);
    case 'streak':
      return Math.min(1, ctx.bestStreak / u.n);
  }
}

export const boardDef = (id: string): BoardDef => BOARDS.find((b) => b.id === id) ?? BOARDS[0];
export const pieceDef = (id: string): PieceDef => PIECES.find((p) => p.id === id) ?? PIECES[0];
export const isBoardTheme = (v: unknown): v is BoardTheme => typeof v === 'string' && BOARDS.some((b) => b.id === v);
export const isPieceSet = (v: unknown): v is PieceSet => typeof v === 'string' && PIECES.some((p) => p.id === v);

/** Bu bot yenilince açılan öğeler (sonuç ekranında "Yeni açıldı" için). */
export function rewardsOfBot(botId: string): { boards: BoardDef[]; pieces: PieceDef[] } {
  return {
    boards: BOARDS.filter((b) => b.unlock.kind === 'bot' && b.unlock.bot === botId),
    pieces: PIECES.filter((p) => p.unlock.kind === 'bot' && p.unlock.bot === botId),
  };
}

// Kadrodaki her ödül botunun gerçekten var olduğunu derleme anında kontrol etmek zor; testte denetlenir.
export const REWARD_BOTS = new Set([...BOARDS, ...PIECES].flatMap((x) => (x.unlock.kind === 'bot' ? [x.unlock.bot] : [])));
export const ALL_BOT_IDS = new Set(BOTS.map((b) => b.id));
