// Opsiyonel LLM koç servisi. Hamleyi LLM seçmez: Stockfish/motor hamleyi ve skoru verir,
// LLM yalnızca doğrulanmış gerçekleri seçili dilde 2-3 cümlelik bir açıklamaya çevirir.
// Prompt, Project'teki koc-prompt.md (v2) ile aynıdır.
//
// GÜVENLİK NOTU: Anahtar kullanıcının kendi cihazında (localStorage) tutulur ve istek doğrudan
// tarayıcıdan Anthropic API'sine gider. Herkese açık bir yayında anahtarı uygulamaya gömme;
// istekleri kendi arka uç vekilinden geçir (bkz. README → "AI koç").
import { Position } from '../chess/position.ts';
import { formatLine, uciLineToSan } from '../chess/notation.ts';
import { WHITE } from '../chess/types.ts';
import { formatScore } from '../engine/types.ts';
import type { CoachExplanation, CoachInput } from './ruleCoach.ts';
import { TR, evalSentence } from './ruleCoach.ts';
import { analyzeMove, type MoveFacts } from './facts.ts';
import { whiteCp } from '../engine/types.ts';
import { langInfo, type Lang } from '../i18n/index.ts';

export const DEFAULT_MODEL = 'claude-haiku-5-5';
const API_URL = 'https://api.anthropic.com/v1/messages';

export const SYSTEM_PROMPT = `Sen uzman, anlaşılır ve motive edici bir satranç koçusun. Her istekte sana Stockfish motorunun hesapladığı kesin verileri ve uygulamanın çıkardığı gerçekleri veriyorum. Hamleyi sen seçmezsin; motorun bulduğu hamlenin neden iyi olduğunu açıklarsın.

Görevin:
1. Verilen en iyi hamlenin neden güçlü olduğunu en fazla 2-3 kısa ve net cümleyle açıkla.
2. Satranç prensiplerine atıfta bulun (merkez kontrolü, taş gelişimi, şah güvenliği, açmaz, çatal, zayıf kareler, açık hat, piyon yapısı gibi); yalnızca verilen gerçeklerle tutarlı olanları seç.
3. Karmaşık varyantlara girme. Oyuncunun hamleyi oynamasını sağlayacak tek bir pratik taktik veya stratejik fikri ver.
4. "Rakip hatası" alanı "evet" ise rakibin son hamlesinin hata olduğunu kısaca belirt. Alan "hayır" veya "bilinmiyor" ise rakibin hamlesi hakkında hiçbir yorum yapma.

Doğruluk kuralları:
- FEN'i kendin çözümleyip taşları yerleştirmeye çalışma. Tahta hakkında yalnızca "Gerçekler" bölümündeki bilgileri söyle. Emin olmadığın bir taşı, kareyi ya da taktiği asla iddia etme; emin değilsen genel prensip düzeyinde kal.
- Hamleleri her zaman verilen SAN gösterimiyle yaz. Verilen ana hatta olmayan bir hamleyi uydurma.
- Değerlendirmeyi verilen sözel etiketle anlat; santipiyon sayısı söyleme. Mat varsa "X hamlede mat" de.
- Değerlendirme sıradaki taraf (oyuncu) açısındandır. Pozisyon kötüyse dürüst ama cesaret verici ol; olmayan bir avantajı abartma.

Çıktı biçimi: Türkçe, yalnızca düz metin. Başlık, madde işareti, markdown ve emoji kullanma. Oyuncuya doğrudan "sen" diye hitap et. 3 cümleyi aşma.`;

/**
 * Seçili dile göre sistem prompt'u: Türkçede koc-prompt.md ile birebir aynıdır; diğer dillerde yalnızca
 * çıktı dili ve hitap satırı değişir (gerçekler Türkçe verilir, model cevabı istenen dilde yazar).
 */
export function systemPrompt(lang: Lang = 'tr'): string {
  if (lang === 'tr') return SYSTEM_PROMPT;
  const name = langInfo(lang).english;
  return SYSTEM_PROMPT.replace(
    'Çıktı biçimi: Türkçe, yalnızca düz metin. Başlık, madde işareti, markdown ve emoji kullanma. Oyuncuya doğrudan "sen" diye hitap et. 3 cümleyi aşma.',
    `Çıktı dili: ${name}. Cevabın tamamını ${name} dilinde yaz (write the whole answer in ${name}); hamleleri SAN gösterimiyle bırak. ` +
      'Çıktı biçimi: yalnızca düz metin. Başlık, madde işareti, markdown ve emoji kullanma. Oyuncuya doğrudan, samimi ikinci tekil şahısla hitap et. 3 cümleyi aşma.',
  );
}

function materialLabel(cp: number): string {
  if (Math.abs(cp) < 80) return 'eşit';
  const n = Math.abs(cp) / 100;
  const side = cp > 0 ? 'sen' : 'rakip';
  return `${side} yaklaşık ${n.toFixed(0) === '0' ? 'yarım' : n.toFixed(0)} piyon değerinde önde`;
}

