// Akıllı kural tabanlı açıklama motoru (yedek koç): API anahtarı olmadan da çalışır.
// Motorun bulduğu hamleyi, doğrulanmış gerçeklerden (facts.ts) seçili dilde dinamik cümlelere döker.
import { Position } from '../chess/position.ts';
import { formatLine, parseUciMove, uciLineToSan } from '../chess/notation.ts';
import { WHITE } from '../chess/types.ts';
import { whiteCp, type Score } from '../engine/types.ts';
import { analyzeMove, type MoveFacts, type PrevContext } from './facts.ts';
import { messages, type CoachMessages, type Lang } from '../i18n/index.ts';
export { TR } from '../i18n/langs/tr.ts';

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
  /** Açıklama dili (varsayılan Türkçe). */
  lang?: Lang;
}

export interface CoachExplanation {
  text: string;
  /** Kısa hali (tek cümle; rakip hatası varsa iki): kartta varsayılan olarak bu gösterilir. */
  short?: string;
  tags: string[];
  source: 'kural' | 'ai';
  facts: MoveFacts;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Değerlendirmeyi hamle yapanın açısından kısa bir cümleye çevirir. */
export function evalSentence(score: Score, lang?: Lang): string | null {
  const e = messages(lang).coach.eval;
  if (score.mate !== undefined) {
    if (score.mate > 0) return null;
    return e.mated;
  }
  const cp = score.cp ?? 0;
  if (cp >= 600) return e.won;
  if (cp >= 250) return e.clear;
  if (cp >= 80) return e.slight;
  if (cp > -80) return null; // denge bilgisi bir şey katmıyor (kullanıcı "pozisyon dengede" yorumlarını istemedi)
  if (cp > -250) return e.slightBehind;
  if (cp > -600) return e.hard;
  return e.lost;
}

function primary(
  f: MoveFacts,
  score: Score,
  pick: <T>(a: T[]) => T,
  ahead: boolean,
  c: CoachMessages,
): { s1: string; principle: string | null; tags: string[] } {
  const tags: string[] = [];
  const P = c.p;
  const san = f.san;
  if (f.check && !f.mate) tags.push('Şah');

  if (f.mate) return { s1: c.mate(san), principle: null, tags: ['Mat'] };
  if (score.mate !== undefined && score.mate > 1) {
    return { s1: c.mateSeq(san, score.mate), principle: P.mateSeq, tags: ['Mat', ...tags] };
  }

  if (f.capture) {
    const v = f.capture.type;
    if (f.capture.free && v > 1) return { s1: pick(c.freeCapture(san, v)), principle: P.freeCapture, tags: ['Malzeme', ...tags] };
    if (f.capture.netGain > 0) return { s1: c.goodTrade(san, v, f.pieceType), principle: P.goodTrade, tags: ['Malzeme', ...tags] };
    if (f.capture.netGain === 0) {
      return { s1: c.equalTrade(san, ahead), principle: ahead ? P.tradeAhead : P.tradeBehind, tags: ['Takas', ...tags] };
    }
    return { s1: c.sacrifice(san, v), principle: P.sacrifice, tags: ['Fedakârlık', ...tags] };
  }

  if (f.materialSwing >= 250 && f.threats.length) {
    return { s1: c.threatWin(san, f.threats[0].type), principle: P.threatWin, tags: ['Tehdit', ...tags] };
  }
  if (f.fork && f.threats.length >= 1) {
    return { s1: c.fork(san, f.threats[0].type, f.threats[1]?.type ?? null), principle: P.fork, tags: ['Çatal', ...tags] };
  }
  if (f.pin) return { s1: c.pin(san, f.pin.pinnedType, f.pin.behindType), principle: P.pin, tags: ['Açmaz', ...tags] };
  if (f.promotion) return { s1: c.promote(san, f.promotion), principle: P.promote, tags: ['Terfi', ...tags] };
  if (f.castle) return { s1: c.castle(san), principle: P.castle, tags: ['Şah güvenliği', 'Rok', ...tags] };
  if (f.escapesThreat) return { s1: c.escape(san, f.pieceType), principle: P.escape, tags: ['Savunma', ...tags] };
  if (f.check) return { s1: pick(c.check(san)), principle: P.check, tags };
  if (f.centerPawn) return { s1: c.centerPawn(san), principle: P.center, tags: ['Merkez', ...tags] };
  if (f.developing) {
    return {
      s1: pick(c.develop(san, f.pieceType)),
      principle: f.controlsCenter ? P.developCenter : P.develop,
      tags: ['Gelişim', ...(f.controlsCenter ? ['Merkez'] : []), ...tags],
    };
  }
  if (f.rookOnOpenFile) return { s1: c.openFile(san), principle: P.openFile, tags: ['Açık hat', ...tags] };
  if (f.passedPawnPush) return { s1: c.passedPawn(san), principle: P.passedPawn, tags: ['Geçer piyon', ...tags] };
  if (f.kingActivation) return { s1: c.kingActive(san), principle: P.kingActive, tags: ['Son oyun', ...tags] };
  if (f.centralizes) return { s1: c.centralize(san, f.pieceType), principle: P.centralize, tags: ['Merkez', ...tags] };
  if (f.threats.length) return { s1: c.threat(san, f.threats[0].type), principle: P.threat, tags: ['Tehdit', ...tags] };
  return { s1: c.quiet(san), principle: null, tags };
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
  const c = messages(input.lang).coach;
  const p = primary(facts, input.score, pick, cp >= 150, c);

  const sentences = [p.s1];
  const mistake = opponentMistake(input, moverWhite);
  const mistakeText = mistake && !facts.mate ? c.oppMistake(input.prev?.lastMoveSan ?? null, mistake.swing >= 300) : null;
  const short = input.book ? c.book(input.book.name) : mistakeText ? [p.s1, mistakeText].join(c.joiner) : p.s1;
  if (mistakeText) {
    sentences.push(mistakeText);
  } else if (p.principle && !facts.mate) {
    sentences.push(p.principle);
  }
  const ev = input.noScore ? null : evalSentence(input.score, input.lang);
  if (ev && !facts.mate && sentences.length < 3) sentences.push(ev);

  if (input.book) {
    sentences.unshift(c.book(input.book.name));
  }
  const tags = [...new Set([...(input.book ? ['Açılış'] : []), ...p.tags])].slice(0, 3);
  return { text: sentences.join(c.joiner), short, tags, source: 'kural', facts };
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

  const c = messages(input.lang).coach;

  // 1) Beklenen devam ve rakibin en iyi cevabı
  const sans = pvSan(input.fen, input.pv.slice(0, 6));
  if (sans.length >= 2) {
    let reply = c.expected(formatLine(pos, sans));
    const after = pos.clone();
    const m0 = parseUciMove(after, input.bestUci);
    if (m0 !== null && after.makeMove(m0) && input.pv[1]) {
      const rf = analyzeMove(after, input.pv[1], input.pv.slice(1));
      if (rf) {
        if (rf.mate) reply += c.replyMate(rf.san);
        else if (rf.capture) reply += c.replyCapture(rf.san, rf.capture.type);
        else if (rf.check) reply += c.replyCheck(rf.san);
        else reply += c.replyPlain(rf.san);
      }
    }
    paras.push(reply);
  }

  // 2) Faza göre öğretici ipuçları
  const tips: string[] = [];
  if (f.phase === 'açılış') {
    const und = countUndeveloped(pos, mover);
    const rights = moverWhite ? pos.castling & 3 : pos.castling & 12;
    if (!f.developing && und >= 2 && !f.castle) tips.push(c.tipUndeveloped(und));
    if (rights && !f.castle) tips.push(c.tipCastle);
    if (!tips.length) tips.push(c.tipOpening);
  } else if (f.phase === 'orta oyun') {
    tips.push(c.tipMiddle);
  } else {
    tips.push(c.tipEnd);
  }
  paras.push(tips[0]);

  // 3) Malzeme durumu
  const mp = materialPoints(pos);
  const diff = moverWhite ? mp.w - mp.b : mp.b - mp.w;
  if (diff >= 1) paras.push(c.materialAhead(diff));
  else if (diff <= -1) paras.push(c.materialBehind(-diff));

  // 4) Kitap
  if (input.book) paras.push(c.bookDetail(input.book.name, input.book.eco, input.book.alternatives.slice(0, 3)));
  else if (input.openingName) paras.push(c.openingOver(input.openingName));

  const ev = input.noScore ? null : evalSentence(input.score, input.lang);
  if (ev && !f.mate) paras.push(ev);
  return { ...base, short: undefined, text: paras.join('\n\n') };
}

/** Test/arayüz yardımcısı: ana hattı SAN olarak verir. */
export function pvSan(fen: string, pv: string[]): string[] {
  const r = Position.parseFen(fen);
  return r.ok ? uciLineToSan(r.position, pv) : [];
}

