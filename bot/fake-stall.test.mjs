// Takılan oyun bekçisi (2026-12-09 KsQKF1GV: rakip ilk hamlesini hiç yapmadı, bot ~14 saat o oyunda bekledi).
//   A) Rakip ilk hamlesini yapmıyor → süre dolunca oyun iptal edilir (abort), yer boşalır, yeni davet kabul edilir.
//   B) Oyun akışı sessizce ölüyor → yeniden bağlanılır; rakip ayrılınca (opponentGone) zafer istenir (claim-victory).
//   C) İptal reddediliyor → bekleme süresi dolunca oyun bırakılır, yer boşalır; olay akışında yeniden gelen
//      gameStart bırakılan oyunu yeniden açmaz.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-takilma';
const LOG = path.join(here, '.test-stall-oyunlar.jsonl');
const TXT = path.join(here, '.test-stall-gunluk.txt');
for (const f of [LOG, TXT]) if (existsSync(f)) rmSync(f);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (res, o) => { if (res && !res.writableEnded) res.write(JSON.stringify(o) + '\n'); };

const seen = { accepted: [], declined: [], aborts: [], claims: [], streams: { g1: 0, g2: 0, g3: 0 }, movedAt: {}, moves: { g1: [], g2: [], g3: [] } };
let ev = null;
const gameRes = {};
// Oyun kurulumları: kim beyaz, başlangıç hamleleri
const games = {
  g1: { white: 'cvbot', black: 'rakip1', moves: [] },
  g2: { white: 'rakip2', black: 'cvbot', moves: ['e2e4'] },
  g3: { white: 'cvbot', black: 'rakip3', moves: [] },
};
const state = (g, status = 'started', winner) => ({ type: 'gameState', moves: games[g].moves.join(' '), wtime: 60000, btime: 60000, winc: 1000, binc: 1000, status, ...(winner ? { winner } : {}) });
const full = (g) => ({ type: 'gameFull', id: g, white: { id: games[g].white, name: games[g].white, title: 'BOT' }, black: { id: games[g].black, name: games[g].black, title: 'BOT' }, initialFen: 'startpos', variant: { key: 'standard' }, state: state(g) });
let g2Silent = false;

// Canlı tutma: Lichess açık akışlara birkaç saniyede bir boş satır yollar (g2 bir süre sessiz kalacak)
setInterval(() => {
  if (ev && !ev.writableEnded) ev.write('\n');
  for (const [g, r] of Object.entries(gameRes)) if (r && !r.writableEnded && !(g === 'g2' && g2Silent)) r.write('\n');
}, 300).unref();

