import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_LINES } from '../src/book/lines.ts';
import { explainDetailed, explainRuleBased, type CoachInput } from '../src/coach/ruleCoach.ts';
import { SYSTEM_PROMPT, systemPrompt } from '../src/coach/llmCoach.ts';
import { START_FEN } from '../src/chess/types.ts';
import { detectLang, LANGS, messages, openingName, resolveLang, type Lang } from '../src/i18n/index.ts';
import { OPENING_EN } from '../src/i18n/openings.ts';
import { THEME_KEYS } from '../src/i18n/play/types.ts';
import { sanitizeSettings } from '../src/state/settingsCore.ts';

const IDS = LANGS.map((l) => l.id);

// Mesaj fonksiyonları için örnek argümanlar (taş türleri 1..6; ikinci hedef null = şah)
const P = [1, 2, 3, 4, 5, 6];
const SAMPLE: Record<string, unknown[][]> = {
  toMove: [[true], [false]],
  mateText: [[true], [false]],
  pieceLabel: P.flatMap((t) => [[true, t], [false, t]]),
  engineLine: [['Vezir', ''], ['Stockfish', 'Not.']],
  engineFailed: [['Error']],
  mate: [['Qh4#']],
  mateSeq: [['Ra8+', 1], ['Ra8+', 3]],
  freeCapture: P.map((t) => ['Rxd5', t]),
  goodTrade: P.flatMap((v) => P.map((m) => ['Bxd5', v, m])),
  equalTrade: [['Nxd5', true], ['Nxd5', false]],
  sacrifice: P.map((t) => ['Bxh7+', t]),
  threatWin: P.map((t) => ['Nd5', t]),
  fork: P.flatMap((a) => [['Nc7+', a, null], ...P.map((b) => ['Nc7+', a, b])]),
  pin: P.flatMap((a) => [5, 6].map((b) => ['Bb5', a, b])),
  promote: [2, 3, 4, 5].map((t) => ['a8=Q', t]),
  castle: [['O-O']],
  escape: P.map((t) => ['Nf3', t]),
  check: [['Qh5+']],
  centerPawn: [['e4']],
  develop: P.map((t) => ['Nf3', t]),
  openFile: [['Rd1']],
  passedPawn: [['a5']],
  kingActive: [['Ke3']],
  centralize: P.map((t) => ['Nd4', t]),
  threat: P.map((t) => ['Bg5', t]),
  quiet: [['h3']],
  oppMistake: [['Qd5', true], ['Qd5', false], [null, true], [null, false]],
  book: [['Sicilian Defense']],
  expected: [['1. e4 e5 2. Nf3']],
  replyMate: [['Qxf7#']],
  replyCapture: P.map((t) => ['Nxe4', t]),
  replyCheck: [['Bb4+']],
  replyPlain: [['Nc6']],
  tipUndeveloped: [[2], [3], [4]],
  materialAhead: [[1], [2], [5], [12], [22]],
  materialBehind: [[1], [3], [9]],
  bookDetail: [['Sicilian Defense', 'B20', ['d4', 'c4']], ['Sicilian Defense', 'B20', []]],
  openingOver: [['Sicilian Defense']],
  // Yeni arayüz (arena)
  treasurySub: [[5, 15], [0, 15]],
  conquered: [[0, 15], [1, 15], [3, 15], [15, 15]],
  rating: [[1300]],
  record: [[0, 0, 1], [1, 1, 2], [3, 0, 5], [12, 2, 22]],
  challenge: [['X']],
  firstWin: [['X']],
  nextBot: [['X']],
  taskBot: [['X']],
  taskPuzzles: [[1], [3], [5], [22], [25]],
  taskStreak: [[1], [3], [5], [22]],
  count: [[1], [3], [5], [22], [25]],
  // Bota karşı oyun ve bulmaca
  botName: [['Easy']],
  hintsUsed: [[0], [1], [2], [5], [22]],
  puzzleFind: [[true], [false]],
  puzzleRating: [[1500]],
  streak: [[0], [1], [3], [12], [21]],
  bestStreak: [[7]],
  solvedCount: [[0], [1], [4], [25], [102]],
};

