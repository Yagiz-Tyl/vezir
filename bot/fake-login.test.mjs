// "Lichess ile giriş" (OAuth PKCE) ve güvenli BOT yükseltme akışlarının sahte sunucuyla testi (ağ gerekmez).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, rmSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(here, '.test-token');
const b64url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fakeServer(account) {
  const seen = { upgrade: 0, pkceOk: false, tokenReq: 0, eventStream: 0 };
  const codes = new Map();
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      if (u.pathname === '/oauth') { // kullanıcı "Yetkilendir"e bastı
        const code = 'kod123';
        codes.set(code, u.searchParams.get('code_challenge'));
        const ok = u.searchParams.get('scope') === 'bot:play' && u.searchParams.get('code_challenge_method') === 'S256';
        if (!ok) return res.writeHead(400).end();
        res.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?code=${code}&state=${u.searchParams.get('state')}` }).end();
        return;
      }
      if (u.pathname === '/api/token') {
        seen.tokenReq++;
        const f = new URLSearchParams(body);
        seen.pkceOk = b64url(createHash('sha256').update(f.get('code_verifier') ?? '').digest()) === codes.get(f.get('code'));
        return res.end(JSON.stringify(seen.pkceOk ? { token_type: 'Bearer', access_token: 'gizli-test-jetonu' } : {}));
      }
      if (req.headers.authorization !== 'Bearer gizli-test-jetonu') return res.writeHead(401).end();
      if (u.pathname === '/api/account') return res.end(JSON.stringify(account));
      if (u.pathname === '/api/bot/account/upgrade') { seen.upgrade++; return res.end('{"ok":true}'); }
      if (u.pathname === '/api/stream/event') { seen.eventStream++; res.writeHead(200); return; }
      res.writeHead(404).end();
    });
  });
  return { srv, seen };
}

async function runBot(port, extraEnv = {}) {
  const bot = spawn(process.execPath, [path.join(here, 'lichess-bot.mjs'), '--setup'], {
    env: { ...process.env, LICHESS_TOKEN: '', LICHESS_URL: `http://127.0.0.1:${port}`, BOT_TOKEN_FILE: TOKEN_FILE, CV_BOT_NO_OPEN: '1', ...extraEnv },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let out = '';
  bot.stdout.on('data', (d) => (out += d));
  bot.stderr.on('data', (d) => (out += d));
  bot.stdin.end(); // etkileşimsiz: onay sorusuna kimse cevap vermez
  return { bot, out: () => out };
}

const checks = [];
const dbg = (...a) => process.env.DBG && console.error('[dbg]', ...a);
// Senaryo 1: BOT hesabı, jeton yok → tarayıcı onayı → jeton dosyaya → olay akışına bağlanır
{
  if (existsSync(TOKEN_FILE)) rmSync(TOKEN_FILE);
  const { srv, seen } = fakeServer({ id: 'claude_bot-1', username: 'CLAUDE_BOT-1', title: 'BOT' });
  await new Promise((r) => srv.listen(0, r));
  const { bot, out } = await runBot(srv.address().port);
  let url = null;
  for (let i = 0; i < 100 && !url; i++) { await new Promise((r) => setTimeout(r, 100)); url = out().match(/GIRIS_URL (\S+)/)?.[1]; }
  dbg('url', !!url, out().slice(0, 300));
  if (url) { const r = await fetch(url).catch((e) => ({ status: 'HATA ' + e.message + ' ' + (e.cause?.code ?? '') })); dbg('fetch', r.status); }
  for (let i = 0; i < 50 && !seen.eventStream; i++) await new Promise((r) => setTimeout(r, 100));
  bot.kill(); srv.close();
  const mode = existsSync(TOKEN_FILE) ? (statSync(TOKEN_FILE).mode & 0o777).toString(8) : null;
  checks.push(['onay adresi bot:play + S256 ile üretildi', !!url]);
  checks.push(['PKCE doğrulayıcısı sunucuda tuttu', seen.pkceOk]);
  checks.push(['jeton dosyaya yalnız sahibin okuyabileceği izinle yazıldı (600)', mode === '600' && readFileSync(TOKEN_FILE, 'utf8').trim() === 'gizli-test-jetonu']);
  checks.push(['giriş sonrası oyun bekleme akışına bağlandı', seen.eventStream === 1]);
  checks.push(['jeton çıktıda görünmüyor', !out().includes('gizli-test-jetonu')]);
}
// Senaryo 2: BOT olmayan hesap, kimse "EVET" yazmadı → yükseltme YAPILMAZ
{
  const { srv, seen } = fakeServer({ id: 'claude_bot-1', username: 'CLAUDE_BOT-1' });
  await new Promise((r) => srv.listen(0, r));
  const { bot, out } = await runBot(srv.address().port); // jeton artık dosyada
  const code = await new Promise((r) => bot.on('exit', r));
  srv.close();
  checks.push(['onaysız BOT yükseltmesi yapılmadı', seen.upgrade === 0 && code !== 0]);
  checks.push(['kullanıcıya geri alınamaz olduğu söylendi', /GERİ ALINAMAZ/.test(out())]);
}
if (existsSync(TOKEN_FILE)) rmSync(TOKEN_FILE);
let ok = 0;
for (const [n, p] of checks) { console.log(`${p ? '✔' : '✘'} ${n}`); if (p) ok++; }
console.log(`${ok}/${checks.length} kontrol geçti`);
process.exit(ok === checks.length ? 0 : 1);
