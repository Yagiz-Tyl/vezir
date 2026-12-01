// Kayıp oyun analizi: botun kaybettiği (ve istenirse berabere kaldığı) Lichess oyunlarını kendi motorumuzla
// inceler, oyunu kaybettiren hamleleri bulur ve evreye/saate göre özetler.
//   node kayip-analiz.mjs bot-oyunlar.pgn [--bot CLAUDE_BOT-1] [--dugum 300000] [--beraberlik] [--is 4]
// Çıktı: ekrana özet + kayip-analiz.md (her oyunun kritik hatası, daha iyi hamle ve Lichess bağlantısı).
import { writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Engine } from '../cengine/dist/cv-engine.mjs';
import { moveToSan, moveToUci, parseSan, parseUciMove } from '../src/chess/notation.ts';
import { Position } from '../src/chess/position.ts';
import { START_FEN } from '../src/chess/types.ts';

interface Game { id: string; white: string; black: string; result: string; opening: string; tc: string; sans: string[]; clocks: (number | null)[]; fen: string }
interface Job { gi: number; fen: string; uci: string[]; nodes: number }

/** Konum değerlendirmesi, sıradaki taraf açısından (mat = ±100000 - mesafe). */
function evaluate(e: Engine, fen: string, moves: string[], nodes: number): { cp: number; best: string | null } {
  e.setPosition(fen, moves);
  let cp = 0;
  const r = e.search({ maxNodes: nodes, movetimeMs: 60_000 }, (l) => { cp = l.score.mate != null ? Math.sign(l.score.mate) * (100_000 - Math.abs(l.score.mate)) : (l.score.cp ?? 0); });
  if (!r.bestmove) { // mat ya da pat
    const legal = e.legal();
    cp = legal.length === 0 && e.inCheck() ? -100_000 : 0;
  }
  return { cp, best: r.bestmove };
}

