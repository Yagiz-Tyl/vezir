// Bulmaca testi: motoru Lichess bulmacalarında (ve botun kendi hatalarından çıkan konumlarda) temalara göre ölçer.
// Claude'a bağlanmaz. İlk çalıştırmada Lichess'in açık bulmaca veritabanından (CC0) örnek indirir.
//
//   node bulmaca-test.mjs                              → motorlar/cv-nnue2.mjs (bottaki ağ), Lichess seti, 100 bin düğüm/hamle
//   node bulmaca-test.mjs --motor motorlar/cv-nnue.mjs --motor motorlar/cv-hce.mjs   → karşılaştırma
//   node bulmaca-test.mjs --set hatalarimiz            → botun kendi hataları (analiz-topla.mjs üretir)
//   node bulmaca-test.mjs --set hepsi --dugum 300000 --is 4 --adet 1000
//   node bulmaca-test.mjs --ms 200                     → düğüm yerine süre bütçesi
//   node bulmaca-test.mjs --indir --adet 5000          → bulmaca örneğini yeniden indir
//
// Çıktı: sonuclar/bulmaca-<motor>-<set>.json (temalar, puan aralıkları, kaçırılanlar) + sonuclar/bulmaca-ozet.txt
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import zlib from 'node:zlib';
import { parseUciMove } from '../src/chess/notation.ts';
import { Position } from '../src/chess/position.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, 'bulmaca');
const PUZZLE_URL = process.env.BULMACA_URL ?? 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

export interface Puzzle {
  id: string;
  fen: string;        // çözen tarafın sırası
  moves: string[];    // çözüm (çözenin hamlesiyle başlar, rakip cevaplarıyla dönüşümlü); boş olabilir (yalnız "kaçın")
  rating: number;
  themes: string[];
  url: string;
  kacin?: string[];   // kendi hatalarımız: oynanmış kötü hamle
}

const BUCKETS: [number, number, string][] = [[0, 1200, '<1200'], [1200, 1600, '1200-1599'], [1600, 2000, '1600-1999'], [2000, 2400, '2000-2399'], [2400, 9999, '2400+']];
const bucketOf = (r: number) => BUCKETS.find(([a, b]) => r >= a && r < b)?.[2] ?? '?';

const TEMA: Record<string, string> = {
  mate: 'mat', mateIn1: '1 hamlede mat', mateIn2: '2 hamlede mat', mateIn3: '3 hamlede mat', mateIn4: '4 hamlede mat', mateIn5: '5+ hamlede mat',
  fork: 'çatal', pin: 'açmaz', skewer: 'şiş', discoveredAttack: 'açarak saldırı', doubleCheck: 'çifte şah', sacrifice: 'fedakârlık',
  deflection: 'saptırma', attraction: 'çekme', clearance: 'yol açma', interference: 'araya girme', intermezzo: 'ara hamle',
  capturingDefender: 'savunucuyu alma', hangingPiece: 'korumasız taş', trappedPiece: 'kapana kısılan taş', xRayAttack: 'röntgen saldırısı',
  quietMove: 'sessiz hamle', defensiveMove: 'savunma hamlesi', zugzwang: 'zugzwang', promotion: 'terfi', underPromotion: 'eksik terfi',
  advancedPawn: 'ileri piyon', exposedKing: 'açık şah', kingsideAttack: 'şah kanadı saldırısı', queensideAttack: 'vezir kanadı saldırısı',
  backRankMate: 'son sıra matı', smotheredMate: 'boğuk mat', anastasiaMate: 'Anastasia matı', arabianMate: 'Arap matı', hookMate: 'kanca matı',
  opening: 'açılış', middlegame: 'oyun ortası', endgame: 'oyun sonu', pawnEndgame: 'piyon oyun sonu', rookEndgame: 'kale oyun sonu',
  bishopEndgame: 'fil oyun sonu', knightEndgame: 'at oyun sonu', queenEndgame: 'vezir oyun sonu', queenRookEndgame: 'vezir-kale oyun sonu',
  oneMove: 'tek hamle', short: 'kısa', long: 'uzun', veryLong: 'çok uzun', crushing: 'ezici', advantage: 'üstünlük', equality: 'eşitleme',
  castling: 'rok', enPassant: 'geçerken alma', master: 'usta oyunu', masterVsMaster: 'usta-usta', superGM: 'süper GM',
  hatamiz: 'kendi hatamız', blunder: 'büyük hata', mistake: 'hata', inaccuracy: 'kusur',
};
const tema = (t: string) => TEMA[t] ?? t;

