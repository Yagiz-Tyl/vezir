// Gece testi: kuyruktaki motor adaylarını tüm çekirdeklerde eski sürüme karşı oynatır; sonuçları dosyaya yazar.
// Claude'a bağlanmaz, ağ kullanmaz. Paketlenmiş hâli: gece-test.mjs (Node 18+).
//
//   node gece-test.mjs                    → kuyruk.json'daki bitmemiş testleri sırayla çalıştırır
//   node gece-test.mjs --is 12            → 12 iş parçacığı (varsayılan: mantıksal çekirdek − 4)
//   node gece-test.mjs --bitis 08:30      → saat 08:30'da durur (yarım test kaydedilir, sonra kaldığı yerden sürer)
//
// kuyruk.json:
//   { "testler": [ { "ad": "lmr-19", "eski": "motorlar/base.mjs", "yeni": "motorlar/lmr19.mjs",
//                    "ms": 100, "enCok": 6000, "sprt": [0, 5] } ] }
//   Taraf başına ayar: "eskiMs"/"yeniMs" (hamle süresi, yoksa "ms"), "eskiContempt"/"yeniContempt" (santipiyon,
//   beraberliği kendi açısından bu kadar kötü sayar; zayıf rakip taklidi için süre farkıyla birlikte kullanılır).
//   İş parçacığı karşılaştırması: "eskiIs": 4, "yeniIs": 11 (aynı SMP motor dosyası iki tarafta da verilebilir).
//   Bu alanlardan biri 1'den büyükse oyunlar tek tek oynanır (--is yok sayılır), motorlar oyunlar boyunca yaşar
//   ve her oyunun başında temizlenir; motor dosyası SMP derlemesi olmalı (cv-engine-smp.mjs gibi).
// Sonuçlar: sonuclar/<ad>.json (her birkaç saniyede bir güncellenir) ve sonuclar/ozet.txt.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { moveToUci, parseUciMove } from '../src/chess/notation.ts';
import { Position } from '../src/chess/position.ts';
import { START_FEN } from '../src/chess/types.ts';
import { Searcher } from '../src/engine/search.ts';
import { OPENING_LINES } from './openings.ts';

type R = 'a' | 'b' | 'draw'; // a = eski, b = yeni
interface Job { gi: number; ms: number; msA?: number; msB?: number; cA?: number; cB?: number }
interface Done { gi: number; r: R; reason: string; plies: number; nps: number }

const HERE = path.dirname(fileURLToPath(import.meta.url));
const L = OPENING_LINES.length;

// ------------------------------------------------------------------ Oyun (worker içinde)
interface Eng { Position: any; Searcher: any }

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Oyun numarasından açılış: tur 0'da kitap hattı, sonraki turlarda hattın sonuna tohumlu birkaç makul hamle. */
function openingFor(gi: number, referee: Searcher): string[] {
  const round = Math.floor(gi / (2 * L));
  const i = Math.floor(gi / 2) % L;
  const line = [...OPENING_LINES[i]];
  if (round === 0) return line;
  const rnd = mulberry(round * 1000 + i + 17);
  const pos = Position.fromFen(START_FEN);
  for (const u of line) pos.makeMove(parseUciMove(pos, u)!);
  for (let k = 0; k < 4; k++) {
    if (pos.status().kind !== 'ongoing') break;
    const best = new Map<number, { cp: number; mv: string }>();
    referee.clear();
    referee.search(pos, { maxDepth: 12, movetimeMs: 1e9, multipv: 4, maxNodes: 4000 }, (l: any) => {
      best.set(l.multipv, { cp: l.score.mate !== undefined ? (l.score.mate > 0 ? 9999 : -9999) : l.score.cp, mv: l.pv[0] });
    });
    const arr = [...best.entries()].sort((x, y) => x[0] - y[0]).map((e) => e[1]);
    if (!arr.length) break;
    const ok = arr.filter((e) => Math.abs(e.cp) < 400 && arr[0].cp - e.cp <= 60);
    const pick = (ok.length ? ok : [arr[0]])[Math.floor(rnd() * (ok.length || 1))];
    pos.makeMove(parseUciMove(pos, pick.mv)!);
    line.push(pick.mv);
  }
  return line;
}

