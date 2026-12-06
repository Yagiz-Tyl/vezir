// Bota karşı oyun, süre modları ve bulmaca ekranlarının metinleri.
// Hepsi tek yerde: çoklu dil (i18n) geldiğinde bu dosya doğrudan çeviri anahtarlarına taşınır.
export const TX = {
  modes: { analysis: 'Analiz', bot: 'Bota karşı', puzzle: 'Bulmaca' },
  modesAria: 'Mod seçimi',
  settings: 'Ayarlar',
  brand: 'Vezir',

  // --- Bota karşı: kurulum ---
  newGame: 'Yeni oyun',
  setupTitle: 'Bota karşı oyna',
  color: 'Rengin',
  colors: { w: 'Beyaz', b: 'Siyah', r: 'Rastgele' },
  level: 'Bot seviyesi',
  levels: { kolay: 'Kolay', orta: 'Orta', zor: 'Zor', tam: 'Tam güç' },
  levelNote: {
    kolay: 'Yeni başlayanlar için: sık sık hata yapar.',
    orta: 'Kulüp oyuncusu gibi: arada bir hata yapar.',
    zor: 'Güçlü oyuncu: hatası nadirdir.',
    tam: 'Motorun tam gücü: saatini akıllıca kullanır.',
  },
  time: 'Süre',
  untimed: 'Süresiz',
  timeNote: 'Bot düşünme süresini kendi saatine göre ayarlar: bullet’ta hızlı, uzun oyunda derin düşünür.',
  start: 'Başla',
  cancel: 'Vazgeç',

  // --- Bota karşı: oyun ---
  you: 'Sen',
  bot: (level: string) => `Bot · ${level}`,
  yourTurn: 'Sıra sende',
  botThinking: 'Bot düşünüyor…',
  waitingFirst: 'Saat ilk hamleden sonra başlar.',
  hint: 'İpucu',
  hintMore: 'Hamleyi göster',
  hintPiece: 'Bu taşla oynanacak iyi bir hamle var.',
  hintLoading: 'İpucu hazırlanıyor…',
  hintsUsed: (n: number) => (n === 0 ? 'İpucu kullanılmadı' : `${n} ipucu kullanıldı`),
  takeback: 'Geri al',
  resign: 'Teslim ol',
  resignConfirm: 'Emin misin? Tekrar bas',
  flip: 'Çevir',
  analyze: 'Analizde aç',

  // --- Sonuç ---
  result: {
    win: 'Kazandın!',
    loss: 'Kaybettin',
    draw: 'Berabere',
  },
  reason: {
    checkmate: 'Şah mat.',
    timeout: 'Süre bitti.',
    timeoutDraw: 'Süre bitti ama rakipte mat edecek taş yok.',
    resign: 'Teslim olundu.',
    stalemate: 'Pat.',
    repetition: 'Üç kez aynı konum.',
    insufficient: 'Mat edecek taş kalmadı.',
    fifty: 'Elli hamle kuralı.',
  },

  // --- Bulmaca ---
  puzzleDaily: 'Günün bulmacası',
  puzzleMore: 'Alıştırma',
  puzzleLevel: 'Zorluk',
  puzzleLevels: { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' },
  puzzleFind: (side: string) => `${side} oynar: en iyi hamleyi bul.`,
  puzzleGood: 'Doğru! Devam et.',
  puzzleWrong: 'Bu değil, tekrar dene.',
  puzzleSolved: 'Çözdün!',
  puzzleSolvedDaily: 'Günün bulmacası çözüldü. Yarın yenisi gelecek.',
  puzzleShown: 'Çözüm gösterildi.',
  puzzleShow: 'Çözümü göster',
  puzzleNext: 'Sıradaki bulmaca',
  puzzleRetry: 'Baştan dene',
  puzzleLoading: 'Bulmacalar yükleniyor…',
  puzzleLoadError: 'Bulmacalar yüklenemedi.',
  puzzleRating: (r: number) => `Puan ${r}`,
  streak: (n: number) => (n === 0 ? 'Seri yok' : `${n} günlük seri`),
  bestStreak: (n: number) => `En iyi: ${n}`,
  solvedCount: (n: number) => `${n} bulmaca çözüldü`,
  white: 'Beyaz',
  black: 'Siyah',
} as const;

/** Lichess bulmaca temalarının Türkçe adları (yalnız gösterilenler). */
export const THEME_TR: Record<string, string> = {
  mate: 'Mat', mateIn1: '1 hamlede mat', mateIn2: '2 hamlede mat', mateIn3: '3 hamlede mat', mateIn4: '4 hamlede mat', mateIn5: '5 hamlede mat',
  fork: 'Çatal', pin: 'Açmaz', skewer: 'Şiş', discoveredAttack: 'Açarak saldırı', discoveredCheck: 'Açarak şah', doubleCheck: 'Çifte şah',
  sacrifice: 'Fedakârlık', deflection: 'Saptırma', attraction: 'Çekme', clearance: 'Yol açma', interference: 'Araya girme',
  intermezzo: 'Ara hamle', capturingDefender: 'Savunucuyu alma', hangingPiece: 'Korumasız taş', trappedPiece: 'Kapana kısılan taş',
  xRayAttack: 'Röntgen saldırısı', quietMove: 'Sessiz hamle', defensiveMove: 'Savunma hamlesi', zugzwang: 'Zugzwang',
  promotion: 'Terfi', underPromotion: 'Eksik terfi', advancedPawn: 'İleri piyon', exposedKing: 'Açık şah',
  kingsideAttack: 'Şah kanadı saldırısı', queensideAttack: 'Vezir kanadı saldırısı', backRankMate: 'Son sıra matı',
  smotheredMate: 'Boğuk mat', attackingF2F7: 'f2/f7 saldırısı', enPassant: 'Geçerken alma', castling: 'Rok',
  opening: 'Açılış', middlegame: 'Oyun ortası', endgame: 'Oyun sonu', pawnEndgame: 'Piyon oyun sonu', rookEndgame: 'Kale oyun sonu',
  bishopEndgame: 'Fil oyun sonu', knightEndgame: 'At oyun sonu', queenEndgame: 'Vezir oyun sonu', queenRookEndgame: 'Vezir-kale oyun sonu',
};
