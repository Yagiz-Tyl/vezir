// Lichess analiz toplayıcı: botun Stockfish ile incelenmiş oyunlarını indirir, botun hata yaptığı konumları
// bulmaca testine "kendi hatalarımız" seti olarak ekler; henüz incelenmemiş oyunların listesini çıkarır.
// Claude'a bağlanmaz. Lichess'e yalnızca iki istek atar (botun istek sınırını etkilemez).
//
//   node analiz-topla.mjs                        → CLAUDE_BOT-1, son 300 analizli oyun
//   node analiz-topla.mjs --kullanici X --max 500 --kusur   (kusurları da al)
//
// Çıktı: bulmaca/hatalarimiz.json (bulmaca-test.mjs --set hatalarimiz), analiz-iste.txt, sonuclar/analiz-ozet.txt
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { moveToUci, parseSan, parseUciMove } from '../src/chess/notation.ts';
import { Position } from '../src/chess/position.ts';
import { START_FEN } from '../src/chess/types.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.LICHESS_URL ?? 'https://lichess.org').replace(/\/$/, '');
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[]; url: string; kacin?: string[]; rakip?: string; tarih?: string; degerlendirme?: string }

class TooMany extends Error {}

async function ndjson(url: string, onObj: (o: any) => void) {
  const res = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (res.status === 429) throw new TooMany();
  if (!res.ok || !res.body) throw new Error(`${url} → HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onObj(JSON.parse(line));
    }
  }
  if (buf.trim()) onObj(JSON.parse(buf));
}

function phase(pos: Position, ply: number): string {
  if (ply < 20) return 'opening';
  let pieces = 0;
  for (let s = 0; s < 128; s++) if (!(s & 136)) { const t = pos.board[s] & 7; if (t >= 2 && t <= 5) pieces++; }
  return pieces <= 6 ? 'endgame' : 'middlegame';
}

const evalStr = (a: any) => (a?.mate !== undefined ? `M${a.mate}` : a?.eval !== undefined ? (a.eval / 100).toFixed(2) : '?');

/** Bir oyunun analizinden botun hata konumlarını çıkarır. */
export function extract(g: any, botId: string, judgments: Set<string>): { puzzles: Puzzle[]; acpl?: number; counts?: Record<string, number> } {
  if (g.variant && g.variant !== 'standard' && g.variant !== 'fromPosition') return { puzzles: [] };
  const white = (g.players?.white?.user?.id ?? '').toLowerCase();
  const black = (g.players?.black?.user?.id ?? '').toLowerCase();
  const color = white === botId ? 0 : black === botId ? 1 : -1;
  if (color < 0 || !Array.isArray(g.analysis) || !g.moves) return { puzzles: [] };
  const side = color === 0 ? g.players.white : g.players.black;
  const opp = color === 0 ? g.players.black : g.players.white;
  const rakip: string = opp?.user?.name ?? (opp?.aiLevel ? `Stockfish seviye ${opp.aiLevel}` : '?');
  const pos = Position.fromFen(g.initialFen ?? START_FEN);
  const sans: string[] = String(g.moves).trim().split(/\s+/);
  const out: Puzzle[] = [];
  for (let ply = 0; ply < sans.length; ply++) {
    const m = parseSan(pos, sans[ply]);
    if (m === null) break;
    const a = g.analysis[ply];
    const name: string | undefined = a?.judgment?.name;
    if (pos.turn === color && name && judgments.has(name)) {
      let best: string | null = typeof a.best === 'string' && UCI.test(a.best) ? a.best : null;
      if (!best && typeof a.variation === 'string') {
        const first = a.variation.trim().split(/\s+/)[0];
        const bm = first ? parseSan(pos, first) : null;
        if (bm !== null) best = moveToUci(bm);
      }
      if (best && parseUciMove(pos, best) !== null) {
        const before = ply > 0 ? g.analysis[ply - 1] : undefined;
        out.push({
          id: `${g.id}-${ply}`,
          fen: pos.toFen(),
          moves: [best],
          kacin: [moveToUci(m)],
          rating: 0,
          themes: ['hatamiz', name.toLowerCase(), phase(pos, ply)],
          url: `https://lichess.org/${g.id}${color === 1 ? '/black' : ''}#${ply + 1}`,
          rakip,
          tarih: g.createdAt ? new Date(g.createdAt).toISOString().slice(0, 10) : undefined,
          degerlendirme: `${evalStr(before)} → ${evalStr(a)}`,
        });
      }
    }
    pos.makeMove(m);
  }
  const an = side?.analysis;
  return { puzzles: out, acpl: typeof an?.acpl === 'number' ? an.acpl : undefined, counts: an ? { kusur: an.inaccuracy ?? 0, hata: an.mistake ?? 0, buyukHata: an.blunder ?? 0 } : undefined };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k: string, d: string) => { const i = args.indexOf('--' + k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  const user = opt('kullanici', 'CLAUDE_BOT-1');
  const botId = user.toLowerCase();
  const max = Math.min(2000, Number(opt('max', '300')));
  const judgments = new Set(['Blunder', 'Mistake', ...(args.includes('--kusur') ? ['Inaccuracy'] : [])]);
  mkdirSync(path.join(HERE, 'bulmaca'), { recursive: true });
  mkdirSync(path.join(HERE, 'sonuclar'), { recursive: true });
  const file = path.join(HERE, 'bulmaca', 'hatalarimiz.json');
  const existing: Puzzle[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  const byId = new Map(existing.map((p) => [p.id, p]));
  const before = byId.size;

  console.log(`${user}: Stockfish analizi olan son ${max} oyun indiriliyor...`);
  let games = 0, acplSum = 0, acplN = 0;
  const totals = { kusur: 0, hata: 0, buyukHata: 0 };
  const byPhase: Record<string, number> = {};
  try {
    await ndjson(`${BASE}/api/games/user/${encodeURIComponent(user)}?max=${max}&analysed=true&evals=true&moves=true&clocks=false&opening=false`, (g) => {
      games++;
      const r = extract(g, botId, judgments);
      for (const p of r.puzzles) { byId.set(p.id, p); byPhase[p.themes[2]] = (byPhase[p.themes[2]] ?? 0) + 1; }
      if (r.acpl !== undefined) { acplSum += r.acpl; acplN++; }
      if (r.counts) { totals.kusur += r.counts.kusur; totals.hata += r.counts.hata; totals.buyukHata += r.counts.buyukHata; }
    });
  } catch (e) {
    if (e instanceof TooMany) {
      console.log('Lichess "çok fazla istek" dedi (429). Botu etkilememek için duruyorum; bir saat sonra yeniden dene.');
      return;
    }
    throw e;
  }
  const all = [...byId.values()];
  writeFileSync(file + '.tmp', JSON.stringify(all, null, 1));
  renameSync(file + '.tmp', file);
  const PH: Record<string, string> = { opening: 'açılış', middlegame: 'oyun ortası', endgame: 'oyun sonu' };
  console.log(`✔ ${games} analizli oyun. Botun hata konumu: ${all.length - before} yeni, toplam ${all.length} (bulmaca/hatalarimiz.json).`);
  if (acplN) console.log(`  Ortalama kayıp (ACPL): ${(acplSum / acplN).toFixed(0)} | toplam kusur ${totals.kusur}, hata ${totals.hata}, büyük hata ${totals.buyukHata}`);
  if (Object.keys(byPhase).length) console.log('  Bu indirmedeki hatalar: ' + Object.entries(byPhase).map(([k, v]) => `${PH[k] ?? k} ${v}`).join(', '));

  // Henüz analiz edilmemiş oyunlar: önce kayıplar, sonra beraberlikler
  const todo: { id: string; r: number; text: string }[] = [];
  try {
    await ndjson(`${BASE}/api/games/user/${encodeURIComponent(user)}?max=60&analysed=false&moves=false&clocks=false&opening=false`, (g) => {
      const white = (g.players?.white?.user?.id ?? '').toLowerCase();
      const color = white === botId ? 'white' : 'black';
      const opp = color === 'white' ? g.players?.black : g.players?.white;
      const res = !g.winner ? 'beraberlik' : g.winner === color ? 'galibiyet' : 'mağlubiyet';
      const r = res === 'mağlubiyet' ? 0 : res === 'beraberlik' ? 1 : 2;
      const name = opp?.user?.name ?? (opp?.aiLevel ? `Stockfish seviye ${opp.aiLevel}` : '?');
      if (g.status === 'aborted' || g.status === 'noStart') return;
      todo.push({ id: g.id, r, text: `https://lichess.org/${g.id}  ${res.padEnd(11)} ${name} (${g.speed ?? ''}, ${g.createdAt ? new Date(g.createdAt).toLocaleDateString('tr-TR') : ''})` });
    });
  } catch (e) {
    if (!(e instanceof TooMany)) console.log('İncelenmemiş oyun listesi alınamadı: ' + (e as Error).message);
  }
  todo.sort((a, b) => a.r - b.r);
  const lines = [
    'Henüz Stockfish analizi olmayan son oyunlar (önce kayıplar).',
    'Her bağlantıyı aç → sağdaki "Bilgisayar analizi iste" düğmesine bas. Lichess günlük bir sınır uygular; en çok birkaç tane yeter.',
    'Sonra Analiz-Topla-Baslat.bat\'ı yeniden çalıştır: yeni hatalar bulmaca testine eklenir.',
    '',
    ...todo.map((t) => t.text),
  ];
  writeFileSync(path.join(HERE, 'analiz-iste.txt'), lines.join('\r\n') + '\r\n');
  const losses = todo.filter((t) => t.r === 0).length;
  console.log(`  İncelenmemiş ${todo.length} oyun (${losses} kayıp) → analiz-iste.txt`);
  try {
    appendFileSync(path.join(HERE, 'sonuclar', 'analiz-ozet.txt'), `${new Date().toLocaleString('tr-TR')}  ${games} analizli oyun, ${all.length} hata konumu${acplN ? `, ACPL ${(acplSum / acplN).toFixed(0)}` : ''}\n`);
  } catch {}
  if (all.length) console.log('Sıradaki adım: Bulmaca-Testi-Baslat.bat hatalarimiz  (motor eski hatalarını artık buluyor mu?)');
}

if (!process.env.ANALIZ_NO_MAIN) main().catch((e) => { console.log('✘ ' + (e as Error).message); process.exitCode = 1; });