function playGame(gi: number, ms: number, A: Eng, B: Eng, referee: Searcher, kept?: { a: any; b: any }, side: { msA?: number; msB?: number; cA?: number; cB?: number } = {}): Done {
  const aWhite = gi % 2 === 0;
  const line = openingFor(gi, referee);
  const pos = Position.fromFen(START_FEN);
  const seen = new Map<string, number>();
  const bump = () => { const k = pos.key(); seen.set(k, (seen.get(k) ?? 0) + 1); };
  bump();
  for (const u of line) { pos.makeMove(parseUciMove(pos, u)!); bump(); }
  const sa = kept ? kept.a : new A.Searcher(), sb = kept ? kept.b : new B.Searcher();
  if (kept) { sa.clear?.(); sb.clear?.(); } // yeni örnekle aynı: temiz transpozisyon tablosu ve geçmiş
  let nodes = 0, spent = 0;
  const done = (r: R, reason: string, plies: number): Done => ({ gi, r, reason, plies, nps: spent > 0 ? Math.round(nodes / (spent / 1000)) : 0 });
  let winStreak = 0, winSign = 0, drawStreak = 0;
  for (let ply = line.length; ply < 240; ply++) {
    const st = pos.status();
    if (st.kind === 'checkmate') return done((st.winner === 0) === aWhite ? 'a' : 'b', 'mat', ply);
    if (st.kind !== 'ongoing') return done('draw', st.kind === 'draw' ? st.reason : st.kind, ply);
    if (seen.get(pos.key())! >= 3) return done('draw', 'tekrar', ply);
    const whiteToMove = pos.turn === 0;
    const aToMove = whiteToMove === aWhite;
    const eng = aToMove ? A : B;
    const pr = eng.Position.parseFen(pos.toFen());
    if (!pr.ok) throw new Error('FEN okunamadı');
    let lastScore = 0, lastDepth = -1, lastNodes = 0;
    const t0 = performance.now();
    const s = aToMove ? sa : sb;
    const c = aToMove ? side.cA : side.cB;
    if (c !== undefined) s.setContempt?.(c);
    const res = s.search(pr.position, { maxDepth: 40, movetimeMs: (aToMove ? side.msA : side.msB) ?? ms, multipv: 1 }, (l: any) => {
      if (l.multipv === 1 && l.depth >= lastDepth) {
        lastDepth = l.depth;
        lastScore = l.score.mate !== undefined ? (l.score.mate > 0 ? 30000 : -30000) : l.score.cp;
        lastNodes = l.nodes ?? lastNodes;
      }
    });
    spent += performance.now() - t0; nodes += (res as { nodes?: number }).nodes ?? lastNodes;
    if (!res.bestmove) return done('draw', 'hamle yok', ply);
    const m = parseUciMove(pos, res.bestmove);
    if (m == null || !pos.legalMoves().some((x) => moveToUci(x) === res.bestmove)) return done(aToMove ? 'b' : 'a', 'YASADIŞI ' + res.bestmove, ply);
    pos.makeMove(m);
    bump();
    const whiteScore = whiteToMove ? lastScore : -lastScore;
    const sign = whiteScore > 900 ? 1 : whiteScore < -900 ? -1 : 0;
    if (sign !== 0 && sign === winSign) winStreak++;
    else { winStreak = sign !== 0 ? 1 : 0; winSign = sign; }
    if (winStreak >= 6) return done((winSign === 1) === aWhite ? 'a' : 'b', 'ilan-üstünlük', ply);
    drawStreak = Math.abs(whiteScore) < 12 && ply > 70 ? drawStreak + 1 : 0;
    if (drawStreak >= 16) return done('draw', 'ilan-denge', ply);
  }
  return done('draw', 'uzun', 240);
}

