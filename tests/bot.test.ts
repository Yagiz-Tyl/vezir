import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.CV_BOT_NO_MAIN = '1';
const { thinkTime } = await import('../bot/lichess-bot.ts');

test('bot süre yönetimi: makul, sınırlı ve süreyi aşmaz', () => {
  const blitz = thinkTime(180_000, 2_000, 10); // 3+2, açılış
  assert.ok(blitz > 3_000 && blitz < 10_000, String(blitz));
  for (const [rem, inc] of [[1_000, 0], [5_000, 0], [30_000, 0], [600_000, 5_000], [200, 0]]) {
    const t = thinkTime(rem, inc, 60);
    assert.ok(t >= 30, `en az 30 ms: ${t}`);
    assert.ok(t <= Math.max(30, rem * 0.1), `kalan sürenin %10'unu aşmaz: ${rem} → ${t}`);
  }
  assert.ok(thinkTime(600_000, 0, 0) < thinkTime(600_000, 0, 80), 'oyun ilerledikçe hamle başına daha çok süre');
});

test('bot süre yönetimi: 3+2 oyunda 2 sn gecikmeyle bile 90. hamlede saat 15 sn üstünde kalır', () => {
  for (const lat of [300, 1000, 2000]) {
    let R = 180_000;
    for (let mv = 0; mv < 90; mv++) R = R - (mv < 6 ? 0 : thinkTime(R, 2000, mv * 2, lat)) - lat + 2000;
    assert.ok(R > 15_000, `gecikme ${lat}: kalan ${R}`);
  }
});

test('ponder isabetinde ek süre: önceden düşünülen süre düşülür, en az bütçenin %20si', async () => {
  const { ponderHitExtra } = await import('../bot/lichess-bot.ts');
  assert.equal(ponderHitExtra(1000, 0), 1000);
  assert.equal(ponderHitExtra(1000, 300), 700);
  assert.equal(ponderHitExtra(1000, 5000), 200);
  assert.ok(ponderHitExtra(5000, 4500) >= 1000);
});

test('yeni süre planı: yumuşak ≤ sert, sert kalan sürenin %25\'ini aşmaz', async () => {
  const { timePlan, contemptFor } = await import('../bot/lichess-bot.ts');
  const old = timePlan(180_000, 2_000, 10, 300, 'old');
  assert.equal(old.soft, 0);
  const p = timePlan(180_000, 2_000, 10, 300, 'new');
  assert.ok(p.soft > old.hard * 0.9 && p.soft <= p.hard, JSON.stringify([p, old]));
  for (const [rem, inc] of [[1_000, 0], [5_000, 0], [30_000, 0], [600_000, 5_000], [200, 0], [8_000, 2_000]]) {
    const q = timePlan(rem, inc, 60, 300, 'new');
    assert.ok(q.soft >= 20 && q.soft <= q.hard, JSON.stringify(q));
    if (rem > 2_000) assert.ok(q.hard <= Math.max(30, rem * 0.25), `sert sınır ${q.hard} / ${rem}`);
  }
  assert.equal(contemptFor(120_000, 20_000), 40);
  assert.equal(contemptFor(30_000, 20_000), 0);
  assert.equal(contemptFor(120_000, 60_000), 0);
});
