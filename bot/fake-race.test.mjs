// Aynı anda iki oyun olmaması (BOT_MAX_GAMES=1): cevapsız kalan davet Lichess'te geri çekilir; bekleyen davetimiz
// varken gelen davet kabul edilirse bizimki geri çekilir; kabul edilip henüz başlamamış davet yer tutar.
import http from 'node:http';
import { rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu';
const sent = [], canceled = [], accepted = [], declined = [];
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
      for (const b of ['a', 'b', 'c', 'd', 'e', 'f']) res.write(JSON.stringify({ id: 'bot' + b, username: 'Bot' + b, perfs: { blitz: { rating: 1600 } } }) + '\n');
      return res.end();
    }
    let m;
    if ((m = u.pathname.match(/^\/api\/challenge\/([\w-]+)\/cancel$/))) { canceled.push({ id: m[1], at: Date.now() }); return res.end('{"ok":true}'); }
    if ((m = u.pathname.match(/^\/api\/challenge\/([\w-]+)\/accept$/))) { accepted.push({ id: m[1], at: Date.now() }); return res.end('{"ok":true}'); }
    if ((m = u.pathname.match(/^\/api\/challenge\/([\w-]+)\/decline$/))) { declined.push({ id: m[1], reason: new URLSearchParams(body).get('reason') }); return res.end('{"ok":true}'); }
    if ((m = u.pathname.match(/^\/api\/challenge\/([\w-]+)$/)) && req.method === 'POST') {
      sent.push({ to: m[1], at: Date.now() });
      return res.end(JSON.stringify({ id: 'out' + sent.length }));
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => srv.listen(0, r));
const LOG = path.join(here, '.test-race-davetler.json');
const bot = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--auto'], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${srv.address().port}`, BOT_MAX_GAMES: '1', BOT_AUTO_GAP_MS: '100', BOT_AUTO_TICK_MS: '200', BOT_PENDING_MS: '1500', BOT_START_RATING: '1600', BOT_INVITES_FILE: LOG }, stdio: 'ignore',
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const challenge = (id) => ev?.write(JSON.stringify({ type: 'challenge', challenge: { id, challenger: { id: 'insan', name: 'Insan' }, variant: { key: 'standard' }, speed: 'blitz', rated: true } }) + '\n');
// 1) İlk davet cevapsız kalır → 1,5 sn sonra geri çekilmeli
await sleep(3500);
const firstCanceled = canceled.some((c) => c.id === 'out1');
// 2) Bekleyen bir davet varken insan davet ediyor → kabul + bizimki geri çekilir
const before = sent.length;
while (sent.length === before) await sleep(50);
const pendingId = 'out' + sent.length;
challenge('in1');
await sleep(400);
const acceptedIn1 = accepted.some((a) => a.id === 'in1');
const canceledPending = canceled.some((c) => c.id === pendingId);
// 3) in1 kabul edildi ama gameStart gelmedi: ikinci gelen davet "later" ile reddedilmeli, yeni davet de gitmemeli
const sentAfterAccept = sent.length;
challenge('in2');
await sleep(1000);
const in2Declined = declined.some((d) => d.id === 'in2' && d.reason === 'later');
const noNewInvite = sent.length === sentAfterAccept;
bot.kill(); srv.close(); ev?.end();
try { rmSync(LOG); } catch {}
const checks = [
  ['cevapsız davet Lichess\'te geri çekildi (eskiden yalnız unutuluyordu)', firstCanceled],
  ['bekleyen davetimiz varken gelen davet kabul edildi', acceptedIn1],
  ['gelen davet kabul edilince bekleyen davetimiz geri çekildi', canceledPending],
  ['kabul edilip başlamamış davet yer tuttu: ikinci davet "later" ile reddedildi', in2Declined],
  ['yer doluyken yeni davet gönderilmedi', noNewInvite],
];
let ok = 0;
for (const [n, p] of checks) { console.log(`${p ? '✔' : '✘'} ${n}`); if (p) ok++; }
console.log(`${ok}/${checks.length} kontrol geçti`);
process.exit(ok === checks.length ? 0 : 1);
