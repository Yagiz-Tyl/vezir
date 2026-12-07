// Otomatik eşleşme testi (ağ gerekmez): puanı yakın botu seçer, reddedeni tekrar davet etmez.
import http from 'node:http';
import { rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu';
const challenges = [];
let ev = null;
const srv = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(401).end();
  const u = new URL(req.url, 'http://x');
  let body = ''; req.on('data', (d) => (body += d));
  req.on('end', () => {
    if (u.pathname === '/api/account') return res.end(JSON.stringify({ id: 'claude_bot-1', username: 'CLAUDE_BOT-1', title: 'BOT', perfs: { blitz: { rating: 1600 } } }));
    if (u.pathname === '/api/stream/event') { ev = res; res.writeHead(200); return; }
    if (u.pathname === '/api/bot/online') {
      res.writeHead(200);
      for (const b of [
        { id: 'claude_bot-1', username: 'CLAUDE_BOT-1', perfs: { blitz: { rating: 1600 } } },
        { id: 'uzakbot', username: 'UzakBot', perfs: { blitz: { rating: 2600 } } },
        { id: 'yakinbot', username: 'YakinBot', perfs: { blitz: { rating: 1650 } } },
        { id: 'yakinbot2', username: 'YakinBot2', perfs: { blitz: { rating: 1540 } } },
      ]) res.write(JSON.stringify(b) + '\n');
      return res.end();
    }
    const m = u.pathname.match(/^\/api\/challenge\/([\w-]+)$/);
    if (m && req.method === 'POST') {
      const f = new URLSearchParams(body);
      challenges.push({ to: m[1], rated: f.get('rated'), limit: f.get('clock.limit'), inc: f.get('clock.increment') });
      res.end(JSON.stringify({ id: 'ch' + challenges.length }));
      // ilk daveti reddet
      if (challenges.length === 1) setTimeout(() => ev?.write(JSON.stringify({ type: 'challengeDeclined', challenge: { id: 'ch1', destUser: { id: m[1] } } }) + '\n'), 100);
      return;
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => srv.listen(0, r));
const bot = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--auto'], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${srv.address().port}`, BOT_AUTO_GAP_MS: '1000', BOT_START_RATING: '1600', BOT_INVITES_FILE: path.join(here, '.test-auto-davetler.json') }, stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 33_000)); // iki eşleşme turu (15 sn aralıklı)
bot.kill(); srv.close(); ev?.end();
const near = new Set(['yakinbot', 'yakinbot2']);
const checks = [
  ['en az iki davet gönderildi', challenges.length >= 2],
  ['yalnız puanı yakın botlar davet edildi (kendisi ve 2600 puanlı değil)', challenges.every((c) => near.has(c.to))],
  ['davetler puanlı, ilki 3+2', challenges.every((c) => c.rated === 'true') && challenges[0]?.limit === '180' && challenges[0]?.inc === '2'],
  ['süreler sırayla dönüyor (3+2, 5+3, 3+2, 2+1)', challenges.every((c, i) => `${c.limit}+${c.inc}` === ['180+2', '300+3', '180+2', '120+1'][i % 4])],
  ['reddeden bot tekrar davet edilmedi', challenges.length < 2 || challenges[1].to !== challenges[0].to],
];
let ok = 0;
for (const [n, p] of checks) { console.log(`${p ? '✔' : '✘'} ${n}`); if (p) ok++; }
console.log(JSON.stringify(challenges));
console.log(`${ok}/${checks.length} kontrol geçti`);
process.exit(ok === checks.length ? 0 : 1);

try { rmSync(path.join(here, '.test-auto-davetler.json')); } catch {}