if (!isMainThread) {
  const e = new Engine();
  parentPort!.on('message', (j: Job & { ply: number }) => {
    e.clear();
    const r = evaluate(e, j.fen, j.uci, j.nodes);
    parentPort!.postMessage({ gi: j.gi, ply: j.ply, ...r });
  });
} else {
  const args = process.argv.slice(2);
  const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const file = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? 'bot-oyunlar.pgn';
  const BOT = opt('--bot', 'CLAUDE_BOT-1');
  const NODES = Number(opt('--dugum', '300000'));
  const WITH_DRAWS = args.includes('--beraberlik');
  const THREADS = Math.max(1, Number(opt('--is', String(Math.max(1, os.cpus().length - 1)))));

  // ---- PGN okuma
  const games: Game[] = [];
  for (const chunk of readFileSync(file, 'utf8').split(/\n(?=\[Event )/)) {
    const tag = (k: string) => new RegExp(`\\[${k} "([^"]*)"\\]`).exec(chunk)?.[1] ?? '';
    const body = chunk.replace(/^\[[A-Za-z]+ "[^"]*"\]\s*$/gm, '');
    const sans: string[] = [], clocks: (number | null)[] = [];
    const re = /(\d+\.+\s*)?([NBRQKO][^\s{}]*|[a-h][^\s{}]*)\s*(\{[^}]*\})?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(body))) {
      const san = m[2];
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) break;
      sans.push(san);
      const c = m[3] && /%clk (\d+):(\d+):(\d+)/.exec(m[3]);
      clocks.push(c ? +c[1] * 3600 + +c[2] * 60 + +c[3] : null);
    }
    if (!sans.length) continue;
    games.push({ id: tag('GameId'), white: tag('White'), black: tag('Black'), result: tag('Result'), opening: tag('Opening'), tc: tag('TimeControl'), sans, clocks, fen: tag('FEN') || START_FEN });
  }
  const isLoss = (g: Game) => (g.white === BOT && g.result === '0-1') || (g.black === BOT && g.result === '1-0');
  const isDraw = (g: Game) => (g.white === BOT || g.black === BOT) && g.result === '1/2-1/2';
  const pick = games.filter((g) => isLoss(g) || (WITH_DRAWS && isDraw(g)));
  console.log(`${games.length} oyun okundu; incelenecek: ${pick.length} (${pick.filter(isLoss).length} kayıp${WITH_DRAWS ? `, ${pick.filter(isDraw).length} beraberlik` : ''}); düğüm/konum ${NODES}, ${THREADS} iş parçacığı`);

  // ---- Her oyunda her konum (oyun sonuna kadar) değerlendirilecek
  const uciOf: string[][] = [];
  const jobs: (Job & { ply: number })[] = [];
  pick.forEach((g, gi) => {
    const p = Position.fromFen(g.fen);
    const ucis: string[] = [];
    for (const s of g.sans) { const mv = parseSan(p, s); if (mv === null) break; ucis.push(moveToUci(mv)); p.makeMove(mv); }
    uciOf[gi] = ucis;
    for (let ply = 0; ply <= ucis.length; ply++) jobs.push({ gi, ply, fen: g.fen, uci: ucis.slice(0, ply), nodes: NODES });
  });
  const evals: { cp: number; best: string | null }[][] = pick.map((_, gi) => new Array(uciOf[gi].length + 1));
  const t0 = Date.now();
  let done = 0;
  await new Promise<void>((resolve) => {
    let next = 0, busy = 0;
    const self = fileURLToPath(import.meta.url);
    for (let w = 0; w < Math.min(THREADS, jobs.length); w++) {
      const wk = new Worker(self);
      const feed = () => { if (next < jobs.length) { busy++; wk.postMessage(jobs[next++]); } else { void wk.terminate(); if (busy === 0 && next >= jobs.length) resolve(); } };
      wk.on('message', (r: { gi: number; ply: number; cp: number; best: string | null }) => {
        busy--; evals[r.gi][r.ply] = { cp: r.cp, best: r.best }; done++;
        if (done % 200 === 0) process.stdout.write(`\r  ${done}/${jobs.length} konum (${Math.round((Date.now() - t0) / 1000)} sn)`);
        if (done === jobs.length) resolve();
        feed();
      });
      feed();
    }
  });
  process.stdout.write('\n');

  // ---- Kritik hata: botun hamlesinden sonra kendi açısından değerlendirmenin en çok düştüğü an
  // (oyun hâlâ dengedeyken ya da biz öndeyken; zaten kaybedilmiş konumdaki hatalar sayılmaz)
  const clamp = (x: number) => Math.max(-1500, Math.min(1500, x));
  const nonPawnMaterial = (p: Position) => p.toFen().split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length;
  type Crit = { g: Game; ply: number; moveNo: string; played: string; better: string; before: number; after: number; drop: number; phase: string; clock: number | null; url: string };
  const crits: Crit[] = [];
  pick.forEach((g, gi) => {
    const me = g.white === BOT ? 0 : 1;
    const ev = evals[gi];
    let worst: Crit | null = null;
    const p = Position.fromFen(g.fen);
    for (let ply = 0; ply < uciOf[gi].length; ply++) {
      const mv = parseUciMove(p, uciOf[gi][ply])!;
      const ours = p.turn === me;
      if (ours && ev[ply] && ev[ply + 1]) {
        const before = clamp(ev[ply].cp), after = clamp(-ev[ply + 1].cp);
        const drop = before - after;
        if (before > -250 && drop >= 120 && ev[ply].best !== uciOf[gi][ply] && (!worst || drop > worst.drop)) {
          const better = ev[ply].best ? (() => { const b = parseUciMove(p, ev[ply].best!); return b === null ? ev[ply].best! : moveToSan(p, b); })() : '?';
          const moveNum = Math.floor(ply / 2) + 1;
          const npm = nonPawnMaterial(p);
          const phase = moveNum <= 12 ? 'açılış' : npm <= 6 ? 'oyun sonu' : 'orta oyun';
          worst = { g, ply, moveNo: `${moveNum}${ply % 2 ? '...' : '.'}`, played: g.sans[ply], better, before, after, drop, phase, clock: g.clocks[ply] ?? null, url: `https://lichess.org/${g.id}${me ? '/black' : ''}#${ply + 1}` };
        }
      }
      p.makeMove(mv);
    }
    if (worst) crits.push(worst);
  });

  // Değerlendirmenin bizim açımızdan ilk kez -1,00'in altına düştüğü (ve bir daha toparlanmadığı) evre
  const slide = new Map<string, number>();
  let at12 = 0, n12 = 0;
  pick.forEach((g, gi) => {
    const me = g.white === BOT ? 0 : 1;
    const ours = (ply: number) => { const e = evals[gi][ply]; if (!e) return 0; const cp = clamp(e.cp); return (ply % 2 === 0) === (me === 0) ? cp : -cp; };
    if (evals[gi].length > 24) { at12 += ours(24); n12++; }
    let first = -1;
    for (let ply = evals[gi].length - 1; ply >= 0; ply--) { if (ours(ply) < -100) first = ply; else break; }
    if (first < 0) return;
    const p = Position.fromFen(g.fen);
    for (let i = 0; i < first; i++) p.makeMove(parseUciMove(p, uciOf[gi][i])!);
    const mn = Math.floor(first / 2) + 1;
    const ph = mn <= 12 ? 'açılış (1-12. hamle)' : nonPawnMaterial(p) <= 6 ? 'oyun sonu' : 'orta oyun';
    slide.set(ph, (slide.get(ph) ?? 0) + 1);
  });
  const byPhase = new Map<string, number>();
  for (const c of crits) byPhase.set(c.phase, (byPhase.get(c.phase) ?? 0) + 1);
  const lowClock = crits.filter((c) => c.clock != null && c.clock < 30).length;
  const byOpp = new Map<string, number>();
  for (const c of crits) { const o = c.g.white === BOT ? c.g.black : c.g.white; byOpp.set(o, (byOpp.get(o) ?? 0) + 1); }
  const noCrit = pick.length - crits.length;
  const fmt = (x: number) => (Math.abs(x) >= 1400 ? (x > 0 ? 'kazanıyor' : 'kaybediyor') : `${x > 0 ? '+' : ''}${(x / 100).toFixed(2)}`);

  const lines: string[] = [];
  lines.push(`# Kayıp oyun analizi (${new Date().toISOString().slice(0, 10)})`, '');
  lines.push(`- İncelenen: ${pick.length} oyun (${file}), motor: C/WASM ${NODES} düğüm/konum`);
  lines.push(`- Konumun kalıcı olarak kötüleştiği (-1,00 altına düşüp toparlanmadığı) evre: ${[...slide].map(([k, v]) => `${k} ${v}`).join(', ') || '—'}`);
  lines.push(`- 12. hamlede ortalama değerlendirme (bizim açımızdan): ${n12 ? (at12 / n12 / 100).toFixed(2) : '—'}`);
  lines.push(`- Kritik hatanın evresi: ${[...byPhase].map(([k, v]) => `${k} ${v}`).join(', ') || '—'}`);
  lines.push(`- Kritik hata anında saat 30 sn'nin altında: ${lowClock}/${crits.length}`);
  lines.push(`- Belirgin tek hata bulunmayan (yavaş yavaş kaybedilen ya da baştan kötü) oyun: ${noCrit}`);
  lines.push(`- Rakipler: ${[...byOpp].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`, '');
  lines.push('| Oyun | Rakip | Açılış | Hamle | Oynanan | Daha iyi | Önce → sonra | Evre | Saat |', '|---|---|---|---|---|---|---|---|---|');
  for (const c of crits.sort((a, b) => b.drop - a.drop)) {
    const o = c.g.white === BOT ? c.g.black : c.g.white;
    lines.push(`| [${c.g.id}](${c.url}) | ${o} | ${c.g.opening.split(':')[0]} | ${c.moveNo} | ${c.played} | ${c.better} | ${fmt(c.before)} → ${fmt(c.after)} | ${c.phase} | ${c.clock ?? '?'} sn |`);
  }
  const out = lines.join('\n') + '\n';
  writeFileSync(opt('--cikti', 'kayip-analiz.md'), out);
  console.log(out);
}
