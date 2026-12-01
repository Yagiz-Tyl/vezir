// Oynanmış maçlardaki her hamleyi bağımsız kâhinle denetler.
//   tsx tools/blunders.ts --depth 4 --threshold 150 /tmp/arena/a.json [...]
// Bir hamle "hata" sayılır: kâhinin (derinlik d + sakin arama) en iyi hamlesine göre ≥ threshold cp malzeme/mat kaybı.
import { readFileSync } from 'node:fs';
import { Position } from '../src/chess/position.ts';
import { parseUciMove } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';
import { Oracle } from './oracle.ts';

const argv = process.argv.slice(2);
const opt = (k: string, d: number) => { const i = argv.indexOf('--' + k); return i >= 0 ? Number(argv[i + 1]) : d; };
const depth = opt('depth', 4);
const thr = opt('threshold', 150);
const skip = opt('skip', 8); // açılış hamlelerini (kitap) atla
const files = argv.filter((a, i) => a.endsWith('.json') && argv[i - 1]?.startsWith('--') === false || a.endsWith('.json') && i === 0);
const stats = { a: { moves: 0, blunders: 0, loss: 0 }, b: { moves: 0, blunders: 0, loss: 0 } };
const examples: string[] = [];
const t0 = Date.now();
for (const f of files) {
  const d = JSON.parse(readFileSync(f, 'utf8'));
  for (const g of d.games as { aWhite: boolean; moves: string[]; idx: number }[]) {
    const pos = Position.fromFen(START_FEN);
    for (let ply = 0; ply < g.moves.length; ply++) {
      const m = parseUciMove(pos, g.moves[ply])!;
      if (ply >= skip) {
        const whiteMoved = ply % 2 === 0;
        const side = whiteMoved === g.aWhite ? 'a' : 'b';
        const fen = pos.toFen();
        const o = new Oracle(Position.fromFen(fen));
        const r = o.loss(m, depth);
        stats[side].moves++;
        if (r.loss >= thr) {
          stats[side].blunders++;
          stats[side].loss += Math.min(r.loss, 1500);
          if (side === (process.env.SIDE ?? "b") && examples.length < 60) examples.push(`${side} oyun${g.idx} ply${ply} ${g.moves[ply]} kayıp=${r.loss} fen=${fen}`);
        }
      }
      pos.makeMove(m);
    }
  }
}
console.log(JSON.stringify({ depth, thr, a: stats.a, b: stats.b, sec: Math.round((Date.now() - t0) / 1000) }));
for (const e of examples) console.log(e);
