import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/state/settingsCore.ts';

test('ayar doğrulama: bozuk/kötü niyetli depo verisi varsayılanlara döner', () => {
  for (const raw of [null, 42, 'x', [], { __proto__: { strength: 'deep' } }]) assert.deepEqual(sanitizeSettings(raw), DEFAULT_SETTINGS);
  const s = sanitizeSettings({
    strength: 'ultra', boardTheme: '<script>', arrows: 'evet', book: 0, model: 'x"; DROP', apiKey: 'a b\\n', extra: 1,
  });
  assert.deepEqual(s, DEFAULT_SETTINGS);
  assert.equal('extra' in s, false);
});

test('ayar doğrulama: geçerli değerler korunur', () => {
  const s = sanitizeSettings({ strength: 'deep', boardTheme: 'ahsap', arrows: false, rememberKey: true, model: 'claude-haiku-5-5', apiKey: 'sk-ant-test_123' });
  assert.equal(s.strength, 'deep');
  assert.equal(s.boardTheme, 'ahsap');
  assert.equal(s.arrows, false);
  assert.equal(s.rememberKey, true);
  assert.equal(s.model, 'claude-haiku-5-5');
  assert.equal(s.apiKey, 'sk-ant-test_123');
});

test('varsayılan: anahtar kalıcı saklanmaz', () => {
  assert.equal(DEFAULT_SETTINGS.rememberKey, false);
  assert.equal(DEFAULT_SETTINGS.apiKey, '');
});
