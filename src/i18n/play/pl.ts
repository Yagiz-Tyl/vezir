import type { PlayMessages } from './types.ts';

/** Polska odmiana liczebników: 1 / 2–4 / 5+ (12–14 → 5+) */
function pl3(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  const w = n === 1 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  return `${n} ${w}`;
}

export const pl: PlayMessages = {
  modes: { analysis: 'Analiza', bot: 'Z botem', puzzle: 'Zadania' },
  modesAria: 'Tryb',

  setupTitle: 'Graj z botem',
  color: 'Twój kolor',
  colors: { w: 'Białe', b: 'Czarne', r: 'Losowo' },
  level: 'Poziom bota',
  levels: { kolay: 'Łatwy', orta: 'Średni', zor: 'Trudny', tam: 'Pełna siła' },
  levelNote: {
    kolay: 'Dla początkujących: często się myli.',
    orta: 'Jak gracz klubowy: czasem się myli.',
    zor: 'Silny gracz: rzadko się myli.',
    tam: 'Silnik w pełnej sile, mądrze gospodaruje czasem.',
  },
  time: 'Tempo',
  untimed: 'Bez zegara',
  timeNote: 'Bot dopasowuje czas namysłu do własnego zegara: szybko w bullecie, głębiej w dłuższych partiach.',
  start: 'Start',

  you: 'Ty',
  botName: (level) => `Bot · ${level}`,
  yourTurn: 'Twój ruch',
  botThinking: 'Bot myśli…',
  waitingFirst: 'Zegar rusza po pierwszym ruchu.',
  hint: 'Podpowiedź',
  hintMore: 'Pokaż ruch',
  hintPiece: 'Tą bierką jest dobry ruch.',
  hintLoading: 'Przygotowuję podpowiedź…',
  hintsUsed: (n) => (n === 0 ? 'Bez podpowiedzi' : `Podpowiedzi: ${n}`),
  takeback: 'Cofnij',
  resign: 'Poddaj się',
  resignConfirm: 'Na pewno? Dotknij ponownie',
  newGame: 'Nowa partia',
  analyze: 'Analizuj',
  result: { win: 'Wygrana!', loss: 'Przegrana', draw: 'Remis' },
  reason: {
    checkmate: 'Szach mat.',
    timeout: 'Koniec czasu.',
    timeoutDraw: 'Koniec czasu, ale przeciwnik nie może dać mata.',
    resign: 'Poddanie.',
    stalemate: 'Pat.',
    repetition: 'Trzykrotne powtórzenie.',
    insufficient: 'Niewystarczający materiał.',
    fifty: 'Zasada pięćdziesięciu ruchów.',
  },

  puzzleDaily: 'Zadanie dnia',
  puzzleMore: 'Trening',
  puzzleLevel: 'Trudność',
  puzzleLevels: { kolay: 'Łatwe', orta: 'Średnie', zor: 'Trudne' },
  puzzleFind: (w) => `Ruch ${w ? 'białych' : 'czarnych'}: znajdź najlepszy ruch.`,
  puzzleGood: 'Dobrze! Graj dalej.',
  puzzleWrong: 'To nie to, spróbuj jeszcze raz.',
  puzzleSolved: 'Rozwiązane!',
  puzzleSolvedDaily: 'Zadanie dnia rozwiązane. Jutro pojawi się nowe.',
  puzzleShown: 'Pokazano rozwiązanie.',
  puzzleShow: 'Rozwiązanie',
  puzzleNext: 'Następne zadanie',
  puzzleRetry: 'Od nowa',
  puzzleLoading: 'Wczytywanie zadań…',
  puzzleLoadError: 'Nie udało się wczytać zadań.',
  puzzleRating: (r) => `Ranking ${r}`,
  streak: (n) => (n === 0 ? 'Brak serii' : `Seria: ${pl3(n, 'dzień', 'dni', 'dni')}`),
  bestStreak: (n) => `Najlepsza: ${n}`,
  solvedCount: (n) => `Rozwiązane: ${pl3(n, 'zadanie', 'zadania', 'zadań')}`,
  themes: {
    mateIn1: 'Mat w 1', mateIn2: 'Mat w 2', mateIn3: 'Mat w 3', mateIn4: 'Mat w 4', mateIn5: 'Mat w 5+',
    fork: 'Widełki', pin: 'Związanie', skewer: 'Rożen', discoveredAttack: 'Odsłonięty atak', discoveredCheck: 'Odsłonięty szach',
    doubleCheck: 'Podwójny szach', sacrifice: 'Poświęcenie', deflection: 'Odciągnięcie', attraction: 'Przyciągnięcie', clearance: 'Oczyszczenie',
    interference: 'Przesłonięcie', intermezzo: 'Ruch pośredni', capturingDefender: 'Zbicie obrońcy', hangingPiece: 'Wisząca bierka',
    trappedPiece: 'Uwięziona bierka', xRayAttack: 'Atak rentgenowski', quietMove: 'Cichy ruch', defensiveMove: 'Ruch obronny',
    zugzwang: 'Zugzwang', promotion: 'Promocja', advancedPawn: 'Zaawansowany pion', exposedKing: 'Odsłonięty król',
    kingsideAttack: 'Atak na skrzydle królewskim', queensideAttack: 'Atak na skrzydle hetmańskim', backRankMate: 'Mat na ostatniej linii',
    smotheredMate: 'Mat zduszony', opening: 'Debiut', middlegame: 'Gra środkowa', endgame: 'Końcówka', pawnEndgame: 'Końcówka pionowa',
    rookEndgame: 'Końcówka wieżowa', bishopEndgame: 'Końcówka gońcowa', knightEndgame: 'Końcówka skoczkowa', queenEndgame: 'Końcówka hetmańska',
  },
};