if (!isMainThread && (workerData as { role?: string } | null)?.role === 'gece') {
  const { a, b, aIs, bIs } = workerData as { a: string; b: string; aIs?: number; bIs?: number };
  const A = (await import(pathToFileURL(a).href)) as Eng;
  const B = (await import(pathToFileURL(b).href)) as Eng;
  const referee = new Searcher();
  // Çok iş parçacıklı motorlar bir kez kurulur (yardımcı Worker'lar her oyunda yeniden açılmasın)
  let kept: { a: any; b: any } | undefined;
  if ((aIs ?? 1) > 1 || (bIs ?? 1) > 1) {
    kept = { a: new A.Searcher(), b: new B.Searcher() };
    const okA = (aIs ?? 1) > 1 ? await kept.a.startThreads?.(aIs) : true;
    const okB = (bIs ?? 1) > 1 ? await kept.b.startThreads?.(bIs) : true;
    if (!okA || !okB) { parentPort!.postMessage({ gi: -1, r: 'draw', reason: 'HATA iş parçacıkları açılamadı (motor SMP derlemesi mi?)', plies: 0, nps: 0 }); }
  }
  parentPort!.on('message', (j: Job) => {
    try { parentPort!.postMessage(playGame(j.gi, j.ms, A, B, referee, kept, j)); }
    catch (e) { parentPort!.postMessage({ gi: j.gi, r: 'draw', reason: 'HATA ' + (e as Error).message, plies: 0, nps: 0 }); }
  });
  parentPort!.postMessage({ ready: true });
}

// ------------------------------------------------------------------ İstatistik
export function stats(w: number, l: number, d: number, sprt?: [number, number]) {
  const n = w + l + d;
  const s = n ? (w + d / 2) / n : 0.5;
  const v = n ? (w * (1 - s) ** 2 + l * s ** 2 + d * (0.5 - s) ** 2) / n : 0.25;
  const elo = (x: number) => (x <= 0 ? -999 : x >= 1 ? 999 : -400 * Math.log10(1 / x - 1));
  const se = n ? Math.sqrt(v / n) : 0.5;
  const out = { n, score: s, elo: elo(s), err95: (elo(Math.min(0.999, s + 1.96 * se)) - elo(Math.max(0.001, s - 1.96 * se))) / 2, llr: 0, lower: 0, upper: 0 };
  if (sprt && n > 0 && v > 0) {
    const p = (e: number) => 1 / (1 + 10 ** (-e / 400));
    const s0 = p(sprt[0]), s1 = p(sprt[1]);
    out.llr = (n * (s1 - s0) * (2 * s - s0 - s1)) / (2 * v);
    out.lower = Math.log(0.05 / 0.95); out.upper = Math.log(0.95 / 0.05);
  }
  return out;
}

// ------------------------------------------------------------------ Ana akış
interface Test {
  ad: string; eski: string; yeni: string; ms?: number; enCok?: number; sprt?: [number, number]; eskiIs?: number; yeniIs?: number;
  eskiMs?: number; yeniMs?: number; eskiContempt?: number; yeniContempt?: number;
}

