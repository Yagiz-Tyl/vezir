// Açılış kitabı verisi: ana açılışlar ve savunmalar, her iki renk için, SAN hatları.
// Ağırlık = bu hattın ne kadar sık/öğretici olduğu (1-5). Aynı konuma varan hatların ağırlıkları toplanır.
// Hamleler yalnızca ana hat teorisidir; motor bu konumlardan sonra kendi aramasına geçer.
// Her satır tests/book.test.ts ile doğrulanır (yasal mı, kitapta tutarlı mı).

export interface BookLine {
  /** Açılışın Türkçe adı (bu hat boyunca gösterilir; en derin eşleşen ad geçerli olur) */
  name: string;
  eco: string;
  weight: number;
  san: string;
}

const L = (eco: string, name: string, weight: number, san: string): BookLine => ({ eco, name, weight, san });

export const BOOK_LINES: BookLine[] = [
  // Genel (kısa) hatlar: ortak erken düğümlere doğru ad verir; ağırlıkları bilerek düşüktür.
  L('B00', 'Kral Piyonu Açılışı (1.e4)', 1, 'e4'),
  L('C20', 'Açık Oyun (1.e4 e5)', 1, 'e4 e5'),
  L('C40', 'Açık Oyun – 2.Nf3', 1, 'e4 e5 Nf3'),
  L('C44', 'Açık Oyun – 2...Nc6', 1, 'e4 e5 Nf3 Nc6'),
  L('A40', 'Vezir Piyonu Açılışı (1.d4)', 1, 'd4'),
  L('D00', 'Vezir Piyonu Oyunu (1...d5)', 1, 'd4 d5'),
  L('A45', 'Hint Düzeni (1.d4 Nf6)', 1, 'd4 Nf6'),
  L('A06', 'Réti / Zukertort Açılışı (1.Nf3)', 1, 'Nf3'),
  L('A02', 'Kenar Piyonu Açılışı (1.b3)', 1, 'b3'),
  // ───────────────────────── 1.e4 e5
  L('C60', 'İspanyol Açılışı (Ruy Lopez)', 4, 'e4 e5 Nf3 Nc6 Bb5'),
  L('C78', 'İspanyol Açılışı – Morphy Savunması', 3, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'),
  L('C84', 'İspanyol Açılışı – Kapalı Sistem', 4, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7'),
  L('C92', 'İspanyol Açılışı – Zaytsev Sistemi', 2, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7 d4 Re8'),
  L('C80', 'İspanyol Açılışı – Açık Sistem', 3, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6 Nbd2 Nc5 c3'),
  L('C65', 'İspanyol Açılışı – Berlin Savunması', 3, 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4'),
  L('C68', 'İspanyol Açılışı – Değiş Tokuş Varyantı', 2, 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1 Bg4'),
  L('C50', 'İtalyan Açılışı', 4, 'e4 e5 Nf3 Nc6 Bc4'),
  L('C53', 'İtalyan Açılışı – Giuoco Piano', 3, 'e4 e5 Nf3 Nc6 Bc4 Bc5'),
  L('C54', 'İtalyan Açılışı – Giuoco Pianissimo', 4, 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8'),
  L('C55', 'İki At Savunması', 3, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 Bd6'),
  L('C45', 'İskoç Açılışı', 3, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6'),
  L('C45', 'İskoç Açılışı – Fil Savunması', 2, 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7'),
  L('C42', 'Rus Savunması (Petrov)', 3, 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 c4 Nb4 Be2 O-O Nc3 Bf5'),
  L('C41', 'Philidor Savunması', 2, 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O Re1 c6 a4'),
  L('C48', 'Dört At Açılışı', 2, 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 Bg5 Bxc3 bxc3 Qe7 Re1 Nd8 d4 Ne6'),
  L('C26', 'Viyana Açılışı', 2, 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5'),

  // ───────────────────────── 1.e4 c5 (Sicilya)
  L('B20', 'Sicilya Savunması', 5, 'e4 c5'),
  L('B50', 'Sicilya – Açık Varyant', 4, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3'),
  L('B90', 'Sicilya – Najdorf, İngiliz Hücumu', 4, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5'),
  L('B96', 'Sicilya – Najdorf, Bg5 Varyantı', 3, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7'),
  L('B92', 'Sicilya – Najdorf, Be2 Varyantı', 3, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6 f4 Qc7'),
  L('B76', 'Sicilya – Yugoslav Ejderha', 3, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8 Bb3 Ne5'),
  L('B40', 'Sicilya – 2...e6 Varyantları', 3, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4'),
  L('B80', 'Sicilya – Scheveningen', 3, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Be2 Be7 O-O O-O f4 Nc6 Be3 Bd7 Qe1 Nxd4 Bxd4 Bc6'),
  L('B66', 'Sicilya – Richter-Rauzer', 3, 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 a6 O-O-O Bd7 f4 b5'),
  L('B30', 'Sicilya – 2...Nc6 Varyantları', 3, 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4'),
  L('B33', 'Sicilya – Sveshnikov', 3, 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Nd5 Be7 Bxf6 Bxf6 c3 O-O'),
  L('B46', 'Sicilya – Taimanov', 2, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Bb4'),
  L('B41', 'Sicilya – Kan', 2, 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Bc5 Nb3 Ba7 Qe2 Nc6'),
  L('B22', 'Sicilya – Alapin Varyantı', 3, 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7'),
  L('B25', 'Sicilya – Kapalı Sistem', 2, 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3 e6'),
  L('B21', 'Sicilya – Smith-Morra Gambiti', 2, 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O Nf6 Qe2 Be7 Rd1 e5'),

  // ───────────────────────── 1.e4 diğer savunmalar
  L('C11', 'Fransız Savunması', 4, 'e4 e6 d4 d5'),
  L('C10', 'Fransız – 3.Nc3 Varyantları', 3, 'e4 e6 d4 d5 Nc3'),
  L('C18', 'Fransız – Winawer', 3, 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4'),
  L('C11', 'Fransız – Klasik Varyant', 3, 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 O-O Nf3 c5 Qd2 Nc6'),
  L('C05', 'Fransız – Tarrasch', 3, 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6'),
  L('C02', 'Fransız – İlerleme Varyantı', 3, 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be2 cxd4 cxd4 Nge7 Nc3 Nf5'),
  L('C01', 'Fransız – Değiş Tokuş', 1, 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4'),
  L('B10', 'Caro-Kann Savunması', 4, 'e4 c6 d4 d5'),
  L('B18', 'Caro-Kann – Klasik Varyant', 4, 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6 Bf4 Ngf6 O-O-O Be7'),
  L('B12', 'Caro-Kann – İlerleme Varyantı', 3, 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Qb6'),
  L('B13', 'Caro-Kann – Panov Saldırısı', 2, 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O O-O'),
  L('B01', 'İskandinav Savunması', 2, 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5'),
  L('B07', 'Pirc Savunması', 2, 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 a4 Nbd7'),
  L('B02', 'Alekhine Savunması', 1, 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7 h3 Bh5 c4 Nb6'),

  // ───────────────────────── 1.d4 d5
  L('D06', 'Vezir Gambiti', 5, 'd4 d5 c4'),
  L('D30', 'Vezir Gambiti Reddedilmiş', 4, 'd4 d5 c4 e6 Nc3 Nf6'),
  L('D63', 'Vezir Gambiti Reddedilmiş – Ortodoks', 4, 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7 O-O Nxc3 Rxc3 e5'),
  L('D35', 'Vezir Gambiti Reddedilmiş – Değiş Tokuş', 2, 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 Nbd7 Qc2 O-O Nge2 Re8 O-O Nf8'),
  L('D32', 'Vezir Gambiti Reddedilmiş – Tarrasch', 2, 'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O Bg5 cxd4 Nxd4 h6 Be3 Re8'),
  L('D27', 'Vezir Gambiti Kabul Edilmiş', 3, 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Qe2 b5 Bb3 Bb7'),
  L('D17', 'Slav Savunması', 4, 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O Nbd7 Qe2 Bg6 e4 O-O'),
  L('D47', 'Yarı-Slav – Meran Varyantı', 3, 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 a6 e4 c5 e5 cxd4 Nxb5 axb5 exf6 gxf6'),
  L('D00', 'Londra Sistemi', 3, 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 Qe7'),
  L('D05', 'Colle Sistemi', 2, 'd4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O dxc5 Bxc5 e4'),

  // ───────────────────────── 1.d4 Nf6
  L('E00', 'Hint Savunmaları', 5, 'd4 Nf6 c4'),
  L('E20', 'Nimzo-Hint Savunması', 4, 'd4 Nf6 c4 e6 Nc3 Bb4'),
  L('E32', 'Nimzo-Hint Savunması – Klasik', 4, 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6 Bg5 Bb7 e3 d6 f3 Nbd7 Ne2 Qe8'),
  L('E41', 'Nimzo-Hint Savunması – Rubinstein', 4, 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7'),
  L('E12', 'Vezir Hint Savunması', 3, 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4 Qc2 Nxc3 Qxc3 c5'),
  L('E04', 'Katalan Açılışı', 3, 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7 Bd2 Nbd7'),
  L('E60', 'Kral Hint / Grünfeld Düzeni', 4, 'd4 Nf6 c4 g6 Nc3'),
  L('E92', 'Kral Hint Savunması – Klasik', 4, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Be3 f5 f3 f4 Bf2 g5'),
  L('E81', 'Kral Hint Savunması – Sämisch', 2, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5 Qd2 f5 O-O-O Na6'),
  L('D85', 'Grünfeld Savunması – Değiş Tokuş', 3, 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Rb1 O-O Be2 cxd4 cxd4 Qa5+ Bd2 Qxa2 O-O Bg4'),
  L('A70', 'Benoni Savunması', 2, 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O Re8 Nd2 Na6'),
  L('A80', 'Hollanda Savunması', 2, 'd4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6 Nc3 Qe8'),
  L('A45', 'Londra Sistemi – Hint Savunmalarına Karşı', 2, 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O h3 d6 Be2 Nbd7 O-O'),

  // ───────────────────────── 1.c4 / 1.Nf3 / 1.b3
  L('A10', 'İngiliz Açılışı', 4, 'c4'),
  L('A29', 'İngiliz Açılışı – Ters Sicilya', 3, 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O'),
  L('A34', 'İngiliz Açılışı – Simetrik', 2, 'c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O d4 cxd4 Nxd4 Nxd4 Qxd4 d6 Bg5 Be6'),
  L('A13', 'İngiliz Açılışı – Fransız Düzeni', 2, 'c4 e6 Nc3 d5 d4 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7 Nf3 c6 Qc2 Re8'),
  L('A04', 'Réti Açılışı', 3, 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6'),
  L('A09', 'Réti Açılışı – Katalan Düzeni', 2, 'Nf3 Nf6 c4 e6 g3 d5 Bg2 Be7 O-O O-O d4 dxc4 Qc2 a6 Qxc4 b5'),
  L('A01', 'Larsen Açılışı', 1, 'b3 e5 Bb2 Nc6 e3 Nf6 Bb5 Bd6 Nf3 Qe7 O-O O-O'),
];
