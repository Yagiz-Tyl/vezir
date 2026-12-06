// Tablo "beraberlik" derken bot hamleyi listeden körü körüne almaz: motor, kaybettiren hamleleri dışlayarak arar.
// (2026-12-05 id4TBrbY: +2 üstünken tablo konumuna girilince listedeki ilk beraberlik hamlesi oynanıp berabere kalındı.)
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync, rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
const FEN = '4k3/8/8/8/8/8/7r/K2RB3 w - - 0 1'; // K+R+F - K+R: tabloda beraberlik
const send = (res, o) => res.write(JSON.stringify(o) + '\n');
const seen = { moves: [], tbHits: 0 };
let ev = null, game = null;
const LOSING = ['a1a2', 'a1b1']; // şah kaleye yürürse kale alınır / mat
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    const p = url.pathname;
    if (p === '/standard') {
      seen.tbHits++;
      return res.end(JSON.stringify({ category: 'draw', moves: [
        { uci: 'd1d8', category: 'draw', dtz: 0, dtm: null }, // listede ilk beraberlik hamlesi (şah verir, kale değişir)
        { uci: 'e1c3', category: 'draw', dtz: 0, dtm: null },
        { uci: 'a1a2', category: 'win', dtz: 3, dtm: 9 },
        { uci: 'a1b1', category: 'win', dtz: 3, dtm: 9 },
      ] }));
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
    if (p === '/api/account') return res.end(JSON.stringify({ id: 'cvbot', username: 'CvBot', title: 'BOT' }));
    if (p.startsWith('/api/games/user/')) return res.end('');
    if (p === '/api/stream/event') { res.writeHead(200); ev = res; send(res, { type: 'gameStart', game: { gameId: 'g1' } }); return; }
    let m;
    if ((m = p.match(/^\/api\/bot\/game\/stream\/(g\d)$/))) {
      res.writeHead(200); game = res;
      send(res, { type: 'gameFull', id: 'g1', white: { id: 'cvbot', name: 'CvBot' }, black: { id: 'x', name: 'X' }, initialFen: FEN, state: { moves: '', wtime: 60000, btime: 25000, winc: 1000, binc: 1000, status: 'started' } });
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/(g\d)\/move\/(\w+)$/))) {
      seen.moves.push(m[2]); res.end('{"ok":true}');
      setTimeout(() => { send(game, { type: 'gameState', moves: m[2], wtime: 60000, btime: 25000, winc: 1000, binc: 1000, status: 'draw' }); game.end(); }, 100);
      return;
    }
    res.end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const LOGTXT = path.join(here, '.test-tbd.txt');
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: base, BOT_TB_URL: base, BOT_EXPLORER: '0',
    BOT_LOG_TXT: LOGTXT, BOT_LOG: path.join(here, '.test-tbd.jsonl'), BOT_PGN: path.join(here, '.test-tbd.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (!seen.moves.length && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50));
await new Promise((r) => setTimeout(r, 300));
child.kill(); server.close(); ev?.destroy();
const line = out.split('\n').find((l) => l.includes(`g1: ${seen.moves[0]} (`)) ?? '';
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
check(seen.tbHits >= 1, 'tabloya soruldu');
check(seen.moves.length === 1 && !LOSING.includes(seen.moves[0]), `kaybettiren hamle oynanmadı (${seen.moves[0]})`);
check(/d\d+ -?\d+.*tablo: beraberlik/.test(line), `hamleyi motor seçti, günlükte "tablo: beraberlik" yazıyor: ${line.slice(20, 120)}`);
for (const f of ['.test-tbd.txt', '.test-tbd.jsonl', '.test-tbd.pgn']) try { rmSync(path.join(here, f)); } catch {}
console.log(`${ok}/${n} kontrol geçti`);
process.exit(ok === n ? 0 : 1);
