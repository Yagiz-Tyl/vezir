// Akıllı kural tabanlı açıklama motoru (yedek koç): API anahtarı olmadan da çalışır.
// Motorun bulduğu hamleyi, doğrulanmış gerçeklerden (facts.ts) dinamik Türkçe cümlelere döker.
import { Position } from '../chess/position.ts';
import { formatLine, parseUciMove, uciLineToSan } from '../chess/notation.ts';
import { WHITE } from '../chess/types.ts';
import { whiteCp, type Score } from '../engine/types.ts';
import { analyzeMove, type MoveFacts, type PrevContext } from './facts.ts';

export interface CoachInput {
  fen: string;
  bestUci: string;
  /** En iyi hattın UCI hamleleri (ilki bestUci). */
  pv: string[];
  /** Hamle sırası olan tarafın açısından skor. */
  score: Score;
  /** Rakibin son hamlesi öncesi değerlendirme (biliniyorsa). */
  prev?: PrevContext | null;
  /** Hamle açılış kitabından geliyorsa: açılış adı ve kitaptaki diğer seçenekler (SAN). */
  book?: { name: string; eco: string; alternatives: string[] } | null;
  /** Kitap dışı olsa da bu oyunda görülen açılışın adı. */
  openingName?: string | null;
  /** Motor skoru henüz yok (kitap hamlesi anında gösterilir): genel durum cümlesi eklenmez. */
  noScore?: boolean;
}

export interface CoachExplanation {
  text: string;
  tags: string[];
  source: 'kural' | 'ai';
  facts: MoveFacts;
}

