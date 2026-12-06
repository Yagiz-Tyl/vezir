import type { PlayMessages } from './types.ts';

/** Русские формы: 1 / 2–4 / 5+ (11–14 → 5+) */
function ru3(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  const w = m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  return `${n} ${w}`;
}

export const ru: PlayMessages = {
  modes: { analysis: 'Анализ', bot: 'С ботом', puzzle: 'Задачи' },
  modesAria: 'Режим',

  setupTitle: 'Игра с ботом',
  color: 'Твой цвет',
  colors: { w: 'Белые', b: 'Чёрные', r: 'Случайно' },
  level: 'Уровень бота',
  levels: { kolay: 'Лёгкий', orta: 'Средний', zor: 'Сложный', tam: 'Полная сила' },
  levelNote: {
    kolay: 'Для новичков: часто ошибается.',
    orta: 'Как клубный игрок: иногда ошибается.',
    zor: 'Сильный игрок: ошибается редко.',
    tam: 'Движок в полную силу, разумно расходует время.',
  },
  time: 'Контроль времени',
  untimed: 'Без часов',
  timeNote: 'Бот распределяет время по своим часам: быстро в пуле, глубже в длинных партиях.',
  start: 'Начать',

  you: 'Ты',
  botName: (level) => `Бот · ${level}`,
  yourTurn: 'Твой ход',
  botThinking: 'Бот думает…',
  waitingFirst: 'Часы запустятся после первого хода.',
  hint: 'Подсказка',
  hintMore: 'Показать ход',
  hintPiece: 'Этой фигурой есть хороший ход.',
  hintLoading: 'Готовлю подсказку…',
  hintsUsed: (n) => (n === 0 ? 'Без подсказок' : `Подсказок: ${n}`),
  takeback: 'Вернуть ход',
  resign: 'Сдаться',
  resignConfirm: 'Точно? Нажми ещё раз',
  newGame: 'Новая партия',
  analyze: 'Анализ партии',
  result: { win: 'Победа!', loss: 'Поражение', draw: 'Ничья' },
  reason: {
    checkmate: 'Мат.',
    timeout: 'Время вышло.',
    timeoutDraw: 'Время вышло, но соперник не может поставить мат.',
    resign: 'Сдача.',
    stalemate: 'Пат.',
    repetition: 'Троекратное повторение.',
    insufficient: 'Недостаточно материала.',
    fifty: 'Правило пятидесяти ходов.',
  },

  puzzleDaily: 'Задача дня',
  puzzleMore: 'Тренировка',
  puzzleLevel: 'Сложность',
  puzzleLevels: { kolay: 'Лёгкие', orta: 'Средние', zor: 'Сложные' },
  puzzleFind: (w) => `Ход ${w ? 'белых' : 'чёрных'}: найди лучший ход.`,
  puzzleGood: 'Верно! Продолжай.',
  puzzleWrong: 'Не то, попробуй ещё раз.',
  puzzleSolved: 'Решено!',
  puzzleSolvedDaily: 'Задача дня решена. Завтра будет новая.',
  puzzleShown: 'Решение показано.',
  puzzleShow: 'Решение',
  puzzleNext: 'Следующая задача',
  puzzleRetry: 'Заново',
  puzzleLoading: 'Загрузка задач…',
  puzzleLoadError: 'Не удалось загрузить задачи.',
  puzzleRating: (r) => `Рейтинг ${r}`,
  streak: (n) => (n === 0 ? 'Серии нет' : `Серия: ${ru3(n, 'день', 'дня', 'дней')}`),
  bestStreak: (n) => `Лучшая: ${n}`,
  solvedCount: (n) => `Решено: ${ru3(n, 'задача', 'задачи', 'задач')}`,
  themes: {
    mateIn1: 'Мат в 1 ход', mateIn2: 'Мат в 2 хода', mateIn3: 'Мат в 3 хода', mateIn4: 'Мат в 4 хода', mateIn5: 'Мат в 5+ ходов',
    fork: 'Вилка', pin: 'Связка', skewer: 'Сквозной удар', discoveredAttack: 'Вскрытое нападение', discoveredCheck: 'Вскрытый шах',
    doubleCheck: 'Двойной шах', sacrifice: 'Жертва', deflection: 'Отвлечение', attraction: 'Завлечение', clearance: 'Освобождение поля',
    interference: 'Перекрытие', intermezzo: 'Промежуточный ход', capturingDefender: 'Уничтожение защитника', hangingPiece: 'Незащищённая фигура',
    trappedPiece: 'Пойманная фигура', xRayAttack: 'Рентген', quietMove: 'Тихий ход', defensiveMove: 'Защитный ход',
    zugzwang: 'Цугцванг', promotion: 'Превращение', advancedPawn: 'Продвинутая пешка', exposedKing: 'Открытый король',
    kingsideAttack: 'Атака на королевском фланге', queensideAttack: 'Атака на ферзевом фланге', backRankMate: 'Мат по последней горизонтали',
    smotheredMate: 'Спёртый мат', opening: 'Дебют', middlegame: 'Миттельшпиль', endgame: 'Эндшпиль', pawnEndgame: 'Пешечный эндшпиль',
    rookEndgame: 'Ладейный эндшпиль', bishopEndgame: 'Слоновый эндшпиль', knightEndgame: 'Коневой эндшпиль', queenEndgame: 'Ферзевый эндшпиль',
  },
};
