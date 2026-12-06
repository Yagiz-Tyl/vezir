// Uygulamanın bulmaca dosyasını üretir: bulmaca testinin Lichess seti (bulmaca/lichess.json, CC0) → public/bulmaca/bulmacalar.txt
//   npx tsx tools/bulmaca-uygulama.ts <lichess.json> [çıktı]
// Her bulmaca doğrulanır (çözümün tüm hamleleri yasal olmalı); çok uzun çözümler (11 yarım hamleden fazla) alınmaz.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { groupByLevel, validPuzzle, type Puzzle } from '../src/puzzle/puzzles.ts';

const [src, out = 'public/bulmaca/bulmacalar.txt'] = process.argv.slice(2);
if (!src) {
  console.error('kullanım: npx tsx tools/bulmaca-uygulama.ts <lichess.json> [çıktı]');
  process.exit(1);
}
const raw = JSON.parse(readFileSync(src, 'utf8')) as (Puzzle & { url?: string })[];
const ok: Puzzle[] = [];
let bad = 0;
for (const r of raw) {
  const p: Puzzle = { id: String(r.id), fen: r.fen, moves: r.moves, rating: Math.round(r.rating), themes: r.themes ?? [] };
  if (!/^[A-Za-z0-9]{1,12}$/.test(p.id) || p.moves.length > 11 || !validPuzzle(p)) {
    bad++;
    continue;
  }
  ok.push(p);
}
ok.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const lines = ok.map((p) => [p.id, p.fen, p.moves.join(' '), p.rating, p.themes.join(' ')].join('|'));
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `# Lichess açık bulmaca veritabanı (CC0) · https://database.lichess.org/#puzzles · kimlik|FEN|çözüm|puan|temalar\n${lines.join('\n')}\n`);
const g = groupByLevel(ok);
console.log(`${ok.length} bulmaca yazıldı (${bad} atlandı) → ${out}: kolay ${g.kolay.length}, orta ${g.orta.length}, zor ${g.zor.length}`);
