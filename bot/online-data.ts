// Lichess'in ücretsiz veri servisleri: oyun sonu tabloları ve usta oyunları açılış istatistikleri.
// İkisi de isteğe bağlıdır: erişilemezse, yavaşsa ya da sınıra takılırsa bot kendi motoruna/kitabına döner.
//   Tablo:   https://tablebase.lichess.ovh/standard?fen=...   (7 ve daha az taş, rok hakkı yok)
//   Açılış:  https://explorer.lichess.ovh/masters?play=e2e4,e7e5   (usta oyunları; jeton ile)

export const TB_URL = process.env.BOT_TB_URL ?? 'https://tablebase.lichess.ovh';
export const EXPLORER_URL = process.env.BOT_EXPLORER_URL ?? 'https://explorer.lichess.ovh';
const TB_ON = process.env.BOT_TB !== '0';
const EXPLORER_ON = process.env.BOT_EXPLORER !== '0';
export const EXPLORER_MAX_PLY = Number(process.env.BOT_EXPLORER_MAX_PLY ?? 20);

/** Servis 429/hata verirse bir süre rahat bırakılır. */
const pausedUntil: Record<string, number> = {};
function paused(key: string): boolean { return (pausedUntil[key] ?? 0) > Date.now(); }
function pause(key: string, ms: number): void { pausedUntil[key] = Date.now() + ms; }

async function getJson(url: string, timeoutMs: number, headers: Record<string, string> = {}): Promise<{ status: number; json: any }> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: ac.signal });
    const json = r.ok ? await r.json() : null;
    return { status: r.status, json };
  } finally { clearTimeout(t); }
}

/** FEN'deki taş sayısı ve rok hakkı (tablolar rok hakkı olan konumları kapsamaz). */
export function tbEligible(fen: string): boolean {
  const [board, , castling] = fen.split(' ');
  const pieces = board.replace(/[^a-zA-Z]/g, '').length;
  return pieces <= 7 && (castling === '-' || castling === undefined);
}

// Hamlenin sonucu RAKİP açısından verilir: rakip için "loss" = bizim için kazanç.
const PREF = ['loss', 'maybe-loss', 'blessed-loss', 'draw', 'cursed-win', 'maybe-win', 'win', 'unknown'];

export interface TbMove { uci: string; category: string; dtz: number | null; dtm: number | null; checkmate?: boolean }
export interface TbPick {
  uci: string; outcome: 'kazanç' | 'beraberlik' | 'kayıp' | 'belirsiz'; detail: string;
  /** Beraberliği bozup kaybettiren hamleler (beraberlikte motor bunları dışlayarak arar). */
  losing?: string[];
}

/**
 * Tablo cevabından en iyi hamle: kazançta en hızlı ilerleyen, kayıpta en uzun direnen, beraberlikte motorun tercihi.
 * `avoid`: tekrara yol açan hamleler; aynı sonuçta başka seçenek varsa bunlar elenir.
 * Not: Lichess mat eden hamlenin dtm'sini boş (null) döndürebiliyor; bu yüzden önce `checkmate` bayrağına bakılır.
 * (2026-12-05 simpleEval maçı: mat 1 hamledeyken bot hep "mat 2" hamlesini seçip üçlü tekrarla berabere kaldı.)
 */