const srv = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(401).end();
  const p = new URL(req.url, 'http://x').pathname;
  let body = ''; req.on('data', (d) => (body += d));
  req.on('end', () => {
    let m;
    if (p === '/api/account') return res.end(JSON.stringify({ id: 'cvbot', username: 'CvBot', title: 'BOT', perfs: { blitz: { rating: 2400, games: 500 } } }));
    if (p === '/api/stream/event') { ev = res; res.writeHead(200, { 'content-type': 'application/x-ndjson' }); return; }
    if ((m = p.match(/^\/api\/challenge\/(\w+)\/decline$/))) { seen.declined.push([m[1], new URLSearchParams(body).get('reason')]); return res.end('{"ok":true}'); }
    if ((m = p.match(/^\/api\/challenge\/(\w+)\/accept$/))) {
      seen.accepted.push(m[1]); res.end('{"ok":true}');
      // Lichess'te davetin kimliği oyunun kimliği olur
      if (games[m[1]]) send(ev, { type: 'gameStart', game: { gameId: m[1] } });
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/stream\/(\w+)$/))) {
      const g = m[1];
      seen.streams[g]++;
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      gameRes[g] = res;
      send(res, full(g));
      if (g === 'g2' && seen.streams.g2 >= 2) {
        // Yeniden bağlanıldı: Lichess rakibin ayrıldığını bildirir, 1 sn sonra zafer istenebilir
        g2Silent = false;
        send(res, { type: 'opponentGone', gone: true, claimWinInSeconds: 1 });
      }
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/(\w+)\/chat$/))) return res.end('{"ok":true}');
    if ((m = p.match(/^\/api\/bot\/game\/(\w+)\/move\/(\w+)$/))) {
      const [, g, u] = m;
      games[g].moves.push(u); seen.moves[g].push(u); seen.movedAt[g] = Date.now();
      res.end('{"ok":true}');
      if (g === 'g2') { g2Silent = true; return; } // hamle yankısı gelmez, akış sessizce ölür
      setTimeout(() => send(gameRes[g], state(g)), 20); // yankı; rakip bir daha hiç oynamaz
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/(\w+)\/abort$/))) {
      const g = m[1];
      seen.aborts.push({ g, at: Date.now() });
      if (g === 'g3') return res.writeHead(400).end('{"error":"This game cannot be aborted"}');
      res.end('{"ok":true}');
      send(gameRes[g], state(g, 'aborted'));
      setTimeout(() => gameRes[g]?.end(), 20);
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/(\w+)\/claim-victory$/))) {
      const g = m[1];
      seen.claims.push({ g, at: Date.now() });
      res.end('{"ok":true}');
      send(gameRes[g], state(g, 'timeout', 'black'));
      setTimeout(() => gameRes[g]?.end(), 20);
      return;
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => srv.listen(0, r));
const bot = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: {
    ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${srv.address().port}`, BOT_LOG: LOG, BOT_LOG_TXT: TXT,
    BOT_MAX_GAMES: '1', BOT_PONDER: '0', BOT_FIRST_MOVE_MS: '1500', BOT_STALL_GIVEUP_MS: '2500', BOT_GAME_IDLE_MS: '1500', BOT_WATCHDOG_TICK_MS: '200',
  },
  stdio: 'ignore',
});
const until = async (f, ms) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await sleep(50); return f(); };
const challenge = (id) => send(ev, { type: 'challenge', challenge: { id, challenger: { id: 'x' + id, name: 'X' + id }, variant: { key: 'standard' }, speed: 'blitz', rated: true } });
const statusOf = () => (existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);

await until(() => ev, 10_000);
// --- A
challenge('g1');
await until(() => seen.moves.g1.length > 0, 20_000);
const aStarted = seen.movedAt.g1;
challenge('xdolu'); // oyun sürerken gelen davet: yer dolu
await until(() => seen.aborts.some((a) => a.g === 'g1'), 10_000);
const aAbort = seen.aborts.find((a) => a.g === 'g1');
await until(() => statusOf().some((s) => s.gameId === 'g1'), 3000);
// --- B
await sleep(300);
challenge('g2');
await until(() => seen.claims.some((c) => c.g === 'g2'), 25_000);
await until(() => statusOf().some((s) => s.gameId === 'g2'), 3000);
// --- C
await sleep(300);
challenge('g3');
await until(() => seen.moves.g3.length > 0, 20_000);
challenge('c4'); // oyun sürüyor: yer dolu olmalı
const c4EarlyDeclined = await until(() => seen.declined.some(([id, r]) => id === 'c4' && r === 'later'), 2000);
// iptal reddedildi → 1,5 + 2,5 sn sonra oyun bırakılmalı; ardından yeni davet kabul edilmeli
await sleep(4500);
const streamsBefore = seen.streams.g3;
send(ev, { type: 'gameStart', game: { gameId: 'g3' } }); // olay akışı yeniden bağlanmış gibi
challenge('c5');
const c5Accepted = await until(() => seen.accepted.includes('c5'), 3000);
await sleep(500);
bot.kill(); srv.close();
const gunluk = existsSync(TXT) ? readFileSync(TXT, 'utf8') : '';
const results = statusOf();
for (const f of [LOG, TXT]) if (existsSync(f)) rmSync(f);

const checks = [
  ['A: oyun sürerken gelen davet "later" ile reddedildi', seen.declined.some(([id, r]) => id === 'xdolu' && r === 'later')],
  ['A: rakip ilk hamlesini yapmayınca oyun iptal edildi (abort)', !!aAbort],
  ['A: iptal ilk hamle süresinden önce gönderilmedi (≥1,5 sn)', !!aAbort && aAbort.at - aStarted >= 1400],
  ['A: iptal edilen oyun günlüğe "aborted" olarak bir kez yazıldı', results.filter((s) => s.gameId === 'g1').length === 1 && results.find((s) => s.gameId === 'g1')?.status === 'aborted'],
  ['A: iptalden sonra yer boşaldı, yeni davet kabul edildi', seen.accepted.includes('g2')],
  ['B: sessizce ölen oyun akışına yeniden bağlanıldı', seen.streams.g2 >= 2],
  ['B: rakip ayrılınca zafer istendi (claim-victory)', seen.claims.some((c) => c.g === 'g2')],
  ['B: oyun bir kez galibiyet olarak yazıldı', results.filter((s) => s.gameId === 'g2').length === 1 && results.find((s) => s.gameId === 'g2')?.result === 'galibiyet'],
  ['C: iptal reddedilen oyun sürerken yeni davet "later" ile reddedildi', c4EarlyDeclined],
  ['C: iptal denendi', seen.aborts.filter((a) => a.g === 'g3').length >= 1],
  ['C: takılan oyun bırakıldı ve yeni davet kabul edildi', c5Accepted],
  ['C: bırakılan oyun için gelen gameStart oyunu yeniden açmadı', seen.streams.g3 === streamsBefore],
  ['C: bırakma günlükte açıkça yazıyor', /oyun g3: .*oyun bırakılıyor, yer boşaltıldı/.test(gunluk)],
  ['jeton günlükte yok', !gunluk.includes(TOKEN)],
];
let ok = 0;
for (const [n, p] of checks) { console.log(`${p ? '✔' : '✘'} ${n}`); if (p) ok++; }
console.log(`${ok}/${checks.length} kontrol geçti`);
if (ok !== checks.length) console.log(gunluk.split('\n').slice(-40).join('\n'));
process.exit(ok === checks.length ? 0 : 1);