/** Bir değerin tüm yapraklarını (fonksiyonları örnek argümanlarla çağırarak) metin olarak toplar. */
function leaves(v: unknown, path: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') out.push([path, v]);
  else if (typeof v === 'function') {
    const key = path.split('.').pop()!;
    const samples = SAMPLE[key];
    assert.ok(samples, `örnek argüman yok: ${key}`);
    for (const args of samples) {
      const r = (v as (...a: unknown[]) => unknown)(...args);
      if (Array.isArray(r)) r.forEach((x, i) => leaves(x, `${path}()[${i}]`, out));
      else leaves(r, `${path}(${args.join(',')})`, out);
    }
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) leaves(x, `${path}.${k}`, out);
  }
}

function shape(v: unknown): unknown {
  if (typeof v === 'function') return 'fn';
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape((v as Record<string, unknown>)[k])]));
  return typeof v;
}

test('i18n: her dilin mesaj tablosu Türkçeyle aynı yapıda ve boş/bozuk metin yok', () => {
  const ref = shape(messages('tr'));
  for (const id of IDS) {
    const m = messages(id);
    assert.deepEqual(shape(m), ref, `${id} yapısı farklı`);
    const out: Array<[string, string]> = [];
    leaves(m, id, out);
    for (const [path, text] of out) {
      if (path.endsWith('.joiner')) continue;
      assert.ok(text.trim().length > 0, `${path} boş`);
      assert.doesNotMatch(text, /undefined|NaN|\[object|\$\{/, `${path}: ${text}`);
    }
    for (const t of [1, 2, 3, 4, 5, 6]) assert.ok(m.ui.pieces[t], `${id} taş adı ${t}`);
  }
});

test('i18n: oyun ve bulmaca metinlerinde Türkçe kalıntı yok, her temanın adı var', () => {
  for (const id of IDS.filter((x) => x !== 'tr')) {
    const out: Array<[string, string]> = [];
    leaves(messages(id).play, id, out);
    for (const [path, text] of out) assert.doesNotMatch(text, /[ığş]|Bulmaca|İpucu/, `${path}: ${text}`);
  }
  for (const id of IDS) for (const k of THEME_KEYS) assert.ok(messages(id).play.themes[k], `${id} tema ${k}`);
});

test('i18n: cihaz dili seçimi', () => {
  assert.equal(detectLang(['de-AT', 'en']), 'de');
  assert.equal(detectLang(['xx', 'pt-BR']), 'pt');
  assert.equal(detectLang(['zh-CN']), 'zh');
  assert.equal(detectLang(['ko-KR']), 'en', 'desteklenmeyen dil → İngilizce');
  assert.equal(detectLang([]), 'en');
  assert.equal(resolveLang('fr', ['tr']), 'fr');
  assert.equal(resolveLang('auto', ['tr-TR']), 'tr');
});

test('i18n: dil ayarı doğrulanır', () => {
  assert.equal(sanitizeSettings({}).lang, 'auto');
  assert.equal(sanitizeSettings({ lang: 'ja' }).lang, 'ja');
  assert.equal(sanitizeSettings({ lang: 'xx' }).lang, 'auto');
  assert.equal(sanitizeSettings({ lang: '__proto__' }).lang, 'auto');
  assert.equal(sanitizeSettings({ lang: 'toString' }).lang, 'auto');
});

test('i18n: kitaptaki her açılışın uluslararası adı var', () => {
  for (const l of BOOK_LINES) assert.ok(OPENING_EN[l.name], `çevirisi yok: ${l.name}`);
  assert.equal(openingName('Sicilya Savunması', 'tr'), 'Sicilya Savunması');
  assert.equal(openingName('Sicilya Savunması', 'de'), 'Sicilian Defense');
});

// Koçun tüm ana dallarını gezen konumlar
const CASES: Array<{ name: string; input: CoachInput }> = [
  { name: 'mat', input: { fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', bestUci: 'd8h4', pv: ['d8h4'], score: { mate: 1 } } },
  { name: 'mat dizisi', input: { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', bestUci: 'a1a8', pv: ['a1a8'], score: { mate: 3 } } },
  { name: 'bedava taş + rakip hatası', input: { fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', bestUci: 'd1d5', pv: ['d1d5'], score: { cp: 900 }, prev: { whiteCp: 20, lastMoveSan: 'Qd5' } } },
  { name: 'rok', input: { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', bestUci: 'e1g1', pv: ['e1g1', 'g8f6', 'd2d3'], score: { cp: 30 } } },
  { name: 'çatal', input: { fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', bestUci: 'd5c7', pv: ['d5c7', 'e8d7', 'c7a8'], score: { cp: 500 } } },
  { name: 'merkez piyonu', input: { fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], score: { cp: 30 } } },
  { name: 'gelişim', input: { fen: START_FEN, bestUci: 'g1f3', pv: ['g1f3'], score: { cp: 25 } } },
  { name: 'açmaz', input: { fen: '4k3/3n4/8/8/8/8/4B3/4K3 w - - 0 1', bestUci: 'e2b5', pv: ['e2b5'], score: { cp: -300 } } },
  { name: 'terfi', input: { fen: '8/P7/7k/8/8/8/8/4K3 w - - 0 1', bestUci: 'a7a8q', pv: ['a7a8q'], score: { cp: 900 } } },
  { name: 'rakip mat tehdidi', input: { fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4'], score: { mate: -4 } } },
  {
    name: 'kitap',
    input: { fen: START_FEN, bestUci: 'e2e4', pv: ['e2e4'], score: {}, noScore: true, book: { name: 'Sicilian Defense', eco: 'B20', alternatives: ['d4', 'c4'] } },
  },
];

const TURKISH_ONLY = /[ığş]|Genel durum|Rakibin/;

test('i18n: koç açıklaması her dilde üretilir, Türkçe kalıntı içermez', () => {
  for (const id of IDS) {
    for (const c of CASES) {
      const input = { ...c.input, lang: id as Lang };
      const quick = explainRuleBased(input);
      const long = explainDetailed(input);
      assert.ok(quick && long, `${id}/${c.name}`);
      for (const text of [quick.text, long.text]) {
        assert.ok(text.length > 15, `${id}/${c.name}: ${text}`);
        assert.doesNotMatch(text, /undefined|NaN|\[object|\$\{/, `${id}/${c.name}: ${text}`);
        if (id !== 'tr') assert.doesNotMatch(text, TURKISH_ONLY, `${id}/${c.name}: ${text}`);
      }
      assert.ok(long.text.startsWith(quick.text), `${id}/${c.name}: ayrıntılı açıklama kısa açıklamayla başlamalı`);
      // Hamle hiçbir dilde değişmez
      assert.equal(quick.facts.uci, c.input.bestUci);
    }
  }
});

test('i18n: kısa açıklama Latin alfabeli dillerde de en fazla 3 cümle', () => {
  const count = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  for (const id of IDS.filter((x) => x !== 'zh' && x !== 'ja')) {
    for (const c of CASES.filter((x) => !x.input.book)) {
      const r = explainRuleBased({ ...c.input, lang: id })!;
      assert.ok(count(r.text) <= 3, `${id}/${c.name}: ${r.text}`);
    }
  }
});

test('i18n: AI koç seçili dilde cevap ister; Türkçe prompt değişmez', () => {
  assert.equal(systemPrompt('tr'), SYSTEM_PROMPT);
  for (const l of LANGS.filter((x) => x.id !== 'tr')) {
    const p = systemPrompt(l.id);
    assert.notEqual(p, SYSTEM_PROMPT);
    assert.ok(p.includes(`Çıktı dili: ${l.english}`), l.id);
    assert.match(p, /3 cümleyi aşma/);
  }
});
