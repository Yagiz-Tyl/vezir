// NNUE eğitim verisi üretici (gece boyunca masaüstünde çalışır). Claude'a bağlanmaz, ağ kullanmaz.
//   node veri-uret.mjs                 → mantıksal çekirdek − 4 iş parçacığı, Ctrl+C / pencere kapatınca durur
//   node veri-uret.mjs --is 4 --bitis 08:30 --dugum 5000
// Çıktı: veri/veri-<tarih>-<n>.bin (32 baytlık kayıtlar; cengine/datagen.h). Dosyalar eğitim için Claude'a verilir.
import { appendFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Engine, hasNet } from '../cengine/dist/cv-engine.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

if (!isMainThread) {
  const { file, nodes, seed } = workerData as { file: string; nodes: number; seed: number };
  const e = new Engine() as unknown as { ex: Record<string, (...a: number[]) => number> & { memory: WebAssembly.Memory } };
  e.ex.cv_dg_seed(seed);
  let pending: Buffer[] = [], pendingN = 0, games = 0;
  for (;;) {
    const n = e.ex.cv_dg_game(nodes);
    games++;
    if (n > 0) {
      const ptr = e.ex.cv_dg_buf();
      pending.push(Buffer.from(new Uint8Array(e.ex.memory.buffer, ptr, n * 32)));
      pendingN += n;
    }
    if (games % 25 === 0) {
      if (pending.length) appendFileSync(file, Buffer.concat(pending));
      parentPort!.postMessage({ positions: pendingN, games: 25 });
      pending = []; pendingN = 0;
    }
  }
} else {
  const args = process.argv.slice(2);
  const opt = (k: string) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const threads = Math.max(1, Number(opt('is') ?? Math.max(1, cpus - 4)));
  const nodes = Number(opt('dugum') ?? 5000);
  let deadline: number | null = null;
  const b = opt('bitis');
  if (b && /^\d{1,2}:\d{2}$/.test(b)) {
    const [h, m] = b.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    deadline = d.getTime();
  }
  const dir = path.join(HERE, 'veri');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  console.log(`Veri üretimi: ${threads} iş parçacığı, hamle başına ${nodes} düğüm, değerlendirme: ${hasNet() ? 'NNUE' : 'el yapımı'}${deadline ? `, bitiş ${new Date(deadline).toLocaleTimeString('tr-TR')}` : ''}. Çıktı: ${dir}`);
  let total = 0, games = 0;
  const t0 = Date.now();
  const workers: Worker[] = [];
  for (let k = 0; k < threads; k++) {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { file: path.join(dir, `veri-${stamp}-${k}.bin`), nodes, seed: Date.now() % 1e9 + k * 7919 + Math.floor(Math.random() * 1e6) } });
    w.on('message', (m: { positions: number; games: number }) => { total += m.positions; games += m.games; });
    w.on('error', (e) => console.log('\niş parçacığı hatası: ' + e.message));
    workers.push(w);
  }
  const timer = setInterval(() => {
    const s = (Date.now() - t0) / 1000;
    process.stdout.write(`\r  ${games} oyun, ${total.toLocaleString('tr-TR')} konum, ${Math.round(total / s)} konum/sn   `);
    if (deadline && Date.now() >= deadline) {
      clearInterval(timer);
      console.log(`\nBitiş saati geldi. Toplam ${total.toLocaleString('tr-TR')} konum "veri" klasöründe.`);
      for (const w of workers) void w.terminate();
    }
  }, 5000);
}
