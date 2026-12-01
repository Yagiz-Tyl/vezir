// UCI adaptörünün durum makinesi: sahte bir Worker ile (tarayıcı gerekmeden).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UciBackend } from '../src/engine/uciBackend.ts';
import type { EngineInfo } from '../src/engine/types.ts';

type Mode = 'normal' | 'hang' | 'fail';

class FakeWorker {
  static all: FakeWorker[] = [];
  static mode: Mode = 'normal';
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  terminated = false;
  log: string[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private searching = false;
  private multipv = 1;
  private hang = false;

  constructor(public url: string) {
    FakeWorker.all.push(this);
    if (FakeWorker.mode === 'fail') queueMicrotask(() => this.onerror?.());
  }

  private emit(line: string): void {
    if (FakeWorker.mode === 'fail') return;
    if (!this.terminated) queueMicrotask(() => !this.terminated && this.onmessage?.({ data: line }));
  }

  private finish(): void {
    if (this.timer) clearInterval(this.timer);
    this.searching = false;
    this.emit('bestmove e2e4 ponder e7e5');
  }

  postMessage(cmd: string): void {
    if (this.terminated) return;
    this.log.push(cmd);
    if (cmd === 'uci') {
      this.emit('uciok');
    } else if (cmd === 'isready') {
      this.emit('readyok');
    } else if (cmd.startsWith('setoption name MultiPV')) {
      this.multipv = Number(cmd.split(' ').pop());
    } else if (cmd.startsWith('go')) {
      this.searching = true;
      this.hang = FakeWorker.mode === 'hang';
      let d = 0;
      this.timer = setInterval(() => {
        d++;
        for (let i = 1; i <= this.multipv; i++) {
          this.emit(`info depth ${d} seldepth ${d} multipv ${i} score cp ${20 + d} nodes ${d * 100} nps 1000 time ${d} pv e2e4 e7e5`);
        }
        if (!this.hang && d >= 3) this.finish();
      }, 5);
    } else if (cmd === 'stop') {
      if (this.searching && !this.hang) this.finish();
    }
  }

  terminate(): void {
    this.terminated = true;
    if (this.timer) clearInterval(this.timer);
  }
}

(globalThis as unknown as { Worker: unknown }).Worker = FakeWorker;

const req = (id: number, fen = 'startpos-fen') => ({ id, fen, depth: 10, movetimeMs: 1000, multipv: 2 });

test('başlatma: uci → Hash → isready; arama bestmove ile biter', async () => {
  FakeWorker.all = [];
  FakeWorker.mode = 'normal';
  const b = new UciBackend('/engine/fake.js', 'Fake');
  await b.init();
  const infos: EngineInfo[] = [];
  const r = await b.search(req(1), (i) => infos.push(i));
  assert.equal(r.cancelled, false);
  assert.equal(r.bestmove, 'e2e4');
  assert.ok(infos.length >= 4, 'MultiPV=2 ile her derinlikte iki hat');
  assert.deepEqual(new Set(infos.map((i) => i.multipv)), new Set([1, 2]));
  const log = FakeWorker.all[0].log;
  assert.equal(log[0], 'uci');
  assert.ok(log.includes('setoption name Hash value 32'));
  assert.ok(log.some((l) => l.startsWith('go depth 10 movetime 1000')));
  b.dispose();
});

test('yarış: arka arkaya aramalarda yalnızca sonuncusu tamamlanır, eskiler iptal olur', async () => {
  FakeWorker.all = [];
  FakeWorker.mode = 'normal';
  const b = new UciBackend('/engine/fake.js', 'Fake');
  await b.init();
  const stale: EngineInfo[] = [];
  const p1 = b.search(req(1), (i) => stale.push(i));
  const p2 = b.search(req(2), () => {});
  const p3 = b.search(req(3), () => {});
  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(r1.cancelled, true);
  assert.equal(r2.cancelled, true);
  assert.equal(r3.cancelled, false);
  assert.equal(r3.bestmove, 'e2e4');
  assert.ok(stale.every((i) => i.id === 1));
  b.dispose();
});

test('cancel(): çalışan arama iptal edilir ve sonraki arama temiz başlar', async () => {
  FakeWorker.all = [];
  FakeWorker.mode = 'normal';
  const b = new UciBackend('/engine/fake.js', 'Fake');
  await b.init();
  const p1 = b.search(req(1), () => {});
  await new Promise((r) => setTimeout(r, 8));
  b.cancel();
  assert.equal((await p1).cancelled, true);
  const r2 = await b.search(req(2), () => {});
  assert.equal(r2.cancelled, false);
  b.dispose();
});

test('motor stop\'a yanıt vermezse worker yeniden başlatılır ve bekleyen arama çalışır', async () => {
  FakeWorker.all = [];
  FakeWorker.mode = 'hang';
  const b = new UciBackend('/engine/fake.js', 'Fake');
  await b.init();
  const p1 = b.search(req(1), () => {});
  await new Promise((r) => setTimeout(r, 20));
  FakeWorker.mode = 'normal'; // yeniden başlayan motor sağlıklı
  const p2 = b.search(req(2), () => {});
  const r1 = await p1;
  assert.equal(r1.cancelled, true);
  const r2 = await p2;
  assert.equal(r2.cancelled, false, 'yeniden başlatma sonrası arama tamamlanmalı');
  assert.equal(r2.bestmove, 'e2e4');
  assert.equal(FakeWorker.all.length, 2, 'ikinci bir worker açılmış olmalı');
  assert.equal(FakeWorker.all[0].terminated, true);
  b.dispose();
});

test('betik yüklenemezse init hızlıca reddedilir (20 sn beklemez)', async () => {
  FakeWorker.all = [];
  FakeWorker.mode = 'fail';
  const b = new UciBackend('/engine/missing.js', 'Fake');
  const t0 = Date.now();
  await assert.rejects(b.init(), /başlatılamadı/);
  assert.ok(Date.now() - t0 < 1000);
  b.dispose();
  FakeWorker.mode = 'normal';
});