// ------------------------------------------------------------------ Çözüm (worker içinde)
interface Eng { Position: any; Searcher: any }
interface Lim { nodes: number; ms: number }
interface Res { i: number; ok: boolean; avoided?: boolean; got?: string | null; exp?: string; step?: number; nodes: number }

function solve(p: Puzzle, M: Eng, S: any, lim: Lim): Omit<Res, 'i'> {
  const pos = Position.fromFen(p.fen);
  const limits = { maxDepth: 64, multipv: 1, movetimeMs: lim.ms > 0 ? lim.ms : 1e9, ...(lim.ms > 0 ? {} : { maxNodes: lim.nodes }) };
  let nodes = 0;
  S.clear();
  const ask = () => {
    const pr = M.Position.parseFen(pos.toFen());
    const r = S.search(pr.ok === false ? null : pr.position, limits, () => {});
    nodes += r.nodes ?? 0;
    return r.bestmove as string | null;
  };
  if (!p.moves.length) {
    const got = ask();
    return { ok: !!got && !(p.kacin ?? []).includes(got), avoided: !!got && !(p.kacin ?? []).includes(got), got, nodes };
  }
  let firstGot: string | null = null;
  for (let k = 0; k < p.moves.length; k += 2) {
    const exp = p.moves[k];
    const got = ask();
    if (k === 0) firstGot = got;
    const avoided = firstGot !== null && !(p.kacin ?? []).includes(firstGot);
    if (got !== exp) {
      // Son hamlede başka bir mat hamlesi de doğru sayılır (Lichess kuralı)
      const m = got ? parseUciMove(pos, got) : null;
      if (m !== null && k === p.moves.length - 1) {
        pos.makeMove(m);
        if (pos.status().kind === 'checkmate') return { ok: true, avoided, got, nodes };
      }
      return { ok: false, avoided, got, exp, step: k / 2, nodes };
    }
    const mv = parseUciMove(pos, exp);
    if (mv === null) return { ok: false, avoided, got, exp: exp + ' (yasadışı?)', step: k / 2, nodes };
    pos.makeMove(mv);
    if (k + 1 < p.moves.length) {
      const reply = parseUciMove(pos, p.moves[k + 1]);
      if (reply === null) return { ok: false, avoided, got, exp: p.moves[k + 1] + ' (cevap yasadışı?)', step: k / 2, nodes };
      pos.makeMove(reply);
    }
  }
  return { ok: true, avoided: firstGot !== null && !(p.kacin ?? []).includes(firstGot), nodes };
}

if (!isMainThread && workerData?.role === 'bulmaca') {
  const { motor, puzzles, lim } = workerData as { motor: string; puzzles: Puzzle[]; lim: Lim };
  const M: Eng = await import(pathToFileURL(motor).href);
  const S = new M.Searcher();
  parentPort!.on('message', (i: number) => {
    try {
      parentPort!.postMessage({ i, ...solve(puzzles[i], M, S, lim) });
    } catch (e) {
      parentPort!.postMessage({ i, ok: false, got: 'HATA ' + (e as Error).message, nodes: 0 });
    }
  });
  parentPort!.postMessage({ ready: true });
}

