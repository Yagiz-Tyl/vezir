// Bota karşı oyun, süre modları ve bulmaca ekranlarının metin sözleşmesi (her dil bunu uygular).
export type PlayLevel = 'kolay' | 'orta' | 'zor' | 'tam';
export type PuzzleLevelKey = 'kolay' | 'orta' | 'zor';

export interface PlayMessages {
  modes: { analysis: string; bot: string; puzzle: string };
  modesAria: string;

  // Bota karşı: kurulum
  setupTitle: string;
  color: string;
  colors: { w: string; b: string; r: string };
  level: string;
  levels: Record<PlayLevel, string>;
  levelNote: Record<PlayLevel, string>;
  time: string;
  untimed: string;
  timeNote: string;
  start: string;

  // Bota karşı: oyun
  you: string;
  botName: (level: string) => string;
  yourTurn: string;
  botThinking: string;
  waitingFirst: string;
  hint: string;
  hintMore: string;
  hintPiece: string;
  hintLoading: string;
  hintsUsed: (n: number) => string;
  takeback: string;
  resign: string;
  resignConfirm: string;
  newGame: string;
  analyze: string;
  result: { win: string; loss: string; draw: string };
  reason: {
    checkmate: string;
    timeout: string;
    timeoutDraw: string;
    resign: string;
    stalemate: string;
    repetition: string;
    insufficient: string;
    fifty: string;
  };

  // Bulmaca
  puzzleDaily: string;
  puzzleMore: string;
  puzzleLevel: string;
  puzzleLevels: Record<PuzzleLevelKey, string>;
  puzzleFind: (white: boolean) => string;
  puzzleGood: string;
  puzzleWrong: string;
  puzzleSolved: string;
  puzzleSolvedDaily: string;
  puzzleShown: string;
  puzzleShow: string;
  puzzleNext: string;
  puzzleRetry: string;
  puzzleLoading: string;
  puzzleLoadError: string;
  puzzleRating: (r: number) => string;
  streak: (n: number) => string;
  bestStreak: (n: number) => string;
  solvedCount: (n: number) => string;
  /** Lichess bulmaca temalarının adları (gösterilenler) */
  themes: Record<ThemeKey, string>;
}

export const THEME_KEYS = [
  'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'fork', 'pin', 'skewer', 'discoveredAttack', 'discoveredCheck',
  'doubleCheck', 'sacrifice', 'deflection', 'attraction', 'clearance', 'interference', 'intermezzo', 'capturingDefender',
  'hangingPiece', 'trappedPiece', 'xRayAttack', 'quietMove', 'defensiveMove', 'zugzwang', 'promotion', 'advancedPawn',
  'exposedKing', 'kingsideAttack', 'queensideAttack', 'backRankMate', 'smotheredMate', 'opening', 'middlegame', 'endgame',
  'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame',
] as const;
export type ThemeKey = (typeof THEME_KEYS)[number];
