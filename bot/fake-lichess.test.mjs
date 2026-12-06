// Sahte Lichess sunucusu ile uçtan uca bot testi (ağ gerekmez).
//   node bot/fake-lichess.test.mjs
// Bot: hesabı okur → yazışmalı meydan okumayı reddeder → blitz meydan okumayı kabul eder →
// oyunu yasal hamlelerle oynar → sohbet mesajı yazar → oyun bitince sonucu günlüğe yazar.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const { Position, parseUciMove, moveToUci } = await import(path.join(here, '.test-engine.mjs'));
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const TOKEN = 'test-jetonu-gercek-degil';
const LOG = path.join(here, '.test-oyunlar.jsonl');
if (existsSync(LOG)) rmSync(LOG);

const seen = { accepted: [], declined: [], chat: 0, chatTexts: [], moves: [], badAuth: 0, illegal: 0, rejectedOnce: false };
let eventRes = null, gameRes = null;
const moves = [];
const send = (res, o) => res.write(JSON.stringify(o) + '\n');
let finished = false;

function opponentMove() {
  // Rakip: her zaman ilk yasal hamleyi oynar (basit ama yasal)
  const p = Position.fromFen(START);
  for (const u of moves) p.makeMove(parseUciMove(p, u));
  const legal = p.legalMoves();
  if (!legal.length) return null;
  return moveToUci(legal[0]);
}
function state(status = 'started', winner) {
  return { type: 'gameState', moves: moves.join(' '), wtime: 60000, btime: 60000, winc: 1000, binc: 1000, status, ...(winner ? { winner } : {}) };
}