export function pickTbMove(moves: TbMove[], engineChoice?: string | null, avoid: string[] = [], halfmove = 0): TbPick | null {
  if (!moves?.length) return null;
  const mate = moves.find((m) => m.checkmate);
  if (mate) return { uci: mate.uci, outcome: 'kazanç', detail: 'mat' };
  const losing = moves.filter((m) => m.category === 'win' || m.category === 'maybe-win').map((m) => m.uci);
  const rank = (m: TbMove) => { const i = PREF.indexOf(m.category); return i < 0 ? PREF.length : i; };
  const bestRank = Math.min(...moves.map(rank));
  const all = moves.filter((m) => rank(m) === bestRank);
  const fresh = all.filter((m) => !avoid.includes(m.uci));
  const group = fresh.length ? fresh : all;
  const cat = PREF[bestRank] ?? 'unknown';
  const abs = (x: number | null) => (x == null ? 1e9 : Math.abs(x));
  let pick: TbMove;
  if (cat === 'loss' || cat === 'maybe-loss') {
    // Kazanç: mat mesafesi (dtm) 50 hamle kuralını bilmez. Mat sayaç dolmadan kesin geliyorsa en kısa mat;
    // değilse (ya da dtm yoksa) sayacı sıfırlayan en kısa yol (dtz), yoksa kazanç 50 hamleden berabere biter.
    const byDtm = (a: TbMove, b: TbMove) => abs(a.dtm) - abs(b.dtm) || abs(a.dtz) - abs(b.dtz);
    const byDtz = (a: TbMove, b: TbMove) => abs(a.dtz) - abs(b.dtz) || abs(a.dtm) - abs(b.dtm);
    const fastest = [...group].sort(byDtm)[0];
    const mateInTime = fastest.dtm != null && halfmove + Math.abs(fastest.dtm) < 96;
    pick = mateInTime ? fastest : [...group].sort(byDtz)[0];
  } else if (cat === 'draw' || cat === 'blessed-loss' || cat === 'cursed-win') {
    pick = group.find((m) => m.uci === engineChoice) ?? group[0];
  } else {
    // Kayıp: en uzun direniş
    pick = [...group].sort((a, b) => abs(b.dtm) - abs(a.dtm) || abs(b.dtz) - abs(a.dtz))[0];
  }
  const outcome = cat === 'loss' || cat === 'maybe-loss' ? 'kazanç' : cat === 'win' || cat === 'maybe-win' ? 'kayıp' : cat === 'unknown' ? 'belirsiz' : 'beraberlik';
  const detail = pick.dtm != null ? `mat ${Math.abs(pick.dtm)} yarım hamlede` : pick.dtz != null ? `dtz ${Math.abs(pick.dtz)}` : '';
  return { uci: pick.uci, outcome, detail, ...(outcome === 'beraberlik' ? { losing } : {}) };
}

/** Oyun sonu tablosundan hamle (≤7 taş). Erişilemezse null. */
export async function tablebaseMove(fen: string, timeoutMs = 1500, engineChoice?: string | null, avoid: string[] = []): Promise<TbPick | null> {
  if (!TB_ON || paused('tb') || !tbEligible(fen)) return null;
  try {
    const { status, json } = await getJson(`${TB_URL}/standard?fen=${encodeURIComponent(fen)}`, timeoutMs);
    if (status === 429) { pause('tb', 60_000); return null; }
    if (!json) return null;
    return pickTbMove(json.moves ?? [], engineChoice, avoid, Number(fen.split(' ')[4]) || 0);
  } catch { return null; }
}

export interface ExplorerMove { uci: string; white: number; draws: number; black: number }
/**
 * Usta oyunları istatistiğinden açılış hamlesi. Yeterince oynanmış (≥ minGames ve toplamın ≥%3'ü) hamleler
 * arasından, bizim renk için skoru en iyiye yakın olanları oynanma sıklığıyla ağırlıklı seçer.
 */
export function pickExplorerMove(moves: ExplorerMove[], white: boolean, rand: number, minGames = 30): string | null {
  const total = moves.reduce((s, m) => s + m.white + m.draws + m.black, 0);
  const cands = moves
    .map((m) => {
      const n = m.white + m.draws + m.black;
      const score = n ? ((white ? m.white : m.black) + m.draws / 2) / n : 0;
      return { uci: m.uci, n, score };
    })
    .filter((c) => c.n >= minGames && c.n >= total * 0.03);
  if (!cands.length) return null;
  const best = Math.max(...cands.map((c) => c.score));
  const good = cands.filter((c) => c.score >= best - 0.06);
  const sum = good.reduce((s, c) => s + c.n, 0);
  let r = rand * sum;
  for (const c of good) { r -= c.n; if (r <= 0) return c.uci; }
  return good[good.length - 1].uci;
}

let explorerNeedsAuthWarned = false;
/** İlk EXPLORER_MAX_PLY yarım hamlede usta oyunlarından hamle; yoksa null (yerel kitap/motor devam eder). */
export async function explorerMove(playedUci: string[], white: boolean, rand: number, token: string, timeoutMs = 1500, log?: (s: string) => void): Promise<string | null> {
  if (!EXPLORER_ON || paused('explorer') || playedUci.length >= EXPLORER_MAX_PLY) return null;
  try {
    const url = `${EXPLORER_URL}/masters?play=${playedUci.join(',')}&topGames=0&recentGames=0`;
    const { status, json } = await getJson(url, timeoutMs, token ? { Authorization: `Bearer ${token}` } : {});
    if (status === 429) { pause('explorer', 10 * 60_000); return null; }
    if (status === 401 || status === 403) {
      pause('explorer', 6 * 3_600_000);
      if (!explorerNeedsAuthWarned) { explorerNeedsAuthWarned = true; log?.('açılış istatistikleri alınamadı (yetki); yerel açılış kitabı kullanılacak'); }
      return null;
    }
    if (!json?.moves) return null;
    return pickExplorerMove(json.moves, white, rand);
  } catch { return null; }
}
