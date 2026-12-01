// Taktik seti madenciliği + motor testi.
//  Oyun konumlarından: bağımsız kâhin (malzeme, tam genişlik, d=4) için TEK en iyi hamle ikinciden ≥ MARGIN cp iyiyse konum "taktik".
//  Motor bu konumlarda (uygulama bütçeleriyle) o hamleyi buluyor mu?
//   tsx tools/tactics.ts --margin 250 --nodes 100000,300000 --stride 4 --max 60 files...
import { readFileSync } from 'node:fs';
import { Position } from '../src/chess/position.ts';
import { moveToUci, moveToSan, parseUciMove } from '../src/chess/notation.ts';
import { START_FEN } from '../src/chess/types.ts';
import { Searcher } from '../src/engine/search.ts';
import { Oracle } from './oracle.ts';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const margin = Number(opt('margin', '250'));
const budgets = opt('nodes', '100000,300000').split(',').map(Number);
const stride = Number(opt('stride', '4'));
const maxPos = Number(opt('max', '60'));
const [sk, sn] = opt('shard', '0/1').split('/').map(Number);
const files = argv.filter((a) => a.endsWith('.json'));

const seen = new Set<string>();
const cands: string[] = [];
for (const f of files) for (const g of JSON.parse(readFileSync(f, 'utf8')).games as { moves: string[] }[]) {
  const p = Position.fromFen(START_FEN);
  for (let i = 0; i < g.moves.length; i++) {
    p.makeMove(parseUciMove(p, g.moves[i])!);
    if (i >= 14 && i % stride === 0 && p.status().kind === 'ongoing') {
      const k = p.toFen().split(' ').slice(0, 4).join(' ');
      if (!seen.has(k)) { seen.add(k); cands.push(p.toFen()); }
    }
  }
}
// kâhin yavaş: kaba bir ön süzme yok, tam genişlik d=4
const tactics: { fen: string; best: string; margin: number; san: string }[] = [];
const t0 = Date.now();
let scanned = 0;
for (let i = sk; i < cands.length && tactics.length < maxPos; i += sn) {
  const fen = cands[i]; scanned++;
  const pos = Position.fromFen(fen);
  const vals = [...new Oracle(Position.fromFen(fen)).rootValues(4).entries()].sort((a, b) => b[1] - a[1]);
  if (vals.length < 2) continue;
  const gap = vals[0][1] - vals[1][1];
  if (gap >= margin && Math.abs(vals[0][1]) < 50000) tactics.push({ fen, best: moveToUci(vals[0][0]), margin: gap, san: moveToSan(pos, vals[0][0]) });
}
console.error(`taranan ${scanned}, taktik ${tactics.length}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);

const s = new Searcher();
for (const nodes of budgets) {
  let found = 0; const missed: string[] = [];
  for (const t of tactics) {
    s.clear();
    const o = s.search(Position.fromFen(t.fen), { maxDepth: 40, movetimeMs: 1e9, multipv: 1, maxNodes: nodes }, () => {});
    if (o.bestmove === t.best) found++; else missed.push(`${t.fen} | kâhin ${t.san} (+${t.margin}) | motor ${o.bestmove}`);
  }
  console.log(JSON.stringify({ nodes, positions: tactics.length, found, rate: tactics.length ? +(found / tactics.length).toFixed(3) : 0 }));
  for (const m of missed.slice(0, 8)) console.log('  KAÇIRILAN: ' + m);
}
