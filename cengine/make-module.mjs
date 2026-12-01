// Tek dosyalık motor modülü üretir: node make-module.mjs motor.wasm [ag.nnue] çıktı.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const [wasm, a2, a3] = process.argv.slice(2);
const net = a3 ? a2 : null, out = a3 ?? a2;
const src = readFileSync(new URL('./wasm-engine.mjs', import.meta.url), 'utf8');
const b64 = (p) => readFileSync(p).toString('base64');
const body = `// ÜRETİLDİ (cengine/make-module.mjs). Chess Vision C/WASM motoru${net ? ' + NNUE' : ''}. GPL-3.0-or-later\n` + src +
  `\nconst __d = (s) => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };\n` +
  `setup(__d("${b64(wasm)}"), ${net ? `__d("${b64(net)}")` : 'null'});\n`;
writeFileSync(out, body);
console.log(out, (body.length / 1024).toFixed(0) + ' KB');