// ------------------------------------------------------------------ İndirme
/** Lichess bulmaca CSV satırını (ilk hamle rakibin) çözen tarafın konumuna çevirir. */
export function convertCsvLine(line: string): Puzzle | null {
  const f = line.split(',');
  if (f.length < 8 || f[0] === 'PuzzleId') return null;
  const [id, fen, movesStr, rating, , , , themes, gameUrl] = f;
  const mv = movesStr.trim().split(/\s+/);
  if (mv.length < 2) return null;
  const r = Position.parseFen(fen);
  if (!r.ok) return null;
  const pos = r.position;
  const m = parseUciMove(pos, mv[0]);
  if (m === null) return null;
  pos.makeMove(m);
  return { id, fen: pos.toFen(), moves: mv.slice(1), rating: Number(rating), themes: themes.trim().split(/\s+/).filter(Boolean), url: `https://lichess.org/training/${id}`, ...(gameUrl ? {} : {}) };
}

async function download(count: number): Promise<Puzzle[]> {
  if (typeof (zlib as any).createZstdDecompress !== 'function') {
    throw new Error(`Bu Node.js sürümü (${process.version}) zstd açamıyor; bulmaca indirmek için Node 22.15+ gerekli. Bulmaca-Testi-Baslat.bat bunu kendisi indirir.`);
  }
  console.log(`Lichess bulmaca veritabanından ${count} bulmacalık örnek alınıyor (yalnız dosyanın başı okunur)...`);
  const per = Math.ceil(count / BUCKETS.length);
  const got = new Map<string, Puzzle[]>(BUCKETS.map(([, , n]) => [n, []]));
  const ac = new AbortController();
  const res = await fetch(PUZZLE_URL, { signal: ac.signal });
  if (!res.ok || !res.body) throw new Error(`İndirme başarısız: HTTP ${res.status}`);
  const dec = (zlib as any).createZstdDecompress();
  const src = Readable.fromWeb(res.body as any);
  src.on('error', () => {});
  dec.on('error', () => {});
  src.pipe(dec);
  const rl = readline.createInterface({ input: dec, crlfDelay: Infinity });
  let lines = 0;
  const full = () => [...got.values()].every((a) => a.length >= per);
  for await (const line of rl) {
    lines++;
    const f = line.split(',');
    // Kaliteli bulmacalar: sevilen, çok oynanmış, puanı oturmuş
    if (f.length < 8 || f[0] === 'PuzzleId' || Number(f[5]) < 80 || Number(f[6]) < 300 || Number(f[4]) > 90) continue;
    const b = got.get(bucketOf(Number(f[3])))!;
    if (b.length >= per) continue;
    const p = convertCsvLine(line);
    if (p) b.push(p);
    if (lines % 50000 === 0) process.stdout.write(`\r  ${lines.toLocaleString('tr-TR')} satır tarandı, ${[...got.values()].reduce((s, a) => s + a.length, 0)} bulmaca seçildi   `);
    if (full() || lines > 3_000_000) break;
  }
  rl.close();
  ac.abort();
  src.destroy();
  dec.destroy();
  const all = [...got.values()].flat();
  console.log(`\n✔ ${all.length} bulmaca seçildi (${[...got.entries()].map(([k, v]) => `${k}: ${v.length}`).join(', ')}).`);
  return all;
}

// ------------------------------------------------------------------ Ana program
interface Summary { motor: string; set: string; budget: string; n: number; solved: number; rate: number; avoidedRate?: number; sec: number }

