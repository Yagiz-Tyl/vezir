// Yeniden tasarlanan arayüzün metin sözleşmesi: açılış ekranı, bot kadrosu ve replikleri, hazine (taş/tahta setleri),
// bulmaca temaları, sıra göstergesi. Her dil bunu uygular.
import type { Archetype } from '../../bots/roster.ts';
import type { BoardTheme, PieceSet } from '../../ui/cosmetics.ts';

export const BOT_IDS = [
  'acemi', 'cariye', 'bostanci', 'yeniceri', 'katip', 'kalfa', 'sipahi', 'kadi', 'reis', 'aga', 'defterdar', 'pasa', 'vezir', 'valide', 'sultan',
] as const;
export type BotKey = (typeof BOT_IDS)[number];

/** Botun konuştuğu anlar */
export const LINE_EVENTS = ['start', 'takes', 'lost', 'check', 'ahead', 'behind', 'idle', 'won', 'defeated', 'draw'] as const;
export type LineEvent = (typeof LINE_EVENTS)[number];

export type TcGroup = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'untimed';

export interface ArenaMessages {
  back: string;
  home: {
    /** Ekran okuyucu için sayfa adı (görünmez) */
    aria: string;
    play: string;
    nextUp: string;
    playAgain: string;
    resume: string;
    puzzle: string;
    puzzleToday: string;
    puzzleDone: string;
    analysis: string;
    analysisSub: string;
    treasury: string;
    treasurySub: (open: number, total: number) => string;
    conquered: (n: number, total: number) => string;
  };
  bots: {
    pick: string;
    titles: Record<BotKey, string>;
    /** Görünen ad (unvan + ad, dile uygun sırayla) */
    names: Record<BotKey, string>;
    bios: Record<BotKey, string>;
    greet: Record<BotKey, string>;
    rating: (r: number) => string;
    beaten: string;
    record: (won: number, drawn: number, played: number) => string;
    rewards: string;
    playAs: string;
    timeTitle: string;
    tcGroups: Record<TcGroup, string>;
    challenge: (name: string) => string;
    newUnlock: string;
    firstWin: (name: string) => string;
    nextBot: (name: string) => string;
    drawOffer: string;
    drawDeclined: string;
    drawAgreed: string;
    lines: Record<Archetype, Record<LineEvent, string[]>>;
  };
  treasury: {
    title: string;
    intro: string;
    boards: string;
    pieces: string;
    selected: string;
    use: string;
    locked: string;
    boardNames: Record<BoardTheme, string>;
    pieceNames: Record<PieceSet, string>;
    taskBot: (name: string) => string;
    taskPuzzles: (n: number) => string;
    taskStreak: (n: number) => string;
    free: string;
  };
  puzzle: {
    title: string;
    themes: string;
    mixed: string;
    count: (n: number) => string;
    pickTheme: string;
    findWhite: string;
    findBlack: string;
    solution: string;
  };
  board: {
    white: string;
    black: string;
    toMove: string;
    analysisTitle: string;
    moves: string;
    tapTip: string;
  };
  learn: {
    tile: string;
    tileSub: string;
    title: string;
    intro: string;
    moves: Record<'p' | 'n' | 'b' | 'r' | 'q' | 'k', string>;
    rules: Record<'goal' | 'check' | 'castle' | 'promo' | 'ep', { t: string; d: string }>;
  };
  coach: {
    firstMove: string;
    more: string;
    less: string;
  };
}
