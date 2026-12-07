// Bota beraberlik teklifi: bot yalnız durumu iyi değilse ve oyun yeterince ilerlediyse kabul eder.

/** Teklifler arasında en az bu kadar yarım hamle geçmeli */
export const DRAW_COOLDOWN = 10;

/**
 * @param botEval Botun son aramasındaki değerlendirme (bot açısından, cp; bilinmiyorsa null)
 * @param ply Oynanan yarım hamle sayısı
 * @param rating Botun yaklaşık puanı
 */
export function botAcceptsDraw(botEval: number | null, ply: number, rating: number): boolean {
  if (botEval === null || ply < 20) return false;
  // Kaybeden bot beraberliğe sevinir
  if (botEval <= -150) return true;
  // Eşit oyunda: zayıf botlar daha kolay, güçlüler oyun uzayınca kabul eder
  const margin = rating < 1000 ? 60 : 25;
  return botEval <= margin && ply >= (rating < 1000 ? 20 : 40);
}
