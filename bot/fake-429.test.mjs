// 429 ("çok fazla istek") testi, ağ gerekmez. 30 Kasım gecesi bot, her dakika yeni bir isteğin 429'da sonsuza
// dek beklemesi yüzünden 4 saat kilitlenmişti. Burada sunucu çevrimiçi bot listesini ilk 3 kez 429 ile reddeder:
// bot üst üste binen istek üretmemeli, duraklamaya uymalı ve sınır kalkınca normal davetlere dönmeli.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
let onlineHits = 0, inFlight = 0, maxInFlight = 0, challenges = 0, eventRes = null;
const hitTimes = [];
const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    if (url.pathname === '/api/account') { res.writeHead(200).end(JSON.stringify({ id: 'cvbot', username: 'cvbot', title: 'BOT', perfs: { blitz: { rating: 2200, games: 50 } } })); return; }
    if (url.pathname.startsWith('/api/games/user/')) { res.writeHead(200).end(''); return; }
    if (url.pathname === '/api/stream/event') { eventRes = res; res.writeHead(200); return; }
    if (url.pathname === '/api/bot/online') {
      onlineHits++; hitTimes.push(Date.now()); inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      setTimeout(() => {
        inFlight--;
        if (onlineHits <= 3) { res.writeHead(429).end('{"error":"Too many requests"}'); return; }
        res.writeHead(200);
        res.end(JSON.stringify({ id: 'yakinbot', username: 'YakinBot', perfs: { blitz: { rating: 2210 } } }) + '\n');
      }, 20);
      return;
    }
    if (url.pathname.startsWith('/api/challenge/')) { challenges++; res.writeHead(200).end(JSON.stringify({ id: 'c' + challenges })); return; }
    res.writeHead(200).end('{}');
  });
});
try { rmSync(path.join(here, '.test-429-davetler.json')); } catch {}
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--auto'], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${server.address().port}`,
    BOT_AUTO_TICK_MS: '100', BOT_AUTO_GAP_MS: '100', BOT_429_PAUSE_MS: '500', BOT_AUTO_429_PAUSE_MS: '800',
    BOT_LOG_TXT: path.join(here, '.test-429.txt'), BOT_LOG: path.join(here, '.test-429.jsonl'), BOT_PGN: path.join(here, '.test-429.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (challenges === 0 && Date.now() - t0 < 12000) await new Promise((r) => setTimeout(r, 50));
await new Promise((r) => setTimeout(r, 300));
child.kill(); server.close(); eventRes?.destroy();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
const gaps = hitTimes.slice(1).map((t, i) => t - hitTimes[i]);
const logLines = (out.match(/davet\/eşleşme sınırı/g) ?? []).length;
check(onlineHits <= 5, `liste isteği sayısı sınırlı: ${onlineHits} (eski sürüm her 100 ms'de bir yenisini ekliyordu)`);
check(maxInFlight === 1, `aynı anda en çok 1 bekleyen istek (${maxInFlight})`);
check(gaps.slice(0, 2).every((g) => g >= 700) && gaps[1] >= gaps[0] * 1.6, `429'dan sonra duraklamaya uyuldu, süre katlandı (aralar: ${gaps.map((g) => g + ' ms').join(', ')})`);
check(logLines === 3, `her duraklama günlüğe bir kez yazıldı (${logLines} satır)`);
check(challenges >= 1, 'sınır kalkınca normal davete dönüldü');
check(!out.includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-429.txt', '.test-429.jsonl', '.test-429.pgn', '.test-429-davetler.json']) try { rmSync(path.join(here, f)); } catch {}
process.exit(ok === n ? 0 : 1);