async function runTest(t: Test, threads: number, deadline: number | null): Promise<'bitti' | 'durduruldu'> {
  const smp = (t.eskiIs ?? 1) > 1 || (t.yeniIs ?? 1) > 1;
  if (smp) threads = 1; // motorlar çekirdekleri kendileri kullanıyor: aynı anda tek oyun
  const file = path.join(HERE, 'sonuclar', t.ad + '.json');
  const ms = t.ms ?? 100;
  const max = t.enCok ?? 4000;
  const prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (prev?.durum && prev.durum !== 'sürüyor' && prev.durum !== 'durduruldu') return 'bitti';
  const results: [number, R][] = prev?.sonuclar ?? [];
  const doneIdx = new Set(results.map((x) => x[0]));
  const reasons: Record<string, number> = prev?.nedenler ?? {};
  let illegal = prev?.yasadisi ?? 0, errors = prev?.hatalar ?? 0;
  let npsSum = 0, npsN = 0;
  const count = () => {
    let w = 0, l = 0, d = 0;
    for (const [, r] of results) r === 'b' ? w++ : r === 'a' ? l++ : d++;
    return { w, l, d };
  };
  let state = 'sürüyor';
  const save = () => {
    const c = count();
    const st = stats(c.w, c.l, c.d, t.sprt);
    const body = {
      ad: t.ad, eski: t.eski, yeni: t.yeni, ...(smp ? { eskiIs: t.eskiIs ?? 1, yeniIs: t.yeniIs ?? 1 } : {}), ms,
      ...(t.eskiMs || t.yeniMs ? { eskiMs: t.eskiMs ?? ms, yeniMs: t.yeniMs ?? ms } : {}),
      ...(t.eskiContempt !== undefined || t.yeniContempt !== undefined ? { eskiContempt: t.eskiContempt ?? 0, yeniContempt: t.yeniContempt ?? 0 } : {}), enCok: max, sprt: t.sprt ?? null, durum: state, guncelleme: new Date().toISOString(),
      oyun: st.n, yeniGalibiyet: c.w, eskiGalibiyet: c.l, beraberlik: c.d, elo: +st.elo.toFixed(1), hata95: +st.err95.toFixed(1),
      llr: +st.llr.toFixed(2), sinirlar: [+st.lower.toFixed(2), +st.upper.toFixed(2)], yasadisi: illegal, hatalar: errors,
      ortalamaNps: npsN ? Math.round(npsSum / npsN) : null, nedenler: reasons, sonuclar: results,
    };
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file + '.tmp', JSON.stringify(body));
      renameSync(file + '.tmp', file);
    } catch {
      try { writeFileSync(file, JSON.stringify(body)); } catch { /* dosya o an başka programca açık olabilir; sonraki kayıtta yazılır */ }
    }
    return st;
  };
  const abs = (p: string) => (path.isAbsolute(p) ? p : path.join(HERE, p));
  for (const p of [t.eski, t.yeni]) if (!existsSync(abs(p))) { console.log(`✘ ${t.ad}: motor dosyası yok: ${p}`); state = 'hata'; save(); return 'bitti'; }

  let next = 0;
  const nextGi = () => { while (doneIdx.has(next)) next++; return next++; };
  let stopping = false;
  const stopCheck = () => {
    const c = count();
    const st = stats(c.w, c.l, c.d, t.sprt);
    if (t.sprt && st.n >= 100 && st.llr >= st.upper) { state = 'kabul'; return true; }
    if (t.sprt && st.n >= 100 && st.llr <= st.lower) { state = 'red'; return true; }
    if (results.length >= max) { state = 'bitti'; return true; }
    if (deadline && Date.now() >= deadline) { state = 'durduruldu'; return true; }
    if (illegal > 0) { state = 'yasadışı-hamle'; return true; }
    return false;
  };
  let lastSave = 0, lastPrint = 0;
  const self = fileURLToPath(import.meta.url);
  console.log(`\n▶ ${t.ad}: ${t.yeni}${smp ? ` × ${t.yeniIs ?? 1} iş parçacığı` : ''} (yeni) – ${t.eski}${smp ? ` × ${t.eskiIs ?? 1} iş parçacığı` : ''} (eski), hamle başına ${ms} ms, en çok ${max} oyun${t.sprt ? `, SPRT [${t.sprt}]` : ''}, ${smp ? 'aynı anda 1 oyun' : `${threads} iş parçacığı`}${results.length ? `, ${results.length} oyundan devam` : ''}`);
  await new Promise<void>((resolveAll) => {
    let alive = threads;
    for (let k = 0; k < threads; k++) {
      const w = new Worker(self, { workerData: { role: 'gece', a: abs(t.eski), b: abs(t.yeni), aIs: t.eskiIs ?? 1, bIs: t.yeniIs ?? 1 } });
      const give = () => {
        if (stopping || stopCheck()) { stopping = true; void w.terminate(); return; }
        const gi = nextGi();
        if (gi >= max + threads * 4) { stopping = true; void w.terminate(); return; }
        w.postMessage({ gi, ms, msA: t.eskiMs, msB: t.yeniMs, cA: t.eskiContempt, cB: t.yeniContempt } satisfies Job);
      };
      w.on('message', (m: Done & { ready?: boolean }) => {
        if (m.ready) return give();
        if (m.gi < 0) { errors++; console.log(`\n✘ ${m.reason}`); state = 'hata'; stopping = true; void w.terminate(); return; }
        {
          results.push([m.gi, m.r]); doneIdx.add(m.gi);
          const key = m.reason.startsWith('YASADIŞI') ? 'yasadışı' : m.reason.startsWith('HATA') ? 'hata' : m.reason;
          reasons[key] = (reasons[key] ?? 0) + 1;
          if (key === 'yasadışı') { illegal++; console.log(`\n✘ oyun ${m.gi}: ${m.r === 'a' ? 'yeni' : 'eski'} motor yasadışı hamle oynadı (${m.reason})`); }
          if (key === 'hata') { errors++; console.log(`\n✘ oyun ${m.gi}: ${m.reason}`); }
          if (m.nps) { npsSum += m.nps; npsN++; }
        }
        const now = Date.now();
        if (now - lastSave > 5000) { lastSave = now; save(); }
        if (now - lastPrint > 3000) {
          lastPrint = now;
          const c = count(); const st = stats(c.w, c.l, c.d, t.sprt);
          process.stdout.write(`\r  ${st.n} oyun  yeni +${c.w} −${c.l} =${c.d}  Elo ${st.elo >= 0 ? '+' : ''}${st.elo.toFixed(1)} ± ${st.err95.toFixed(1)}${t.sprt ? `  LLR ${st.llr.toFixed(2)} (${st.lower.toFixed(2)}..${st.upper.toFixed(2)})` : ''}   `);
        }
        give();
      });
      w.on('error', (e: Error) => { errors++; console.log('\niş parçacığı hatası: ' + e.message); });
      w.on('exit', () => { if (--alive === 0) resolveAll(); });
    }
  });
  if (state === 'sürüyor') state = 'durduruldu';
  const st = save();
  const c = count();
  const line = `${new Date().toLocaleString('tr-TR')}  ${t.ad}: ${state.toUpperCase()}  ${st.n} oyun  yeni +${c.w} −${c.l} =${c.d}  Elo ${st.elo >= 0 ? '+' : ''}${st.elo.toFixed(1)} ± ${st.err95.toFixed(1)}${t.sprt ? `  LLR ${st.llr.toFixed(2)}` : ''}${illegal ? `  YASADIŞI ${illegal}` : ''}`;
  console.log('\n' + line);
  try { appendFileSync(path.join(HERE, 'sonuclar', 'ozet.txt'), line + '\n'); } catch { /* yok say */ }
  return state === 'durduruldu' ? 'durduruldu' : 'bitti';
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opt = (k: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const threads = Math.max(1, Number(opt('is') ?? process.env.GECE_IS ?? Math.max(1, cpus - 4)));
  let deadline: number | null = null;
  const b = opt('bitis');
  if (b && /^\d{1,2}:\d{2}$/.test(b)) {
    const [h, m] = b.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    deadline = d.getTime();
  }
  const qf = path.join(HERE, opt('kuyruk') ?? 'kuyruk.json');
  if (!existsSync(qf)) { console.log('kuyruk.json bulunamadı; yapılacak test yok.'); return; }
  console.log(`Gece testi: ${cpus} mantıksal çekirdek, ${threads} iş parçacığı kullanılacak${deadline ? `, bitiş ${new Date(deadline).toLocaleTimeString('tr-TR')}` : ''}.`);
  // Kuyruk her testten sonra yeniden okunur: gece boyunca yeni test eklenebilir
  const tried = new Set<string>();
  let stopped = false;
  for (;;) {
    const q = JSON.parse(readFileSync(qf, 'utf8')) as { testler: Test[] };
    const t = q.testler.find((x) => !tried.has(x.ad));
    if (!t) break;
    tried.add(t.ad);
    if ((await runTest(t, threads, deadline)) === 'durduruldu') { stopped = true; break; }
  }
  console.log(stopped ? '\nBitiş saati geldi. Yarım kalan test bir sonraki çalıştırmada kaldığı yerden sürer. Sonuçlar "sonuclar" klasöründe.'
    : '\nKuyruk bitti. Sonuçlar "sonuclar" klasöründe.');
}

if (isMainThread && !process.env.GECE_NO_MAIN) void main();
