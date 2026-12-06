// Çoklu dil: tüm dillerin uyması gereken mesaj sözleşmesi.
// Taş türleri sayıdır (1 piyon, 2 at, 3 fil, 4 kale, 5 vezir, 6 şah); her dil kendi dilbilgisine göre çekimler.

import type { PlayMessages } from './play/types.ts';
import type { ArenaMessages } from './arena/types.ts';

export type Lang = 'tr' | 'en' | 'de' | 'fr' | 'es' | 'it' | 'pt' | 'nl' | 'pl' | 'ru' | 'zh' | 'ja';

export interface UiMessages {
  // Üst çubuk ve genel
  toMove: (white: boolean) => string;
  editingBoard: string;
  gameOver: string;
  noEngine: string;
  enginePreparing: string;
  engineBuiltin: string;
  engineNoteSfFailed: string;
  engineNoteSfTimeout: string;
  settings: string;
  close: string;
  cancel: string;
  evaluation: string;
  chessboard: string;
  /** Büyük harfle başlayan taş adları (1..6) */
  pieces: Record<number, string>;
  /** "Beyaz vezir" gibi erişilebilirlik etiketi */
  pieceLabel: (white: boolean, type: number) => string;
  promotion: string;
  pawnRankError: string;
  askNoKey: string;
  askFailed: string;
  bookFallbackName: string;
  fenErrors: { format: string; kings: string; pawns: string; pieces: string; check: string };

  // Koç kartı
  mateTitle: string;
  mateText: (whiteWon: boolean) => string;
  stalemateTitle: string;
  stalemateText: string;
  drawTitle: string;
  drawRepetition: string;
  drawInsufficient: string;
  drawFifty: string;
  coachEyebrow: string;
  engineThinking: string;
  analysisDone: string;
  bookBadge: string;
  opening: string;
  explanationPending: string;
  alternative: string;
  mainLine: string;

  // Düzenleme paneli
  editTitle: string;
  editHint: string;
  whitePieces: string;
  blackPieces: string;
  eraser: string;
  clear: string;
  startPosition: string;
  sideToMove: string;
  castlingRights: string;
  castleWK: string;
  castleWQ: string;
  castleBK: string;
  castleBQ: string;
  analyzePosition: string;

  // Alt kontroller
  controls: string;
  undoAria: string;
  undo: string;
  flipAria: string;
  flip: string;
  askCoach: string;
  thinking: string;
  resetAria: string;
  reset: string;
  editAria: string;
  edit: string;

  // Ayarlar
  language: string;
  languageAuto: string;
  depthTitle: string;
  strengths: { fast: string; balanced: string; deep: string };
  depthNote: string;
  engineLine: (label: string, note: string) => string;
  engineFailed: (err: string) => string;
  boardTitle: string;
  boardTheme: string;
  themes: { arduvaz: string; ahsap: string; zumrut: string };
  tgArrows: string;
  tgBook: string;
  tgVariety: string;
  tgCoords: string;
  tgSound: string;
  tgHaptics: string;
  fenTitle: string;
  load: string;
  copy: string;
  copied: string;
  fenLoaded: string;
  copyFailed: string;
  aiTitle: string;
  aiIntro: string;
  apiKeyPlaceholder: string;
  apiKeyAria: string;
  rememberKey: string;
  deleteKey: string;
  keyPersistent: string;
  keySession: string;
  keyPrivacy: string;
  about: string;
}

export interface CoachPrinciples {
  mateSeq: string;
  freeCapture: string;
  goodTrade: string;
  tradeAhead: string;
  tradeBehind: string;
  sacrifice: string;
  threatWin: string;
  fork: string;
  pin: string;
  promote: string;
  castle: string;
  escape: string;
  check: string;
  center: string;
  developCenter: string;
  develop: string;
  openFile: string;
  passedPawn: string;
  kingActive: string;
  centralize: string;
  threat: string;
}

export interface CoachMessages {
  /** Cümleleri birleştiren ayraç (Çince/Japoncada boş). */
  joiner: string;
  mate: (san: string) => string;
  mateSeq: (san: string, n: number) => string;
  /** İki seçenek: korumasız taşı almak */
  freeCapture: (san: string, victim: number) => string[];
  goodTrade: (san: string, victim: number, mover: number) => string;
  equalTrade: (san: string, ahead: boolean) => string;
  sacrifice: (san: string, victim: number) => string;
  threatWin: (san: string, target: number) => string;
  /** second = null ise ikinci hedef şahtır */
  fork: (san: string, first: number, second: number | null) => string;
  pin: (san: string, pinned: number, behind: number) => string;
  promote: (san: string, to: number) => string;
  castle: (san: string) => string;
  escape: (san: string, piece: number) => string;
  check: (san: string) => string[];
  centerPawn: (san: string) => string;
  develop: (san: string, piece: number) => string[];
  openFile: (san: string) => string;
  passedPawn: (san: string) => string;
  kingActive: (san: string) => string;
  centralize: (san: string, piece: number) => string;
  threat: (san: string, target: number) => string;
  quiet: (san: string) => string;
  p: CoachPrinciples;
  oppMistake: (lastSan: string | null, strong: boolean) => string;
  eval: { mated: string; won: string; clear: string; slight: string; equal: string; slightBehind: string; hard: string; lost: string };
  book: (name: string) => string;

  // "AI Koça Sor" ayrıntılı açıklama
  expected: (line: string) => string;
  replyMate: (san: string) => string;
  replyCapture: (san: string, victim: number) => string;
  replyCheck: (san: string) => string;
  replyPlain: (san: string) => string;
  tipUndeveloped: (n: number) => string;
  tipCastle: string;
  tipOpening: string;
  tipMiddle: string;
  tipEnd: string;
  materialAhead: (n: number) => string;
  materialBehind: (n: number) => string;
  bookDetail: (name: string, eco: string, alts: string[]) => string;
  openingOver: (name: string) => string;
}

export interface Messages {
  ui: UiMessages;
  coach: CoachMessages;
}

/** Dil tablosu + bota karşı oyun ve bulmaca metinleri (`src/i18n/play/`). */
export interface AllMessages extends Messages {
  play: PlayMessages;
  arena: ArenaMessages;
}
