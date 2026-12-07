import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Position } from '../src/chess/position.ts';
import {
  checkMove, dailyIndex, dayNumber, groupByLevel, levelOf, nextPractice, parsePuzzles, recordDaily, recordSolved,
  sanitizeProgress, streakOf, validPuzzle,
} from '../src/puzzle/puzzles.ts';

const data = parsePuzzles(readFileSync(new URL('../public/bulmaca/bulmacalar.txt', import.meta.url), 'utf8'));

test('bulmaca dosyası: her seviyede yeterli ve hepsi geçerli', () => {
  const g = groupByLevel(data);
  assert.ok(g.kolay.length > 300 && g.orta.length > 300 && g.zor.length > 300, JSON.stringify({ k: g.kolay.length, o: g.orta.length, z: g.zor.length }));
  for (const p of data.slice(0, 400)) assert.ok(validPuzzle(p), p.id);
  assert.equal(levelOf(1299), 'kolay');
  assert.equal(levelOf(1300), 'orta');
  assert.equal(levelOf(1900), 'zor');
});

test('günün bulmacası: aynı gün aynı, ardışık günler bir yıl boyunca tekrarsız', () => {
  const n = 1240;
  assert.equal(dailyIndex(n, 20_000, 'kolay'), dailyIndex(n, 20_000, 'kolay'));
  const seen = new Set<number>();
  for (let d = 0; d < 365; d++) seen.add(dailyIndex(n, 20_000 + d, 'kolay'));
  assert.equal(seen.size, 365);
  assert.notEqual(dailyIndex(n, 20_000, 'kolay'), dailyIndex(n, 20_000, 'orta'));
  assert.equal(dayNumber(new Date(2026, 11, 6, 23, 59)), dayNumber(new Date(2026, 11, 6, 0, 1)));
});

test('hamle kontrolü: beklenen hamle, alternatif mat ve yanlış hamle', () => {
  // Son sıra matı: Rd8# tek çözüm değil (Re8 de mat değil) — beklenen hamle d1d8
  const p = { id: 'x', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: ['d1d8'], rating: 600, themes: ['mateIn1'] };
  const pos = Position.fromFen(p.fen);
  assert.equal(checkMove(p, 0, pos, 'd1d8'), 'solved');
  assert.equal(checkMove(p, 0, pos, 'd1d7'), 'wrong');
  // İki hamlelik çözümde ilk doğru hamle "correct"
  const p2 = { ...p, moves: ['d1d7', 'g8f8', 'd7d8'] };
  assert.equal(checkMove(p2, 0, pos, 'd1d7'), 'correct');
  // Beklenmeyen ama mat eden hamle kabul
  assert.equal(checkMove(p2, 0, pos, 'd1d8'), 'solved');
});

test('seri ve ilerleme', () => {
  assert.equal(streakOf([10, 11, 12], 12), 3);
  assert.equal(streakOf([10, 11, 12], 13), 3); // bugün henüz çözülmedi: seri sürüyor
  assert.equal(streakOf([10, 11, 12], 14), 0);
  let pr = sanitizeProgress({ level: 'zor', dailyDays: [5, 5, 'x', 4], bestStreak: 1, solved: ['abc', '<script>'] });
  assert.deepEqual(pr, { level: 'zor', dailyDays: [4, 5], bestStreak: 1, solved: ['abc'] });
  pr = recordDaily(pr, 6);
  assert.equal(pr.bestStreak, 3);
  assert.equal(recordDaily(pr, 6), pr);
  pr = recordSolved(pr, 'abc');
  assert.deepEqual(pr.solved, ['abc']);
  assert.equal(sanitizeProgress('çöp').level, 'orta');
  const list = data.slice(0, 3);
  const nx = nextPractice(list, [list[0].id, list[1].id], [], () => 0);
  assert.equal(nx?.id, list[2].id);
});
