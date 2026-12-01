// Koç servisi: önce her zaman kural tabanlı açıklamayı üretir (anında, çevrimdışı);
// API anahtarı varsa ve kullanıcı isterse LLM açıklamasıyla zenginleştirir, olmazsa yedeğe döner.
import { explainWithLlm } from './llmCoach.ts';
import { explainDetailed, explainRuleBased, type CoachExplanation, type CoachInput } from './ruleCoach.ts';

export interface CoachSettings {
  apiKey: string;
  model: string;
}

export const coachService = {
  /** Anında, çevrimdışı açıklama. */
  quick(input: CoachInput): CoachExplanation | null {
    return explainRuleBased(input);
  },

  /** "AI Koça Sor": anahtar varsa LLM, yoksa ya da başarısızsa kural tabanlı açıklama. */
  async ask(input: CoachInput, settings: CoachSettings | null): Promise<CoachExplanation | null> {
    // Hamle her zaman motorundur: burada yalnızca açıklama genişler.
    const detailed = explainDetailed(input);
    if (!detailed || !settings?.apiKey) return detailed;
    const ai = await explainWithLlm(input, detailed, { apiKey: settings.apiKey, model: settings.model || undefined });
    if (!ai) return detailed;
    // Claude'un kısa yorumu + kural tabanlı ayrıntılı ders paragrafları (ilk paragraf kısa açıklamadır, tekrar edilmez)
    const extra = detailed.text.split('\n\n').slice(1).join('\n\n');
    return extra ? { ...ai, text: `${ai.text}\n\n${extra}` } : ai;
  },
};