interface TrPiece {
  n: string;
  acc: string;
  dat: string;
  abl: string;
  gen: string;
}
export const TR: Record<number, TrPiece> = {
  1: { n: 'piyon', acc: 'piyonu', dat: 'piyona', abl: 'piyondan', gen: 'piyonun' },
  2: { n: 'at', acc: 'atı', dat: 'ata', abl: 'attan', gen: 'atın' },
  3: { n: 'fil', acc: 'fili', dat: 'file', abl: 'filden', gen: 'filin' },
  4: { n: 'kale', acc: 'kaleyi', dat: 'kaleye', abl: 'kaleden', gen: 'kalenin' },
  5: { n: 'vezir', acc: 'veziri', dat: 'vezire', abl: 'vezirden', gen: 'vezirin' },
  6: { n: 'şah', acc: 'şahı', dat: 'şaha', abl: 'şahtan', gen: 'şahın' },
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Değerlendirmeyi hamle yapanın açısından kısa bir cümleye çevirir. */
export function evalSentence(score: Score): string | null {
  if (score.mate !== undefined) {
    if (score.mate > 0) return null;
    return 'Dikkat: rakip zorunlu bir mat arıyor, bu hamle en uzun direnişi sağlıyor.';
  }
  const cp = score.cp ?? 0;
  if (cp >= 600) return 'Genel durum: kazanmış bir pozisyondasın.';
  if (cp >= 250) return 'Genel durum: belirgin bir üstünlüğün var.';
  if (cp >= 80) return 'Genel durum: hafif avantajlısın.';
  if (cp > -80) return 'Genel durum: pozisyon dengede.';
  if (cp > -250) return 'Genel durum: biraz geridesin ama pozisyon savunulabilir.';
  if (cp > -600) return 'Genel durum: zor bir durumdasın, en dirençli devam bu.';
  return 'Genel durum: pozisyon ağır, ama bu hamle en çok direnci sunuyor.';
}

function primary(f: MoveFacts, score: Score, pick: <T>(a: T[]) => T, ahead: boolean): { s1: string; principle: string | null; tags: string[] } {
  const me = TR[f.pieceType];
  const tags: string[] = [];
  if (f.check && !f.mate) tags.push('Şah');

  if (f.mate) {
    return { s1: `${f.san} ile şahı mat ediyorsun; oyun burada bitiyor.`, principle: null, tags: ['Mat'] };
  }
  if (score.mate !== undefined && score.mate > 1) {
    return {
      s1: `${f.san} ile zorunlu bir mat dizisi başlıyor: ${score.mate} hamlede mat.`,
      principle: 'Şahın kaçış karelerini kesmek, mat aramanın en kısa yoludur.',
      tags: ['Mat', ...tags],
    };
  }

  if (f.capture) {
    const v = TR[f.capture.type];
    if (f.capture.free && f.capture.type > 1) {
      return {
        s1: pick([
          `${f.san} ile korumasız ${v.acc} alıyorsun, bu bedava bir taş kazancı.`,
          `${f.san} ile ${v.acc} hiçbir karşılık vermeden kazanıyorsun, çünkü taş korumasız.`,
        ]),
        principle: 'Korumasız taşlar, tahtadaki en kolay kazançtır.',
        tags: ['Malzeme', ...tags],
      };
    }
    if (f.capture.netGain > 0) {
      return {
        s1: `${f.san} ile ${v.acc} daha az değerli bir ${me.n} ile alıyorsun, takas senin lehine.`,
        principle: 'Değerli taşı ucuz taşla almak malzeme kazandırır.',
        tags: ['Malzeme', ...tags],
      };
    }
    if (f.capture.netGain === 0) {
      const detail = ahead
        ? 'önde olduğun için takaslar işini kolaylaştırır'
        : 'pozisyonu sadeleştirip rakibin baskısını azaltıyorsun';
      return {
        s1: `${f.san} ile eşit bir takas yapıyorsun; ${detail}.`,
        principle: ahead ? 'Önde olan taraf takas yaparak avantajı somutlaştırır.' : 'Takaslar, baskı altındaki tarafa nefes aldırır.',
        tags: ['Takas', ...tags],
      };
    }
    return {
      s1: `${f.san} ile bilinçli bir fedakârlık yapıyorsun; kısa vadede ${v.acc} verip karşılığında inisiyatif alıyorsun.`,
      principle: 'Doğru zamanlanmış fedakârlık, malzemeden daha değerli bir üstünlük getirebilir.',
      tags: ['Fedakârlık', ...tags],
    };
  }

  if (f.materialSwing >= 250 && f.threats.length) {
    const t = TR[f.threats[0].type];
    return {
      s1: `${f.san} ile ${t.acc} tehdit ediyorsun; rakip kurtaramazsa bir taş kazanacaksın.`,
      principle: 'Birden fazla tehdit kurmak, rakibi hepsini savunamaz hale getirir.',
      tags: ['Tehdit', ...tags],
    };
  }

  if (f.fork && f.threats.length >= 1) {
    const a = TR[f.threats[0].type];
    const bT = f.threats[1];
    const what = bT ? `${a.acc} ve ${TR[bT.type].acc}` : `${a.acc} ve şahı`;
    return {
      s1: `${f.san} aynı anda ${what} tehdit ediyor (çatal); biri mutlaka düşecek.`,
      principle: 'Çatal, rakibin aynı anda iki şeyi savunamamasından yararlanır.',
      tags: ['Çatal', ...tags],
    };
  }

  if (f.pin) {
    const pinned = TR[f.pin.pinnedType];
    const behind = f.pin.behindType === 6 ? 'şahın' : TR[f.pin.behindType].gen;
    return {
      s1: `${f.san}, ${pinned.acc} ${behind} önünde açmaza alıyor; bu taş yerinden oynayamaz.`,
      principle: 'Açmazdaki taş görevini yapamaz; baskıyı artırıp ondan yararlan.',
      tags: ['Açmaz', ...tags],
    };
  }

  if (f.promotion) {
    return {
      s1: `${f.san} ile piyonu ${TR[f.promotion].dat} terfi ettiriyorsun; tahtadaki dengeyi değiştiriyor.`,
      principle: 'Terfi, son oyunun en güçlü silahıdır.',
      tags: ['Terfi', ...tags],
    };
  }

  if (f.castle) {
    return {
      s1: `${f.san} ile şahını güvene alıp kaleni oyuna sokuyorsun.`,
      principle: 'Şah güvenliği, orta oyundaki tüm planların temelidir.',
      tags: ['Şah güvenliği', 'Rok', ...tags],
    };
  }

  if (f.escapesThreat) {
    return {
      s1: `${f.san} ile tehdit altındaki ${me.acc} güvenli bir yere çekiyorsun.`,
      principle: 'Tehdit altındaki taşı kurtarmak, bedava taş vermemenin ilk kuralıdır.',
      tags: ['Savunma', ...tags],
    };
  }

  if (f.check) {
    return {
      s1: pick([
        `${f.san} ile şah çekip rakibi zorunlu bir cevaba mecbur bırakıyorsun.`,
        `${f.san} ile şah çekerek inisiyatifi elinde tutuyorsun.`,
      ]),
      principle: 'Şah çekmek, rakibin planlarını bozmanın en doğrudan yoludur.',
      tags,
    };
  }

  if (f.centerPawn) {
    return {
      s1: `${f.san} ile merkeze piyon sürüp alan kazanıyorsun.`,
      principle: 'Merkezi kontrol etmek, taşlarına daha fazla hareket alanı verir.',
      tags: ['Merkez', ...tags],
    };
  }

  if (f.developing) {
    return {
      s1: pick([
        `${f.san} ile ${me.acc} oyuna sokup geliştirme planına devam ediyorsun.`,
        `${f.san} ile ${me.acc} geliştirerek taşlarını oyuna dahil ediyorsun.`,
      ]),
      principle: f.controlsCenter
        ? 'Geliştirilen taşın merkezi kontrol etmesi, açılışın iki temel ilkesini birleştirir.'
        : 'Taşları erken geliştirmek, saldırıda ve savunmada hız kazandırır.',
      tags: ['Gelişim', ...(f.controlsCenter ? ['Merkez'] : []), ...tags],
    };
  }

  if (f.rookOnOpenFile) {
    return {
      s1: `${f.san} ile kaleni açık hatta yerleştiriyorsun; hat boyunca baskı kuruyorsun.`,
      principle: 'Açık hatlar, kaleler için en verimli alandır.',
      tags: ['Açık hat', ...tags],
    };
  }

  if (f.passedPawnPush) {
    return {
      s1: `${f.san} ile geçer piyonunu ilerletiyorsun; terfi tehdidi rakibin taşlarını bağlıyor.`,
      principle: 'Geçer piyon, rakibe sürekli yük bindiren kalıcı bir üstünlüktür.',
      tags: ['Geçer piyon', ...tags],
    };
  }

  if (f.kingActivation) {
    return {
      s1: `${f.san} ile şahını aktif hale getiriyorsun.`,
      principle: 'Son oyunda şah da bir saldırı taşıdır; merkeze yürümesi çoğu zaman belirleyicidir.',
      tags: ['Son oyun', ...tags],
    };
  }

  if (f.centralizes) {
    return {
      s1: `${f.san} ile ${me.acc} merkeze yerleştirip etkisini artırıyorsun.`,
      principle: 'Merkezdeki taşlar tahtanın her yanına ulaşır.',
      tags: ['Merkez', ...tags],
    };
  }

  if (f.threats.length) {
    const t = TR[f.threats[0].type];
    return {
      s1: `${f.san} ile ${t.acc} hedef alıp rakibe yeni bir sorun çıkarıyorsun.`,
      principle: 'Sürekli tehdit üretmek, rakibi savunmaya zorlar.',
      tags: ['Tehdit', ...tags],
    };
  }

  return {
    s1: `${f.san}, bu pozisyonda motorun bulduğu en dengeli devam.`,
    principle: null,
    tags,
  };
}

/** Rakibin son hamlesinin hata olup olmadığını önceki değerlendirmeye göre belirler. */
function opponentMistake(input: CoachInput, moverWhite: boolean): { swing: number } | null {
  if (!input.prev) return null;
  const now = whiteCp(input.score, moverWhite);
  const before = input.prev.whiteCp;
  if (Math.abs(now) > 20000 || Math.abs(before) > 20000) return null;
  const swing = (now - before) * (moverWhite ? 1 : -1);
  return swing >= 120 ? { swing } : null;
}

export function explainRuleBased(input: CoachInput): CoachExplanation | null {
  const parsed = Position.parseFen(input.fen);
  if (!parsed.ok) return null;
  const pos = parsed.position;
  const facts = analyzeMove(pos, input.bestUci, input.pv.length ? input.pv : [input.bestUci]);
  if (!facts) return null;

  const seed = hash(input.fen + input.bestUci);
  let counter = 0;
  const pick = <T>(a: T[]): T => a[(seed >>> (counter++ * 3)) % a.length];

  const moverWhite = pos.turn === WHITE;
  const cp = input.score.cp ?? (input.score.mate !== undefined ? Math.sign(input.score.mate) * 10000 : 0);
  const p = primary(facts, input.score, pick, cp >= 150);

  const sentences = [p.s1];
  const mistake = opponentMistake(input, moverWhite);
  if (mistake && !facts.mate) {
    const last = input.prev?.lastMoveSan;
    const strong = mistake.swing >= 300;
    sentences.push(
      last
        ? `Rakibin son hamlesi (${last}) ${strong ? 'pozisyonunu ciddi biçimde' : 'pozisyonunu'} zayıflattı, bunu değerlendiriyoruz.`
        : `Rakibin son hamlesi ${strong ? 'pozisyonunu ciddi biçimde' : 'pozisyonunu'} zayıflattı, bunu değerlendiriyoruz.`,
    );
  } else if (p.principle && !facts.mate) {
    sentences.push(p.principle);
  }
  const ev = input.noScore ? null : evalSentence(input.score);
  if (ev && !facts.mate && sentences.length < 3) sentences.push(ev);

  if (input.book) {
    sentences.unshift(`${input.book.name} teorisinde bu hamle oynanır; kitap hamlesi olduğu için güvenle devam edebilirsin.`);
  }
  const tags = [...new Set([...(input.book ? ['Açılış'] : []), ...p.tags])].slice(0, 3);
  return { text: sentences.join(' '), tags, source: 'kural', facts };
}

function countUndeveloped(pos: Position, color: number): number {
  const rank = color === WHITE ? 0 : 7;
  const b = pos.board;
  let n = 0;
  const own = color << 3;
  for (const [f, t] of [[1, 2], [6, 2], [2, 3], [5, 3]] as const) {
    if (b[(rank << 4) | f] === (t | own)) n++;
  }
  return n;
}

function materialPoints(pos: Position): { w: number; b: number } {
  const v = [0, 1, 3, 3, 5, 9, 0];
  let w = 0;
  let bl = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = pos.board[(r << 4) | f];
      if (!p) continue;
      if (p >> 3 === WHITE) w += v[p & 7];
      else bl += v[p & 7];
    }
  }
  return { w, b: bl };
}

