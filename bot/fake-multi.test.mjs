// Eşzamanlı oyun testi (ağ gerekmez): iki oyun aynı anda başlar; her biri ayrı worker'da düşünmeli,
// yani ikinci oyunun hamlesi birincinin düşünmesini beklememeli.
//   node bot/fake-multi.test.mjs
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync, existsSync, readFileSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
const FEN = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/P3BPPP/R2QKB1R w KQ - 0 9'; // kitap dışı orta oyun
const LOGTXT = path.join(here, '.test-multi-gunluk.txt');
if (existsSync(LOGTXT)) rmSync(LOGTXT);
const games = ['oyunA', 'oyunB'];
const posted = {}; // gameId → zaman
let eventRes;
const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    if (url.pathname === '/api/account') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: 'cvbot', username: 'cvbot', title: 'BOT', perfs: { blitz: { rating: 2300, games: 50 } } })); return; }
    if (url.pathname.startsWith('/api/games/user/')) { res.writeHead(200).end(''); return; }
    if (url.pathname === '/api/stream/event') {
      eventRes = res; res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      for (const g of games) res.write(JSON.stringify({ type: 'gameStart', game: { gameId: g } }) + '\n');
      return;
    }
    const gs = url.pathname.match(/^\/api\/bot\/game\/stream\/(\w+)$/);
    if (gs) {
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      res.write(JSON.stringify({ type: 'gameFull', initialFen: FEN, white: { id: 'cvbot', name: 'cvbot' }, black: { id: 'rakip', name: 'rakip' },
        state: { type: 'gameState', moves: '', wtime: 60000, btime: 60000, winc: 0, binc: 0, status: 'started' } }) + '\n');
      return;
    }
    const mv = url.pathname.match(/^\/api\/bot\/game\/(\w+)\/move\/(\w+)$/);
    if (mv) { posted[mv[1]] ??= Date.now(); res.writeHead(200).end('{"ok":true}'); return; }
    res.writeHead(200).end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: { ...process.env, BOT_TM: 'old' /* sabit süre: paralellik ölçümü yumuşak sınır oynaklığından etkilenmesin */, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${port}`, BOT_MAX_GAMES: '2', BOT_LOG_TXT: LOGTXT, BOT_LOG: path.join(here, '.test-multi.jsonl'), BOT_PGN: path.join(here, '.test-multi.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (Object.keys(posted).length < 2 && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50));
child.kill(); server.close(); eventRes?.destroy();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
check(Object.keys(posted).length === 2, 'iki oyunda da hamle gönderildi');
const gap = Math.abs((posted.oyunA ?? 0) - (posted.oyunB ?? 0));
const think = (out.match(/ (\d+)(?:\/\d+)?ms,/) ?? [])[1]; // yeni TM: "yumuşak/sert ms"
check(gap < Number(think ?? 1000) / 2, `oyunlar paralel düşündü (hamleler arası ${gap} ms, düşünme ${think} ms)`);
check(!/ana iş parçacığında/.test(out), 'motor worker\'da çalıştı (geri dönüş yok)');
check(!out.includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-multi-gunluk.txt', '.test-multi.jsonl', '.test-multi.pgn']) try { rmSync(path.join(here, f)); } catch {}
process.exit(ok === n ? 0 : 1);