async function runMotor(motor: string, set: string, puzzles: Puzzle[], lim: Lim, threads: number): Promise<Summary> {
  const results: Res[] = [];
  const t0 = Date.now();
  let next = 0, lastPrint = 0;
  const name = path.basename(motor, '.mjs');
  const self = fileURLToPath(import.meta.url);
  await new Promise<void>((resolve) => {
    let alive = Math.min(threads, puzzles.length);
    if (!alive) return resolve();
    for (let k = 0; k < Math.min(threads, puzzles.length); k++) {
      const w = new Worker(self, { workerData: { role: 'bulmaca', motor, puzzles, lim } });
      const give = () => { if (next >= puzzles.length) { void w.terminate(); return; } w.postMessage(next++); };
      w.on('message', (m: any) => {
        if (m.ready) return give();
        results.push(m);
        const now = Date.now();
        if (now - lastPrint > 2000) {
          lastPrint = now;
          const ok = results.filter((r) => r.ok).length;
          process.stdout.write(`\r  ${name}: ${results.length}/${puzzles.length}  çözülen %${((100 * ok) / results.length).toFixed(1)}   `);
        }
        give();
      });
      w.on('error', (e) => { console.log('\niş parçacığı hatası: ' + e.message); });
      w.on('exit', () => { if (--alive === 0) resolve(); });
    }
  });
  const sec = (Date.now() - t0) / 1000;
  const byIdx = new Map(results.map((r) => [r.i, r]));
  const agg = (pred: (p: Puzzle) => boolean) => {
    let n = 0, ok = 0;
    puzzles.forEach((p, i) => { if (pred(p) && byIdx.has(i)) { n++; if (byIdx.get(i)!.ok) ok++; } });
    return { n, ok, oran: n ? +((100 * ok) / n).toFixed(1) : 0 };
  };
  const total = agg(() => true);
  const themes = new Map<string, number>();
  for (const p of puzzles) for (const t of p.themes) themes.set(t, (themes.get(t) ?? 0) + 1);
  const temalar = [...themes.entries()].filter(([, c]) => c >= 15).map(([t]) => ({ tema: tema(t), kod: t, ...agg((p) => p.themes.includes(t)) })).sort((a, b) => a.oran - b.oran);
  const araliklar = BUCKETS.map(([, , n]) => ({ aralik: n, ...agg((p) => p.rating > 0 && bucketOf(p.rating) === n) })).filter((x) => x.n > 0);
  const withKacin = puzzles.map((p, i) => ({ p, r: byIdx.get(i) })).filter((x) => x.p.kacin?.length && x.r);
  const avoidedRate = withKacin.length ? +((100 * withKacin.filter((x) => x.r!.avoided).length) / withKacin.length).toFixed(1) : undefined;
  const kacirilan = puzzles.map((p, i) => ({ p, r: byIdx.get(i) })).filter((x) => x.r && !x.r.ok)
    .map(({ p, r }) => ({ id: p.id, url: p.url, puan: p.rating, temalar: p.themes.map(tema), adim: r!.step, motor: r!.got, beklenen: r!.exp, kacinilmasi: p.kacin, fen: p.fen }));
  const budget = lim.ms > 0 ? `${lim.ms} ms` : `${lim.nodes.toLocaleString('tr-TR')} düğüm`;
  const out = {
    motor, set, butce: budget, tarih: new Date().toISOString(), sure_sn: Math.round(sec),
    toplam: total, ...(avoidedRate !== undefined ? { hatayi_tekrarlamama_orani: avoidedRate } : {}),
    puan_araliklari: araliklar, temalar, ortalama_dugum: Math.round(results.reduce((s, r) => s + r.nodes, 0) / Math.max(1, results.length)),
    kacirilan,
  };
  mkdirSync(path.join(HERE, 'sonuclar'), { recursive: true });
  const file = path.join(HERE, 'sonuclar', `bulmaca-${name}-${set}.json`);
  writeFileSync(file + '.tmp', JSON.stringify(out, null, 1));
  renameSync(file + '.tmp', file);

  console.log(`\r\n■ ${name} — ${set} seti, hamle başına ${budget}: ${total.ok}/${total.n} çözüldü (%${total.oran})${avoidedRate !== undefined ? `, eski hatayı tekrarlamama %${avoidedRate}` : ''}, ${sec.toFixed(0)} sn`);
  if (araliklar.length > 1) console.log('  Puan aralığı:  ' + araliklar.map((a) => `${a.aralik} %${a.oran}`).join('  |  '));
  if (temalar.length) {
    console.log('  En zayıf temalar:');
    for (const t of temalar.slice(0, 8)) console.log(`    %${String(t.oran).padStart(5)}  ${t.tema} (${t.n})`);
    console.log('  En güçlü temalar:');
    for (const t of temalar.slice(-4).reverse()) console.log(`    %${String(t.oran).padStart(5)}  ${t.tema} (${t.n})`);
  }
  console.log(`  Ayrıntı ve kaçırılan bulmacalar: ${path.relative(HERE, file)}`);
  return { motor: name, set, budget, n: total.n, solved: total.ok, rate: total.oran, avoidedRate, sec };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
  const all = (k: string) => args.flatMap((a, i) => (a === '--' + k && args[i + 1] ? [args[i + 1]] : []));
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const threads = Math.max(1, Number(opt('is') ?? Math.min(3, Math.max(1, cpus - 2))));
  const count = Number(opt('adet') ?? 0);
  const lim: Lim = { nodes: Number(opt('dugum') ?? 100000), ms: Number(opt('ms') ?? 0) };
  const set = opt('set') ?? args.find((a) => ['lichess', 'hatalarimiz', 'hepsi'].includes(a)) ?? 'lichess';
  const abs = (p: string) => (path.isAbsolute(p) ? p : path.join(HERE, p));
  const motors = (all('motor').length ? all('motor') : ['motorlar/cv-nnue2.mjs']).map(abs);
  mkdirSync(DIR, { recursive: true });
  const lichessFile = path.join(DIR, 'lichess.json');
  if (args.includes('--indir') || (set !== 'hatalarimiz' && !existsSync(lichessFile))) {
    const ps = await download(count || 5000);
    writeFileSync(lichessFile, JSON.stringify(ps));
    if (args.includes('--indir') && !all('motor').length && set === 'lichess' && !args.includes('lichess')) return;
  }
  let puzzles: Puzzle[] = [];
  if (set === 'lichess' || set === 'hepsi') puzzles.push(...(JSON.parse(readFileSync(lichessFile, 'utf8')) as Puzzle[]));
  if (set === 'hatalarimiz' || set === 'hepsi') {
    const f = path.join(DIR, 'hatalarimiz.json');
    if (!existsSync(f)) {
      if (set === 'hatalarimiz') { console.log('bulmaca/hatalarimiz.json yok. Önce Analiz-Topla-Baslat.bat ile Lichess analizlerini topla.'); return; }
    } else puzzles.push(...(JSON.parse(readFileSync(f, 'utf8')) as Puzzle[]));
  }
  if (count > 0 && !args.includes('--indir') && puzzles.length > count) {
    // Puan aralıklarını koruyarak eşit aralıklı alt örnek
    const step = puzzles.length / count;
    puzzles = Array.from({ length: count }, (_, k) => puzzles[Math.floor(k * step)]);
  }
  for (const m of motors) if (!existsSync(m)) { console.log(`✘ motor dosyası yok: ${m}`); return; }
  console.log(`Bulmaca testi: ${puzzles.length} bulmaca, ${motors.length} motor, ${threads} iş parçacığı, hamle başına ${lim.ms > 0 ? lim.ms + ' ms' : lim.nodes.toLocaleString('tr-TR') + ' düğüm'}.`);
  const sums: Summary[] = [];
  for (const m of motors) sums.push(await runMotor(m, set, puzzles, lim, threads));
  if (sums.length > 1) {
    console.log('\nKarşılaştırma:');
    for (const s of sums) console.log(`  ${s.motor.padEnd(22)} %${String(s.rate).padStart(5)}  (${s.solved}/${s.n})${s.avoidedRate !== undefined ? `  hatayı tekrarlamama %${s.avoidedRate}` : ''}`);
  }
  const stamp = new Date().toLocaleString('tr-TR');
  for (const s of sums) {
    try { appendFileSync(path.join(HERE, 'sonuclar', 'bulmaca-ozet.txt'), `${stamp}  ${s.motor}  ${s.set}  ${s.budget}  %${s.rate} (${s.solved}/${s.n})${s.avoidedRate !== undefined ? `  tekrarlamama %${s.avoidedRate}` : ''}\n`); } catch {}
  }
}

if (isMainThread && !process.env.BULMACA_NO_MAIN) {
  main().catch((e) => { console.log('\n✘ ' + (e as Error).message); process.exitCode = 1; });
}