function factLines(f: MoveFacts): string[] {
  const piece = TR[f.pieceType].n;
  const lines = [`Hamle: ${f.mover} ${piece}, ${f.from} karesinden ${f.to} karesine oynanır`];
  lines.push(
    f.capture
      ? `Alma: ${f.capture.square} karesindeki ${TR[f.capture.type].acc} alır (${f.capture.free ? 'taş korumasız' : 'taş korumalı'})`
      : 'Alma: yok',
  );
  lines.push(`Şah: ${f.mate ? 'çeker ve mat eder' : f.check ? 'çeker' : 'çekmez'}`);
  const extra: string[] = [];
  if (f.castle) extra.push(`${f.castle} rok`);
  if (f.promotion) extra.push(`${TR[f.promotion].dat} terfi`);
  lines.push(`Terfi/rok: ${extra.length ? extra.join(', ') : 'yok'}`);
  if (f.fork) lines.push('Çatal: evet, birden fazla değerli taşa aynı anda saldırır');
  if (f.pin) lines.push(`Açmaz: ${f.pin.pinnedSquare} karesindeki ${TR[f.pin.pinnedType].n} açmaza girer`);
  if (f.developing) lines.push('Geliştirme: taşı ilk sıradan oyuna sokar');
  if (f.centerPawn || f.controlsCenter || f.centralizes) lines.push('Merkez: merkez karelerinin kontrolünü artırır');
  if (f.escapesThreat) lines.push('Savunma: tehdit altındaki taşı güvene alır');
  lines.push(`Evre: ${f.phase}`);
  return lines;
}

/** Kullanıcı mesajı şablonu (koc-prompt.md). */
export function buildUserPrompt(input: CoachInput, facts: MoveFacts, pos: Position): string {
  const sanLine = uciLineToSan(pos, input.pv.slice(0, 6));
  const side = pos.turn === WHITE ? 'Beyaz' : 'Siyah';
  const label = evalSentence(input.score)?.replace('Genel durum: ', '') ?? 'mat var';
  const scoreText = formatScore(input.score, true);
  void scoreText;

  let mistake = 'bilinmiyor';
  let lastMove = 'bilinmiyor';
  if (input.prev) {
    lastMove = input.prev.lastMoveSan ?? 'bilinmiyor';
    const now = whiteCp(input.score, pos.turn === WHITE);
    const swing = (now - input.prev.whiteCp) * (pos.turn === WHITE ? 1 : -1);
    mistake = swing >= 120 ? 'evet' : 'hayır';
  }

  return [
    `Sıra: ${side} (oyuncu bu taraf)`,
    `FEN (yalnızca bilgi, çözümleme): ${input.fen}`,
    `Motorun en iyi hamlesi: ${facts.san} (${facts.uci})`,
    `Değerlendirme (sıradaki taraf için): ${label}`,
    `Ana hat: ${formatLine(pos, sanLine)}`,
    '',
    'Gerçekler:',
    ...factLines(facts).map((l) => `- ${l}`),
    `- Materyal: ${materialLabel(facts.materialBefore)}`,
    `- Rakibin son hamlesi: ${lastMove}`,
    `- Rakip hatası: ${mistake}`,
  ].join('\n');
}

/** Çıktı biçimini doğrular: düz metin, en fazla 3 cümle. */
export function validateCoachText(text: string): string | null {
  const t = text.trim().replace(/\s+/g, ' ');
  if (!t || t.length > 600) return null;
  if (/[#*_`>]|^\s*-\s|^\s*\d+\.\s/m.test(t)) return null;
  const sentences = t.split(/(?<=[.!?])\s+|(?<=[。！？])/).filter(Boolean);
  if (sentences.length > 3) return null;
  return t;
}

export interface LlmConfig {
  apiKey: string;
  model?: string;
  signal?: AbortSignal;
}

/** LLM'den açıklama ister; herhangi bir sorunda null döner (çağıran kural tabanlı yedeğe düşer). */
export async function explainWithLlm(
  input: CoachInput,
  base: CoachExplanation,
  cfg: LlmConfig,
): Promise<CoachExplanation | null> {
  const parsed = Position.parseFen(input.fen);
  if (!parsed.ok) return null;
  const facts = analyzeMove(parsed.position, input.bestUci, input.pv) ?? base.facts;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  cfg.signal?.addEventListener('abort', () => controller.abort());
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: cfg.model || DEFAULT_MODEL,
        max_tokens: 220,
        temperature: 0.3,
        system: systemPrompt(input.lang),
        messages: [{ role: 'user', content: buildUserPrompt(input, facts, parsed.position) }],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
    const raw = data.content?.find((c) => c.type === 'text')?.text ?? '';
    const text = validateCoachText(raw);
    return text ? { ...base, text, source: 'ai' } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