const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { seen.badAuth++; res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const p = url.pathname;
    if (p === '/api/account') return res.end(JSON.stringify({ id: 'cvbot', username: 'CvBot', title: 'BOT' }));
    if (p === '/api/stream/event') {
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      eventRes = res;
      send(res, { type: 'challenge', challenge: { id: 'c1', challenger: { id: 'x', name: 'Yazisma' }, variant: { key: 'standard' }, speed: 'correspondence', rated: false } });
      send(res, { type: 'challenge', challenge: { id: 'c2', challenger: { id: 'y', name: 'Blitzci' }, variant: { key: 'standard' }, speed: 'blitz', rated: true } });
      return;
    }
    let m;
    if ((m = p.match(/^\/api\/challenge\/(\w+)\/decline$/))) { seen.declined.push([m[1], new URLSearchParams(body).get('reason')]); return res.end('{"ok":true}'); }
    if ((m = p.match(/^\/api\/challenge\/(\w+)\/accept$/))) {
      seen.accepted.push(m[1]);
      res.end('{"ok":true}');
      send(eventRes, { type: 'gameStart', game: { gameId: 'g1' } });
      return;
    }
    if (p === '/api/bot/game/stream/g1') {
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      gameRes = res;
      send(res, { type: 'gameFull', id: 'g1', white: { id: 'cvbot', name: 'CvBot' }, black: { id: 'y', name: 'Blitzci' }, initialFen: 'startpos', variant: { key: 'standard' }, state: state() });
      return;
    }
    if (p === '/api/bot/game/g1/chat') { seen.chat++; const q = new URLSearchParams(body); seen.chatTexts.push([q.get('room'), q.get('text')]); return res.end('{"ok":true}'); }
    if ((m = p.match(/^\/api\/bot\/game\/g1\/move\/(\w+)$/))) {
      const u = m[1];
      if (!seen.rejectedOnce) { // ilk hamleyi bir kez reddet (Lichess'in "cannot move" yanıtı gibi)
        seen.rejectedOnce = u;
        res.writeHead(400).end(JSON.stringify({ error: `Piece on ${u.slice(0, 2)} cannot move to ${u.slice(2, 4)}` }));
        return;
      }
      const pos = Position.fromFen(START);
      for (const x of moves) pos.makeMove(parseUciMove(pos, x));
      const mv = parseUciMove(pos, u);
      if (mv === null) { seen.illegal++; res.writeHead(400).end('{"error":"illegal"}'); return; }
      moves.push(u); seen.moves.push(u);
      res.end('{"ok":true}');
      if (seen.moves.length >= 12) { // 12 bot hamlesinden sonra rakip çekilir
        finished = true;
        send(gameRes, state('resign', 'white'));
        setTimeout(() => gameRes.end(), 50);
        return;
      }
      if (seen.moves.length === 3) { // sohbet komutları: izleyici !eval, rakip !help (4 sn sonra), botun kendi mesajı yok sayılmalı
        send(gameRes, { type: 'chatLine', room: 'spectator', username: 'izleyici', text: '!eval' });
        send(gameRes, { type: 'chatLine', room: 'player', username: 'CvBot', text: '!help' });
        send(gameRes, { type: 'chatLine', room: 'player', username: 'Blitzci', text: 'merhaba' });
        setTimeout(() => send(gameRes, { type: 'chatLine', room: 'player', username: 'Blitzci', text: '!github' }), 3500);
      }
      const o = opponentMove();
      if (o) { moves.push(o); setTimeout(() => send(gameRes, state()), 20); }
      return;
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const bot = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${port}`, BOT_LOG: LOG },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
bot.stdout.on('data', (d) => (out += d));
bot.stderr.on('data', (d) => (out += d));

const t0 = Date.now();
while (!finished && Date.now() - t0 < 120_000) await new Promise((r) => setTimeout(r, 200));
await new Promise((r) => setTimeout(r, 500));
bot.kill();
server.close();

const logLine = existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8').trim().split('\n')[0]) : null;
const checks = [
  ['yazışmalı meydan okuma "timeControl" ile reddedildi', seen.declined.some(([id, r]) => id === 'c1' && r === 'timeControl')],
  ['blitz meydan okuma kabul edildi', seen.accepted.includes('c2')],
  ['sohbete selam yazıldı (!help ile)', seen.chatTexts[0]?.[1]?.includes('!help')],
  ['!eval izleyici odasında değerlendirmeyle cevaplandı', seen.chatTexts.some(([r, t]) => r === 'spectator' && /^Eval|^Last move came from/.test(t ?? ''))],
  ['!github rakip odasında depo adıyla cevaplandı', seen.chatTexts.some(([r, t]) => r === 'player' && (t ?? '').startsWith('Source code') && t.includes('GitHub: Yagiz-Tyl/vezir'))],
  // Lichess botların link içeren sohbet satırlarını sessizce atar: hiçbir mesajda .com/.org/http olmamalı
  ['sohbet mesajlarında Lichess\'in engellediği link yok', seen.chatTexts.every(([, t]) => !/https?:\/\/|\w\.(com|org|edu)\b/i.test(t ?? ''))],
  ['oyun sonunda teşekkür + davet mesajı yazıldı', seen.chatTexts.some(([r, t]) => r === 'player' && (t ?? '').startsWith('GG, thanks') && t.length <= 140)],
  ['botun kendi mesajına ve komut olmayan mesaja cevap yok', seen.chatTexts.filter(([, t]) => !(t ?? '').startsWith('GG, thanks')).length === 3],
  ['12 hamle oynandı', seen.moves.length >= 12],
  ['hiç yasadışı hamle yok', seen.illegal === 0],
  ['reddedilen hamleden sonra hemen farklı bir hamle gönderildi', !!seen.rejectedOnce && seen.moves.length > 0 && seen.moves[0] !== seen.rejectedOnce],
  ['jeton her istekte doğru gönderildi', seen.badAuth === 0],
  ['sonuç günlüğe yazıldı (galibiyet)', logLine?.result === 'galibiyet' && logLine?.color === 'white'],
  ['jeton çıktıda görünmüyor', !out.includes(TOKEN)],
];
let ok = 0;
for (const [name, pass] of checks) { console.log(`${pass ? '✔' : '✘'} ${name}`); if (pass) ok++; }
console.log(`hamleler: ${seen.moves.join(' ')}`);
console.log(`${ok}/${checks.length} kontrol geçti`);
if (existsSync(LOG)) rmSync(LOG);
process.exit(ok === checks.length ? 0 : 1);
