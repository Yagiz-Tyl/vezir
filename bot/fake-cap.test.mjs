// Günlük/saatlik davet sınırı testi, ağ gerekmez. Bot saatte en çok BOT_AUTO_HOURLY_MAX davet göndermeli,
// sayaç dosyaya yazılmalı ve bot yeniden başlatılınca da sınır geçerli kalmalı.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync, readFileSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
const INV = path.join(here, '.test-cap-davetler.json');
try { rmSync(INV); } catch {}
let challenges = 0, eventRes = null;
const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    if (url.pathname === '/api/account') { res.writeHead(200).end(JSON.stringify({ id: 'cvbot', username: 'cvbot', title: 'BOT', perfs: { blitz: { rating: 2200, games: 50 } } })); return; }
    if (url.pathname.startsWith('/api/games/user/')) { res.writeHead(200).end(''); return; }
    if (url.pathname === '/api/stream/event') { eventRes = res; res.writeHead(200); return; }
    if (url.pathname === '/api/bot/online') {
      res.writeHead(200);
      res.end(Array.from({ length: 30 }, (_, i) => JSON.stringify({ id: 'b' + i, username: 'B' + i, perfs: { blitz: { rating: 2200 } } })).join('\n') + '\n');
      return;
    }
    if (url.pathname.startsWith('/api/challenge/')) {
      challenges++; const id = 'c' + challenges, dest = url.pathname.split('/').pop();
      res.writeHead(200).end(JSON.stringify({ id }));
      setTimeout(() => eventRes?.write(JSON.stringify({ type: 'challengeDeclined', challenge: { id, destUser: { id: dest } } }) + '\n'), 30);
      return;
    }
    res.writeHead(200).end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const env = { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${server.address().port}`,
  BOT_AUTO_TICK_MS: '50', BOT_AUTO_GAP_MS: '50', BOT_AUTO_HOURLY_MAX: '3', BOT_AUTO_DAILY_MAX: '100', BOT_INVITES_FILE: INV,
  BOT_LOG_TXT: path.join(here, '.test-cap.txt'), BOT_LOG: path.join(here, '.test-cap.jsonl'), BOT_PGN: path.join(here, '.test-cap.pgn') };
const run = async (ms) => {
  const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--auto'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
  await new Promise((r) => setTimeout(r, ms)); child.kill(); eventRes?.destroy(); return out;
};
const out1 = await run(3000);
const after1 = challenges;
const out2 = await run(2000);
server.close();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
check(after1 === 3, `saatlik sınırda durdu: ${after1} davet (sınır 3; eskiden her turda bir davet)`);
check(/davet sınırı: son 24 saatte 3\/100, son 1 saatte 3\/3/.test(out1), 'günlükte sınır ve kalan süre yazıyor');
check(challenges === 3, `yeniden başlatınca sayaç korundu, yeni davet gitmedi (${challenges})`);
check(JSON.parse(readFileSync(INV, 'utf8')).length === 3, 'davet zamanları dosyada');
check(!(out1 + out2).includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-cap.txt', '.test-cap.jsonl', '.test-cap.pgn', '.test-cap-davetler.json']) try { rmSync(path.join(here, f)); } catch {}
