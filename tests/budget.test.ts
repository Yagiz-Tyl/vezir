import { test } from 'node:test';
import assert from 'node:assert/strict';
import { builtinBudget } from '../src/engine/manager.ts';

test('dahili motor bütçesi cihaz hızıyla ölçeklenir ve sınırlıdır', () => {
  const slow = builtinBudget('balanced', 50_000);
  const fast = builtinBudget('balanced', 500_000);
  assert.ok(fast.nodes > slow.nodes * 8, `${fast.nodes} vs ${slow.nodes}`);
  assert.equal(builtinBudget('fast', 250_000).nodes, 380_000);
  assert.ok(builtinBudget('deep', 250_000).nodes > builtinBudget('balanced', 250_000).nodes * 3);
  // çok yavaş / çok hızlı cihazda sınırlar
  assert.ok(builtinBudget('fast', 1_000).nodes >= 150_000);
  assert.ok(builtinBudget('deep', 1e9).nodes <= 30_000_000);
  // aynı hız → aynı bütçe (tekrarlanabilir karar)
  assert.deepEqual(builtinBudget('deep', 275_000), builtinBudget('deep', 275_000));
});
