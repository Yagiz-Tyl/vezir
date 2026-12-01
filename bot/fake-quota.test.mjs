// Davet kotası testi, ağ gerekmez. 1 Aralık'ta Lichess davetleri 429 ile reddetti; bot cevaptaki bekleme süresini
// okumadığı için 30 dakikada bir boşuna deneyip hep yeniden takıldı. Burada sunucu ilk daveti
// {"ratelimit":{"seconds":2}} ile reddeder: bot bu süreyi okuyup o kadar beklemeli, günlüğe yazmalı, sonra davete dönmeli.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
let eventRes = null, accountHits = 0;
const chTimes = [];
const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    if (url.pathname === '/api/account') { accountHits++; res.writeHead(200).end(JSON.stringify({ id: 'cvbot', username: 'cvbot', title: 'BOT', perfs: { blitz: { rating: 2200, games: 50 } } })); return; }
    if (url.pathname.startsWith('/api/games/user/')) { res.writeHead(200).end(''); return; }
    if (url.pathname === '/api/stream/event') { eventRes = res; res.writeHead(200); return; }
    if (url.pathname === '/api/bot/online') {
      res.writeHead(200);
      res.end(['a', 'b', 'c'].map((x) => JSON.stringify({ id: 'bot' + x, username: 'Bot' + x, perfs: { blitz: { rating: 2210 } } })).join('\n') + '\n');
      return;
    }
    if (url.pathname.startsWith('/api/challenge/')) {
      chTimes.push(Date.now());
      if (chTimes.length === 1) { res.writeHead(429, { 'Content-Type': 'application/json' }).end('{"error":"Too many requests","ratelimit":{"key":"challenge.create","seconds":2}}'); return; }
      res.writeHead(200).end(JSON.stringify({ id: 'c' + chTimes.length }));
      return;
    }
    res.writeHead(200).end('{}');
  });
});
try { rmSync(path.join(here, '.test-q-davetler.json')); } catch {}
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--auto'], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${server.address().port}`,
    BOT_AUTO_TICK_MS: '100', BOT_AUTO_GAP_MS: '100', BOT_AUTO_429_PAUSE_MS: '600000', BOT_AUTO_429_PAD_MS: '200',
    BOT_LOG_TXT: path.join(here, '.test-q.txt'), BOT_LOG: path.join(here, '.test-q.jsonl'), BOT_PGN: path.join(here, '.test-q.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (chTimes.length < 2 && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50));
await new Promise((r) => setTimeout(r, 300));
child.kill(); server.close(); eventRes?.destroy();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
const gap = chTimes[1] - chTimes[0];
check(chTimes.length >= 2, `kota kalkınca yeniden davet edildi (${chTimes.length} davet)`);
check(gap >= 2100 && gap < 4000, `Lichess'in bildirdiği 2 sn (+pay) beklendi, varsayılan 10 dk değil (ara ${gap} ms)`);
check(/Lichess'in istediği bekleme: 2 sn/.test(out), 'günlükte Lichess\'in istediği süre yazıyor');
check(!/tüm istekler/.test(out), 'davet sınırı oyun isteklerini durdurmadı (genel duraklama yok)');
check(!out.includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-q.txt', '.test-q.jsonl', '.test-q.pgn', '.test-q-davetler.json']) try { rmSync(path.join(here, f)); } catch {}
