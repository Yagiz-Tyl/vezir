// Kare-başına PST gradyan ayarı (Texel kaybı, Adam). Diğer parametreler sabit; doğrulama setinde erken durur.
//   tsx tools/psttune.ts --out src/engine/pstTuned.ts [--epochs 400] [--lr 0.6] [--l2 2e-6] oyunlar*.json
import { readFileSync, writeFileSync } from 'node:fs';
import { Position } from '../src/chess/position.ts';
import { parseUciMove } from '../src/chess/notation.ts';
import { FLAG_CAPTURE, START_FEN, moveFlags, movePromo } from '../src/chess/types.ts';
import { PST_ADJ_EG, PST_ADJ_MG, evaluate, refreshParams } from '../src/engine/eval.ts';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const files = argv.filter((a, i) => a.endsWith('.json') && !argv[i - 1]?.startsWith('--'));
const outPath = opt('out', '/tmp/pstTuned.ts');
const epochs = Number(opt('epochs', '400'));
const lr = Number(opt('lr', '0.6'));
const l2 = Number(opt('l2', '2e-6'));
const every = Number(opt('every', '2'));

// --- veri
const boards: Int8Array[] = [], turns: number[] = [], results: number[] = [], gameOf: number[] = [];
let gid = 0;
for (const f of files) for (const g of JSON.parse(readFileSync(f, 'utf8')).games as { aWhite: boolean; result: string; moves: string[] }[]) {
  const wr = g.result === 'draw' ? 0.5 : (g.result === 'a') === g.aWhite ? 1 : 0;
  const p = Position.fromFen(START_FEN);
  for (let i = 0; i < g.moves.length; i++) {
    const m = parseUciMove(p, g.moves[i]); if (m === null) break;
    p.makeMove(m);
    if (i < 8 || i % every !== 0 || moveFlags(m) & FLAG_CAPTURE || movePromo(m) || p.inCheck()) continue;
    boards.push(p.board.slice()); turns.push(p.turn); results.push(wr); gameOf.push(gid);
  }
  gid++;
}
const N = boards.length;
console.error(`oyun ${gid}, konum ${N}`);

// --- özellikler: her konum için (param indeksi, katsayı) listesi; param = t*64+i (mg) / 448 + t*64+i (eg)
const NP = 2 * 7 * 64;
const fStart = new Int32Array(N + 1);
const fIdx: number[] = [], fCoef: number[] = [];
for (let n = 0; n < N; n++) {
  fStart[n] = fIdx.length;
  const b = boards[n];
  let phase = 0;
  for (let s = 0; s < 128; s++) { if (s & 0x88) continue; const v = b[s]; if (v) phase += [0, 0, 1, 1, 2, 4, 0][v & 7]; }
  if (phase > 24) phase = 24;
  const wm = phase / 24, we = (24 - phase) / 24;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) continue;
    const v = b[s]; if (!v) continue;
    const t = v & 7, c = v >> 3;
    const r = s >> 4, f = s & 7;
    const i = (c === 0 ? r : 7 - r) * 8 + f;
    const sg = c === 0 ? 1 : -1;
    fIdx.push(t * 64 + i, 448 + t * 64 + i); fCoef.push(sg * wm, sg * we);
  }
}
fStart[N] = fIdx.length;
const FI = Int32Array.from(fIdx), FC = Float64Array.from(fCoef);

