// Texel ayarı: self-play oyunlarından sakin konumlar + oyun sonuçları → değerlendirme parametrelerini
// koordinat inişi ile ayarla (sigmoid hatasını azalt).
//   tsx tools/texel.ts --out /tmp/texel/params.json [--sweeps 12] [--every 3] games1.json games2.json ...
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { Position } from '../src/chess/position.ts';
import { parseUciMove } from '../src/chess/notation.ts';
import { FLAG_CAPTURE, START_FEN, moveFlags, movePromo } from '../src/chess/types.ts';
import { PARAMS, evaluate, refreshParams } from '../src/engine/eval.ts';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const files = argv.filter((a, i) => a.endsWith('.json') && argv[i - 1] !== '--out' && argv[i - 1] !== '--init');
const sweeps = Number(opt('sweeps', '12'));
const every = Number(opt('every', '3'));
const outPath = opt('out', '/tmp/texel/params.json');
const initPath = opt('init', '');
const lambda = Number(opt('lambda', '3e-7'));

// --- Veri
const boards: Int8Array[] = [];
const turns: number[] = [];
const results: number[] = [];
const gameOf: number[] = [];
let gid = 0;
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const g of d.games as { aWhite: boolean; result: 'a' | 'b' | 'draw'; moves: string[] }[]) {
    const wr = g.result === 'draw' ? 0.5 : (g.result === 'a') === g.aWhite ? 1 : 0;
    const p = Position.fromFen(START_FEN);
    for (let i = 0; i < g.moves.length; i++) {
      const m = parseUciMove(p, g.moves[i]);
      if (m === null) break;
      p.makeMove(m);
      if (i < 8 || i % every !== 0) continue;
      if (moveFlags(m) & FLAG_CAPTURE || movePromo(m)) continue; // sakin değil
      if (p.inCheck()) continue;
      boards.push(p.board.slice());
      turns.push(p.turn);
      results.push(wr);
      gameOf.push(gid);
    }
    gid++;
  }
}
const N = boards.length;
console.error(`oyun ${gid}, konum ${N}`);
const scratch = Position.fromFen(START_FEN);
function whiteEval(i: number): number {
  scratch.board.set(boards[i]);
  scratch.turn = turns[i] as 0 | 1;
  // şah kareleri
  for (let s = 0; s < 128; s++) { if (s & 0x88) continue; const v = boards[i][s]; if ((v & 7) === 6) scratch.kingSq[v >> 3] = s; }
    scratch.rebuildLists();
  const e = evaluate(scratch);
  return turns[i] === 0 ? e : -e;
}
const train: number[] = [], valid: number[] = [];
for (let i = 0; i < N; i++) (gameOf[i] % 5 === 4 ? valid : train).push(i);

let cache = new Float64Array(N);
function computeAll(): void { for (let i = 0; i < N; i++) cache[i] = whiteEval(i); }
function err(idx: number[], K: number): number {
  let s = 0;
  for (const i of idx) { const q = 1 / (1 + Math.pow(10, (-K * cache[i]) / 400)); const d = results[i] - q; s += d * d; }
  return s / idx.length;
}
function bestK(): number {
  let lo = 0.2, hi = 3.0;
  for (let it = 0; it < 40; it++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (err(train, m1) < err(train, m2)) hi = m2; else lo = m1;
  }
  return (lo + hi) / 2;
}

// --- Parametre kümesi ve başlangıç tohumları (yeni terimler)
if (initPath) Object.assign(PARAMS, JSON.parse(readFileSync(initPath, 'utf8')));
else Object.assign(PARAMS, { storm_3: 4, storm_4: 8, storm_5: 12 });
const PRIOR: Record<string, number> = { ...PARAMS };
const STEP: Record<string, number> = {};
for (const k of Object.keys(PARAMS)) {
  STEP[k] = k.startsWith('mat_') ? 6 : k.startsWith('pst_') ? 6 : k.startsWith('pass_') ? 3 : 1;
  if (k === 'tempo') STEP[k] = 2;
  if (k === 'unstop') STEP[k] = 20;
}
const FROZEN = new Set<string>();

refreshParams();
computeAll();
const K = bestK();
function reg(): number { let r = 0; for (const k of Object.keys(PARAMS)) { const d = (PARAMS[k] - PRIOR[k]) / STEP[k]; r += d * d; } return lambda * r; }
function obj(): number { return err(train, K) + reg(); }
let best = obj();
console.error(`K=${K.toFixed(3)}  eğitim hatası ${best.toFixed(6)}  doğrulama ${err(valid, K).toFixed(6)}`);

function trial(k: string, delta: number): boolean {
  const old = PARAMS[k];
  PARAMS[k] = old + delta;
  if (PARAMS[k] < 0 && !k.startsWith('pst_')) { PARAMS[k] = old; return false; }
  const pr = PRIOR[k];
  if ((k.startsWith('pst_') || k.startsWith('passed_')) && (PARAMS[k] < 40 || PARAMS[k] > 200)) { PARAMS[k] = old; return false; }
  if (k.startsWith('mat_') && pr > 0 && (PARAMS[k] < pr * 0.7 || PARAMS[k] > pr * 1.4)) { PARAMS[k] = old; return false; }
  refreshParams();
  computeAll();
  const e = obj();
  if (e < best - 1e-9) { best = e; return true; }
  PARAMS[k] = old;
  return false;
}
mkdirSync(path.dirname(outPath), { recursive: true });
for (let sw = 0; sw < sweeps; sw++) {
  let improved = 0;
  for (const k of Object.keys(PARAMS)) {
    if (FROZEN.has(k)) continue;
    const st = STEP[k];
    let moved = false;
    while (trial(k, st)) { moved = true; improved++; }
    if (!moved) while (trial(k, -st)) { moved = true; improved++; }
  }
  refreshParams(); computeAll();
  console.error(`tur ${sw + 1}: iyileşen ${improved}  eğitim ${best.toFixed(6)}  doğrulama ${err(valid, K).toFixed(6)}`);
  writeFileSync(outPath, JSON.stringify(PARAMS, null, 1));
  if (improved === 0) break;
}
console.log(JSON.stringify(PARAMS));
