import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChessClock, formatClock, moveBudgetMs, timeControlById } from '../src/play/timeControl.ts';
import { chooseMove, humanDelayMs, LEVELS, searchLimits } from '../src/play/botLevel.ts';
import type { EngineInfo } from '../src/engine/types.ts';

test('saat: ilk hamleden sonra başlar, artış eklenir, süre biten bayrak düşer', () => {
  const c = new ChessClock(timeControlById('3+2'));
  assert.equal(c.timeLeft(0, 0), 180_000);
  c.press(0, 1000); // beyazın ilk hamlesi: saat çalışmıyordu, süre düşmez, artış eklenmez
  assert.equal(c.timeLeft(0, 1000), 180_000);
  assert.equal(c.active, 1);
  c.press(1, 6000); // siyah 5 sn düşündü, +2 sn
  assert.equal(c.timeLeft(1, 6000), 177_000);
  assert.equal(c.timeLeft(0, 16_000), 170_000); // beyazın saati akıyor
  assert.equal(c.flagged(16_000), null);
  assert.equal(c.flagged(6000 + 180_000), 0);
  c.stop(10_000);
  assert.equal(c.active, null);
  assert.equal(c.timeLeft(0, 99_999), 176_000);
});

test('saat: süresiz modda hiç akmaz', () => {
  const c = new ChessClock(timeControlById('none'));
  c.press(0, 0);
  c.press(1, 50_000);
  assert.equal(c.timeLeft(0, 1e9), Infinity);
  assert.equal(c.flagged(1e9), null);
});

test('saat gösterimi', () => {
  assert.equal(formatClock(180_000), '3:00');
  assert.equal(formatClock(65_000), '1:05');
  assert.equal(formatClock(9_450), '0:09.4');
  assert.equal(formatClock(-5), '0:00.0');
});

test('düşünme bütçesi süreye duyarlı: bullet hızlı, uzun oyun derin, zaman sıkıntısında artışla yaşar', () => {
  const bullet = moveBudgetMs(60_000, 0, 10);
  const blitz = moveBudgetMs(180_000, 2_000, 10);
  const rapid = moveBudgetMs(600_000, 5_000, 10);
  assert.ok(bullet < blitz && blitz < rapid, `${bullet} ${blitz} ${rapid}`);
  assert.ok(bullet <= 1_600);
  assert.ok(moveBudgetMs(5_000, 2_000, 80) <= 1_200);
  assert.ok(moveBudgetMs(500, 0, 80) >= 30);
  assert.ok(moveBudgetMs(100_000, 0, 20) <= 10_000); // kalan sürenin %10'u
});

const line = (uci: string, cp: number | null, mate?: number): EngineInfo => ({
  id: 1, depth: 10, multipv: 1, score: mate !== undefined ? { mate } : { cp: cp ?? 0 }, pv: [uci], nodes: 0, nps: 0, timeMs: 0,
});
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

test('bot seviyesi: tam güç hep en iyiyi oynar', () => {
  const ls = [line('e2e4', 30), line('d2d4', 25), line('a2a3', -40)];
  for (let i = 0; i < 20; i++) assert.equal(chooseMove(ls, 'tam'), 'e2e4');
});

test('bot seviyesi: kolay bazen ikinci seçeneği oynar, kötü hamleyi pay dışında bırakır', () => {
  const ls = [line('e2e4', 30), line('d2d4', 0), line('a2a3', -400)];
  const picks = new Set<string>();
  for (let i = 0; i < 200; i++) picks.add(chooseMove(ls, 'kolay', seq(0.9, i / 200))!);
  assert.ok(picks.has('e2e4') && picks.has('d2d4'));
  assert.ok(!picks.has('a2a3'));
});

test('bot seviyesi: mat varsa orta ve zor kaçırmaz, mat yiyen hamle seçilmez', () => {
  const ls = [line('d1h5', null, 2), line('e2e4', 50), line('g2g4', null, -1)];
  assert.equal(chooseMove(ls, 'orta', seq(0.99)), 'd1h5');
  assert.equal(chooseMove(ls, 'zor', seq(0.5)), 'd1h5');
  for (let i = 0; i < 50; i++) assert.notEqual(chooseMove([line('a', 0), line('b', null, -1)], 'kolay', seq(0.01, i / 50)), 'b');
});

test('arama sınırları ve bekleme', () => {
  assert.deepEqual(searchLimits('tam', 2000), { movetimeMs: 2000, maxNodes: undefined, multipv: 1 });
  assert.equal(searchLimits('kolay', null).maxNodes, LEVELS.kolay.nodes);
  assert.ok(LEVELS.kolay.nodes < LEVELS.orta.nodes && LEVELS.orta.nodes < LEVELS.zor.nodes);
  assert.equal(humanDelayMs('tam', 1000), 0);
  assert.ok(humanDelayMs('kolay', 200, () => 1) <= 100);
});