const scratch = Position.fromFen(START_FEN);
const base = new Float64Array(N);
function exactAll(): void {
  refreshParams();
  for (let n = 0; n < N; n++) {
    scratch.board.set(boards[n]); scratch.turn = turns[n] as 0 | 1;
    for (let s = 0; s < 128; s++) { if (s & 0x88) continue; const v = boards[n][s]; if ((v & 7) === 6) scratch.kingSq[v >> 3] = s; }
    scratch.rebuildLists();
    const e = evaluate(scratch);
    base[n] = turns[n] === 0 ? e : -e;
  }
}
// sürekli parametreler (tamsayıya yuvarlanıp tabloya yazılır); w0 = son exactAll() anındaki değerler
const w = new Float64Array(NP), w0 = new Float64Array(NP);
for (let t = 1; t < 7; t++) for (let i = 0; i < 64; i++) { w[t * 64 + i] = PST_ADJ_MG[t][i]; w[448 + t * 64 + i] = PST_ADJ_EG[t][i]; }
w0.set(w);
function approxEval(n: number): number {
  let e = base[n];
  for (let k = fStart[n]; k < fStart[n + 1]; k++) e += FC[k] * (w[FI[k]] - w0[FI[k]]);
  return e;
}
const isVal = (n: number) => gameOf[n] % 5 === 4;
let K = 1.0;
function loss(val: boolean): number {
  let s = 0, c = 0;
  for (let n = 0; n < N; n++) { if (isVal(n) !== val) continue; const q = 1 / (1 + Math.pow(10, (-K * approxEval(n)) / 400)); s += (results[n] - q) ** 2; c++; }
  return s / c;
}
function commit(): void {
  for (let t = 1; t < 7; t++) for (let i = 0; i < 64; i++) {
    // piyon 1. ve 8. yatayda olamaz
    if (t === 1 && (i < 8 || i >= 56)) { w[t * 64 + i] = 0; w[448 + t * 64 + i] = 0; }
    PST_ADJ_MG[t][i] = Math.round(w[t * 64 + i]); PST_ADJ_EG[t][i] = Math.round(w[448 + t * 64 + i]);
    w[t * 64 + i] = PST_ADJ_MG[t][i]; w[448 + t * 64 + i] = PST_ADJ_EG[t][i];
  }
  exactAll(); w0.set(w);
}
exactAll();
{ let lo = 0.3, hi = 2.5; for (let it = 0; it < 40; it++) { const a = lo + (hi - lo) / 3, b2 = hi - (hi - lo) / 3; K = a; const ea = loss(false); K = b2; if (ea < loss(false)) hi = b2; else lo = a; } K = (lo + hi) / 2; }
const v0 = loss(true);
console.error(`K=${K.toFixed(3)} eğitim ${loss(false).toFixed(6)} doğrulama ${v0.toFixed(6)}`);

const m1 = new Float64Array(NP), m2 = new Float64Array(NP), g = new Float64Array(NP);
const ln10 = Math.log(10);
let bestVal = v0, bestW = Float64Array.from(w), sinceBest = 0;
for (let ep = 1; ep <= epochs; ep++) {
  g.fill(0);
  let cnt = 0;
  for (let n = 0; n < N; n++) {
    if (isVal(n)) continue;
    const e = approxEval(n);
    const q = 1 / (1 + Math.pow(10, (-K * e) / 400));
    const dE = -2 * (results[n] - q) * q * (1 - q) * (K * ln10) / 400;
    for (let k = fStart[n]; k < fStart[n + 1]; k++) g[FI[k]] += dE * FC[k];
    cnt++;
  }
  for (let j = 0; j < NP; j++) {
    const gj = g[j] / cnt + 2 * l2 * w[j];
    m1[j] = 0.9 * m1[j] + 0.1 * gj; m2[j] = 0.999 * m2[j] + 0.001 * gj * gj;
    const mh = m1[j] / (1 - 0.9 ** ep), vh = m2[j] / (1 - 0.999 ** ep);
    w[j] -= (lr * mh) / (Math.sqrt(vh) + 1e-12 + 1e-9);
    if (w[j] > 80) w[j] = 80; else if (w[j] < -80) w[j] = -80;
  }
  if (ep % 25 === 0) {
    commit();
    const tv = loss(false), vv = loss(true);
    console.error(`epoch ${ep}: eğitim ${tv.toFixed(6)} doğrulama ${vv.toFixed(6)}`);
    if (vv < bestVal - 1e-7) { bestVal = vv; bestW = Float64Array.from(w); sinceBest = 0; } else if (++sinceBest >= 3) break;
  }
}
w.set(bestW); commit();
console.error(`en iyi doğrulama ${bestVal.toFixed(6)} (başlangıç ${v0.toFixed(6)})`);
const fmt = (arr: Int16Array[]) => '[\n' + arr.map((a, t) => '  [' + (t === 0 ? '' : Array.from(a).join(', ')) + ']').join(',\n') + ',\n]';
writeFileSync(outPath, `// Texel gradyan ayarıyla bulunan kare-başına PST düzeltmeleri (tools/psttune.ts üretir).\n// Dizin: [taş türü 1..6][kendi açısından yatay*8 + dosya]. Boş dizi = düzeltme yok.\nexport const PST_ADJ_MG_DATA: number[][] = ${fmt(PST_ADJ_MG)};\nexport const PST_ADJ_EG_DATA: number[][] = ${fmt(PST_ADJ_EG)};\n`);
console.error('yazıldı: ' + outPath);
