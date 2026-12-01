// Oyun sonu tablosu ve usta oyunları açılış testi, ağ gerekmez. Sahte sunucu hem Lichess'i hem de
// tablebase/explorer servislerini taklit eder.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN = 'test-jetonu-gercek-degil';
const KQK = '8/8/8/8/8/2k5/8/KQ6 w - - 0 1';
const send = (res, o) => res.write(JSON.stringify(o) + '\n');
const seen = { g1: [], g2: [], tbHits: 0, exHits: 0, exAuth: false, exPlay: [] };
let ev = null;
const games = {};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    const p = url.pathname;
    if (p === '/standard') { // tablebase
      seen.tbHits++;
      return res.end(JSON.stringify({ category: 'win', moves: [
        { uci: 'b1c1', category: 'draw', dtz: 0, dtm: null },
        { uci: 'b1b4', category: 'loss', dtz: -5, dtm: -15 },
        { uci: 'b1b2', category: 'loss', dtz: -1, dtm: -9 },
      ] }));
    }
    if (p === '/masters') {
      seen.exHits++; seen.exAuth ||= req.headers.authorization === `Bearer ${TOKEN}`; seen.exPlay.push(url.searchParams.get('play'));
      return res.end(JSON.stringify({ moves: [
        { uci: 'g2g4', white: 2, draws: 1, black: 9 },            // az oynanmış ve kötü: seçilmemeli
        { uci: 'd2d4', white: 40000, draws: 50000, black: 30000 },
        { uci: 'e2e4', white: 42000, draws: 45000, black: 33000 },
      ] }));
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
    if (p === '/api/account') return res.end(JSON.stringify({ id: 'cvbot', username: 'CvBot', title: 'BOT' }));
    if (p.startsWith('/api/games/user/')) return res.end('');
    if (p === '/api/stream/event') {
      res.writeHead(200); ev = res;
      send(res, { type: 'gameStart', game: { gameId: 'g1' } });
      return;
    }
    let m;
    if ((m = p.match(/^\/api\/bot\/game\/stream\/(g\d)$/))) {
      res.writeHead(200); games[m[1]] = res;
      const fen = m[1] === 'g1' ? KQK : 'startpos';
      send(res, { type: 'gameFull', id: m[1], white: { id: 'cvbot', name: 'CvBot' }, black: { id: 'x', name: 'X' }, initialFen: fen, state: { moves: '', wtime: 60000, btime: 60000, winc: 1000, binc: 1000, status: 'started' } });
      return;
    }
    if ((m = p.match(/^\/api\/bot\/game\/(g\d)\/move\/(\w+)$/))) {
      seen[m[1]].push(m[2]); res.end('{"ok":true}');
      setTimeout(() => {
        send(games[m[1]], { type: 'gameState', moves: m[2], wtime: 60000, btime: 60000, winc: 1000, binc: 1000, status: 'resign', winner: 'white' });
        games[m[1]].end();
        if (m[1] === 'g1') setTimeout(() => send(ev, { type: 'gameStart', game: { gameId: 'g2' } }), 200);
      }, 100);
      return;
    }
    res.end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: base, BOT_TB_URL: base, BOT_EXPLORER_URL: base,
    BOT_LOG_TXT: path.join(here, '.test-on.txt'), BOT_LOG: path.join(here, '.test-on.jsonl'), BOT_PGN: path.join(here, '.test-on.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (!seen.g2.length && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50));
await new Promise((r) => setTimeout(r, 300));
child.kill(); server.close(); ev?.destroy();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
check(seen.tbHits >= 1, 'oyun sonunda tabloya soruldu');
check(seen.g1[0] === 'b1b2', `kazanılmış oyun sonunda en hızlı mat yolu seçildi (${seen.g1[0]}; beklenen b1b2, berabere b1c1 değil)`);
check(/oyun sonu tablosu: kazanç, mat 9 yarım hamlede/.test(out), 'günlükte tablo sonucu yazıyor');
check(seen.exHits >= 1 && seen.exAuth, 'açılışta usta oyunları istatistiği jetonla soruldu');
check(['e2e4', 'd2d4'].includes(seen.g2[0]), `ilk hamle usta oyunlarından, az oynanan g2g4 değil (${seen.g2[0]})`);
check(/usta oyunları/.test(out), 'günlükte "usta oyunları" yazıyor');
check(!out.includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-on.txt', '.test-on.jsonl', '.test-on.pgn']) try { rmSync(path.join(here, f)); } catch {}
