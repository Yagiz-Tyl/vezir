// esbuild tabanlı derleme: uygulama + dahili motor worker'ı + PWA dosyaları → dist/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const args = new Set(process.argv.slice(2));
const watch = args.has('--watch');
const serve = args.has('--serve');

// Bağımlılıkları önce projeden, yoksa bu sandbox'ın ortak araç dizininden çöz.
const FALLBACK = '/opt/npm-tools/node_modules';
const req = createRequire(path.join(root, 'package.json'));
function load(name) {
  try {
    return req(name);
  } catch {
    return createRequire(path.join(FALLBACK, 'x.js'))(name);
  }
}
const esbuild = load('esbuild');
const nodePaths = fs.existsSync(FALLBACK) ? [FALLBACK] : [];

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, base));
    else out.push('./' + path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

const common = {
  bundle: true,
  target: ['es2020'],
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  nodePaths,
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': watch ? '"development"' : '"production"' },
  legalComments: 'none',
  // Motor modülünün yalnız Node'da (bot, SMP) çalışan yolu tarayıcı paketine girmez.
  external: ['node:*'],
};

const appOptions = {
  ...common,
  entryPoints: [path.join(root, 'src/main.tsx')],
  outfile: path.join(dist, 'assets/app.js'),
  format: 'esm',
  jsx: 'automatic',
  loader: { '.svg': 'text', '.woff2': 'file' },
  assetNames: '[name]-[hash]',
};
const workerOptions = {
  ...common,
  entryPoints: [path.join(root, 'src/engine/builtin.worker.ts')],
  outfile: path.join(dist, 'assets/engine.worker.js'),
  format: 'iife',
};

function finalize() {
  const buildId = crypto.randomBytes(4).toString('hex');
  copyDir(path.join(root, 'public'), dist);

  const indexPath = path.join(dist, 'index.html');
  fs.writeFileSync(indexPath, fs.readFileSync(indexPath, 'utf8').replaceAll('__BUILD__', buildId));

  // Service worker: tüm statik dosyaları önbelleğe al (çevrimdışı çalışma).
  const precache = listFiles(dist).filter(
    (f) => f !== '/sw.js' && f !== '/_headers' && !f.endsWith('.map') && !f.endsWith('.gitkeep') && !f.endsWith('README.txt'),
  );
  const swTpl = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  fs.writeFileSync(
    path.join(dist, 'sw.js'),
    swTpl.replaceAll('__BUILD__', buildId).replace('__ASSETS__', JSON.stringify(['./', ...precache])),
  );
  const total = precache.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0);
  console.log(`✔ derleme tamam (${buildId}) — ${precache.length} dosya, ${(total / 1024).toFixed(0)} KB → dist/`);
}

rmrf(dist);
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });

if (watch) {
  const plugin = { name: 'finalize', setup: (b) => b.onEnd(() => finalize()) };
  const a = await esbuild.context({ ...appOptions, plugins: [plugin] });
  const w = await esbuild.context(workerOptions);
  await Promise.all([a.watch(), w.watch()]);
  if (serve) {
    const { startServer } = await import('./serve.mjs');
    const { port } = await startServer(dist, Number(process.env.PORT ?? 4173));
    console.log(`Geliştirme sunucusu → http://localhost:${port}`);
  }
} else {
  await Promise.all([esbuild.build(appOptions), esbuild.build(workerOptions)]);
  finalize();
}
