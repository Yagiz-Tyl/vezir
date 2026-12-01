// Ponder (rakibin süresinde düşünme) testi, ağ gerekmez.
// Rakip ilk 3 cevabında botun tahmin ettiği hamleyi 2,5 sn sonra oynar (isabet → bot hemen oynamalı),
// 4. cevabında başka bir yasal hamle oynar (ıska → bot normal düşünmeli ve yine yasal oynamalı).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { Position, parseUciMove, moveToUci } = await import(path.join(here, '.test-engine.mjs'));
const TOKEN = 'test-jetonu-gercek-degil';
const FEN = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/P3BPPP/R2QKB1R w KQ - 0 9';
const moves = [];
let gameRes = null, eventRes = null, predicted = null, replies = 0, illegal = 0, done = false;
const timings = []; // { kind: 'isabet'|'ıska', ms }
let oppAt = 0, oppKind = null;
const send = (o) => gameRes?.write(JSON.stringify(o) + '\n');
const state = (status = 'started') => ({ type: 'gameState', moves: moves.join(' '), wtime: 60000, btime: 60000, winc: 0, binc: 0, status });
const legalUci = () => { const p = Position.fromFen(FEN); for (const u of moves) p.makeMove(parseUciMove(p, u)); return p.legalMoves().map(moveToUci); };

const server = http.createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { res.writeHead(401).end(); return; }
  const url = new URL(req.url, 'http://x');
  req.on('data', () => {});
  req.on('end', () => {
    if (url.pathname === '/api/account') { res.writeHead(200).end(JSON.stringify({ id: 'cvbot', username: 'cvbot', title: 'BOT', perfs: { blitz: { rating: 2300, games: 50 } } })); return; }
    if (url.pathname.startsWith('/api/games/user/')) { res.writeHead(200).end(''); return; }
    if (url.pathname === '/api/stream/event') { eventRes = res; res.writeHead(200); res.write(JSON.stringify({ type: 'gameStart', game: { gameId: 'oyunP' } }) + '\n'); return; }
    if (url.pathname === '/api/bot/game/stream/oyunP') {
      gameRes = res; res.writeHead(200);
      send({ type: 'gameFull', initialFen: FEN, white: { id: 'cvbot' }, black: { id: 'rakip' }, state: state() });
      return;
    }
    const mv = url.pathname.match(/^\/api\/bot\/game\/oyunP\/move\/(\w+)$/);
    if (mv) {
      const u = mv[1];
      if (!legalUci().includes(u)) { illegal++; res.writeHead(400).end('{"error":"illegal"}'); return; }
      if (oppKind) timings.push({ kind: oppKind, ms: Date.now() - oppAt });
      moves.push(u); res.writeHead(200).end('{"ok":true}');
      send(state());
      if (replies >= 4) { done = true; send(state('resign')); return; }
      setTimeout(() => {
        const legal = legalUci();
        let reply;
        if (replies < 3) { reply = predicted && legal.includes(predicted) ? predicted : legal[0]; oppKind = reply === predicted ? 'isabet' : 'tahminsiz'; }
        else { reply = legal.find((x) => x !== predicted); oppKind = 'ıska'; }
        replies++; predicted = null;
        moves.push(reply); oppAt = Date.now(); send(state());
      }, 2500);
      return;
    }
    res.writeHead(200).end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const child = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs')], {
  env: { ...process.env, LICHESS_TOKEN: TOKEN, LICHESS_URL: `http://127.0.0.1:${server.address().port}`, BOT_DEBUG_PONDER: '1',
    BOT_LOG_TXT: path.join(here, '.test-p.txt'), BOT_LOG: path.join(here, '.test-p.jsonl'), BOT_PGN: path.join(here, '.test-p.pgn') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
child.stdout.on('data', (d) => { out += d; const m = String(d).match(/PONDER_TAHMIN oyunP (\w+)/); if (m) predicted = m[1]; });
child.stderr.on('data', (d) => (out += d));
const t0 = Date.now();
while (!done && Date.now() - t0 < 40000) await new Promise((r) => setTimeout(r, 50));
await new Promise((r) => setTimeout(r, 500));
child.kill(); server.close(); eventRes?.destroy(); gameRes?.destroy();
let ok = 0, n = 0;
const check = (c, msg) => { n++; if (c) { ok++; console.log('✔ ' + msg); } else console.log('✘ ' + msg); };
const hits = timings.filter((t) => t.kind === 'isabet');
const miss = timings.filter((t) => t.kind === 'ıska');
check(illegal === 0, 'hiç yasadışı hamle yok');
check(hits.length >= 2, `bot rakibin cevabını tahmin etti (${hits.length} isabet)`);
check(hits.length > 0 && hits.every((t) => t.ms < 600), `isabette hızlı cevap: ${hits.map((t) => t.ms + ' ms').join(', ')} (normal bütçe ≈1200 ms)`);
check(/ponder isabeti/.test(out), 'günlükte "ponder isabeti" görünüyor');
check(miss.length === 1 && miss[0].ms > 700, `ıskada normal düşündü: ${miss.map((t) => t.ms + ' ms').join(', ')}`);
check(!out.includes(TOKEN), 'jeton çıktıda görünmüyor');
console.log(`${ok}/${n} kontrol geçti`);
for (const f of ['.test-p.txt', '.test-p.jsonl', '.test-p.pgn']) try { rmSync(path.join(here, f)); } catch {}
process.exit(ok === n ? 0 : 1);