/**
 * "AI Koça Sor": hamle DEĞİŞMEZ; aynı kararın daha uzun, öğretici açıklaması.
 * Yalnızca doğrulanmış gerçeklere (facts.ts) ve motorun ana hattına dayanır.
 */
export function explainDetailed(input: CoachInput): CoachExplanation | null {
  const base = explainRuleBased(input);
  if (!base) return null;
  const parsed = Position.parseFen(input.fen);
  if (!parsed.ok) return null;
  const pos = parsed.position;
  const f = base.facts;
  const paras: string[] = [base.text];
  const moverWhite = pos.turn === WHITE;
  const mover = moverWhite ? WHITE : 1;

  // 1) Beklenen devam ve rakibin en iyi cevabı
  const sans = pvSan(input.fen, input.pv.slice(0, 6));
  if (sans.length >= 2) {
    const line = formatLine(pos, sans);
    let reply = `Motorun beklediği devam: ${line}.`;
    const after = pos.clone();
    const m0 = parseUciMove(after, input.bestUci);
    if (m0 !== null && after.makeMove(m0) && input.pv[1]) {
      const rf = analyzeMove(after, input.pv[1], input.pv.slice(1));
      if (rf) {
        if (rf.mate) reply += ` Rakibin cevabı ${rf.san} mat ediyor; dikkat.`;
        else if (rf.capture) reply += ` Rakibin en iyi cevabı ${rf.san}: ${TR[rf.capture.type].acc} alıyor, bu yüzden hamleyi oynamadan önce takasın sonucunu hesaba kat.`;
        else if (rf.check) reply += ` Rakibin en iyi cevabı ${rf.san} şah çekiyor; hazırlıklı ol.`;
        else reply += ` Rakibin en iyi cevabı ${rf.san}.`;
      }
    }
    paras.push(reply);
  }

  // 2) Faza göre öğretici ipuçları
  const tips: string[] = [];
  if (f.phase === 'açılış') {
    const und = countUndeveloped(pos, mover);
    const rights = moverWhite ? pos.castling & 3 : pos.castling & 12;
    if (!f.developing && und >= 2 && !f.castle) tips.push(`Henüz ${und} hafif taşın başlangıç karesinde; açılışta her hamlede yeni bir taşı oyuna sokmayı hedefle.`);
    if (rights && !f.castle) tips.push('Rok hakkın duruyor; şahını güvene almak ve kaleni oyuna katmak için erken rok yapmayı planla.');
    if (!tips.length) tips.push('Açılışın üç ilkesi: merkezi kontrol et, taşlarını geliştir, şahını rokla güvene al.');
  } else if (f.phase === 'orta oyun') {
    tips.push('Orta oyunda plan yap: zayıf piyonları, açık hatları ve rakip şahın güvenliğini kontrol et; her hamlede rakibin tehdidini sor.');
  } else {
    tips.push('Son oyunda şahını aktifleştir, geçer piyonlarını destekle ve rakibin geçer piyonunu durdurmayı unutma.');
  }
  paras.push(tips[0]);

  // 3) Malzeme durumu
  const mp = materialPoints(pos);
  const diff = (moverWhite ? mp.w - mp.b : mp.b - mp.w);
  if (diff >= 1) paras.push(`Malzeme: ${diff} puan öndesin; takaslar işine yarar.`);
  else if (diff <= -1) paras.push(`Malzeme: ${-diff} puan gerisin; karmaşa ve tehdit üretmek şansını artırır.`);

  // 4) Kitap
  if (input.book) {
    const alts = input.book.alternatives.slice(0, 3);
    paras.push(
      `Bu konum ${input.book.name} (${input.book.eco}) teorisinde. ` +
        (alts.length ? `Kitaptaki diğer yaygın seçenekler: ${alts.join(', ')}. ` : '') +
        'Her yeni oyunda farklı bir açılışla başlamak için Ayarlar\'dan "Her oyunda farklı açılış"ı açık tut.',
    );
  } else if (input.openingName) {
    paras.push(`Oyun ${input.openingName} ile başlamıştı; teori bitti, artık motorun hesapladığı en iyi hamlelerle devam ediyorsun.`);
  }

  const ev = input.noScore ? null : evalSentence(input.score);
  if (ev && !f.mate) paras.push(ev);
  return { ...base, text: paras.join('\n\n') };
}

/** Test/arayüz yardımcısı: ana hattı SAN olarak verir. */
export function pvSan(fen: string, pv: string[]): string[] {
  const r = Position.parseFen(fen);
  return r.ok ? uciLineToSan(r.position, pv) : [];
}

