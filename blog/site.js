// Blog üreticisi: blog/<dil>/*.md → docs/ (GitHub Pages) + blog/lichess/<dil>/*.md (Lichess'e yapıştırmalık).
// Kullanım: node blog/site.js   (kapakları önce: node blog/kapak-kaynak/render.js 01 02 ...)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const K = require('./kapak-kaynak/lib.js');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const REPO = 'https://github.com/Yagiz-Tyl/vezir';

const T = {
  tr: {
    lang: 'tr', site: 'Vezir’in Divanı', home: '/', postDir: 'yazilar', other: 'en', otherLabel: 'English', otherHome: 'en/',
    nav: { posts: 'Yazılar', bot: 'Bota meydan oku', code: 'Kod' }, levha: 'Bölüm',
    heroTitle: ['Vezir’in', 'Divanı'],
    heroText: 'Kendi yazdığım satranç motoru Vezir’in defteri. Neyi denedim, ne tuttu, ne mezarlığa gitti: hepsi maçla ölçülmüş hâliyle burada.',
    heroCta: 'İlk yazıdan başla',
    listTitle: 'Bölümler', listNote: 'Yazılar bir seri, baştan sona okunmak için yazıldı.',
    read: (n) => `${n} dakikalık okuma`, back: 'Bütün bölümler', next: 'Sonraki bölüm', prev: 'Önceki bölüm', notes: 'Notlar', noteBack: 'Metne dön',
    openGame: 'Oyunu Lichess’te aç', footer: 'Vezir, açık kaynak bir satranç motoru. Tarayıcıda WebAssembly, bilgisayarda C olarak çalışır.',
    footerCode: 'Kaynak kod GitHub’da', months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  },
  en: {
    lang: 'en', site: 'The Vizier’s Divan', home: '/en/', postDir: 'en/posts', other: 'tr', otherLabel: 'Türkçe', otherHome: '',
    nav: { posts: 'Posts', bot: 'Challenge the bot', code: 'Code' }, levha: 'Part',
    heroTitle: ['The Vizier’s', 'Divan'],
    heroText: 'The notebook of Vezir, the chess engine I am writing from scratch. What I tried, what worked, what went to the graveyard: all of it measured in games.',
    heroCta: 'Start with the first post',
    listTitle: 'The parts', listNote: 'The posts are a series, written to be read in order.',
    read: (n) => `${n} min read`, back: 'All parts', next: 'Next part', prev: 'Previous part', notes: 'Notes', noteBack: 'Back to the text',
    openGame: 'Open the game on Lichess', footer: 'Vezir is an open source chess engine. It runs as WebAssembly in the browser and as C on the desktop.',
    footerCode: 'Source code on GitHub', months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// ------------------------------------------------------------------ Markdown (küçük alt küme)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s).replace(/(\S)'(\S)/g, '$1’$2');
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => `<a href="${u}"${/^https?:/.test(u) ? ' rel="noopener"' : ''}>${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return s;
}
function markdown(src, t) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = []; let i = 0; let notes = false;
  const para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush(); const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue;
    }
    if (!l.trim()) { flush(); i++; continue; }
    let m;
    if ((m = l.match(/^(#{1,3}) (.*)$/))) {
      flush(); const n = m[1].length; if (n === 1) { i++; continue; } // başlık şablonda
      if (n === 2 && m[2].trim() === t.notes) { notes = true; out.push(`<h2 class="notes-h" id="notlar">${inline(m[2])}</h2>`); i++; continue; }
      const id = m[2].toLowerCase().replace(/[^a-z0-9çğıöşü]+/g, '-').replace(/^-|-$/g, '');
      out.push(`<h${n} id="${id}">${inline(m[2])}</h${n}>`); i++; continue;
    }
    if ((m = l.trim().match(/^https:\/\/lichess\.org\/([A-Za-z0-9]{8})$/))) {
      flush();
      out.push(`<figure class="game"><iframe src="https://lichess.org/embed/game/${m[1]}?theme=brown&amp;bg=light" title="Lichess ${m[1]}" loading="lazy"></iframe><figcaption><a href="https://lichess.org/${m[1]}" rel="noopener">${t.openGame}</a></figcaption></figure>`);
      i++; continue;
    }
    if (/^---+$/.test(l.trim())) { flush(); out.push('<div class="orn" role="separator"><span></span></div>'); i++; continue; }
    if (/^> /.test(l)) {
      flush(); const buf = [];
      while (i < lines.length && /^> ?/.test(lines[i])) buf.push(lines[i++].replace(/^> ?/, ''));
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`); continue;
    }
    if (/^\|/.test(l)) {
      flush(); const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]); const body = rows.slice(2).map(cells);
      out.push(`<div class="table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^(- |\d+\. )/.test(l)) {
      flush(); const ordered = /^\d+\. /.test(l); const items = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) {
        let it = lines[i++].replace(/^(- |\d+\. )/, '');
        while (i < lines.length && /^ {2,}\S/.test(lines[i])) it += ' ' + lines[i++].trim();
        const k = items.length + 1;
        items.push(notes && ordered ? `<li id="fn-${k}">${inline(it)} <a class="fn-back" href="#ref-${k}" aria-label="${t.noteBack}">↩︎</a></li>` : `<li>${inline(it)}</li>`);
      }
      out.push(`<${ordered ? 'ol' : 'ul'}${notes && ordered ? ' class="notes"' : ''}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`); continue;
    }
    para.push(l.trim()); i++;
  }
  flush();
  // Roman dipnotları: metindeki ¹ ² ³ … not listesine bağlanır
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'; const seen = new Set();
  return out.join('\n').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => {
    const k = [...m].map((c) => SUP.indexOf(c)).join('');
    const id = seen.has(k) ? '' : ` id="ref-${k}"`; seen.add(k);
    return `<sup class="fn"><a href="#fn-${k}"${id}>${k}</a></sup>`;
  });
}

// ------------------------------------------------------------------ Yazılar
function load(lang) {
  const dir = path.join(__dirname, lang);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
    const meta = {}; m[1].split('\n').forEach((l) => { const k = l.indexOf(':'); meta[l.slice(0, k).trim()] = l.slice(k + 1).trim(); });
    const body = raw.slice(m[0].length);
    const words = body.split(/\s+/).length;
    for (const k of ['baslik', 'ozet']) meta[k] = esc(meta[k]).replace(/(\S)'(\S)/g, '$1’$2');
    return { ...meta, seri: +meta.seri, body, file: f, minutes: Math.max(3, Math.round(words / 210)) };
  });
}
const fmtDate = (d, t) => { const [y, mo, da] = d.split('-').map(Number); return t.lang === 'tr' ? `${da} ${t.months[mo - 1]} ${y}` : `${t.months[mo - 1]} ${da}, ${y}`; };

// ------------------------------------------------------------------ Şablonlar
function heroArt() {
  const w = 560, h = 720, cx = w / 2, by = h - 10;
  const arch = K.archPath(cx, by, 460, 660, 400);
  const outer = K.archPath(cx, by, 496, 690, 400);
  const mid = K.archPath(cx, by, 478, 675, 400);
  let stars = '';
  for (let r = 0; r < 14; r++) for (let c = 0; c < 9; c++) {
    const x = cx - 220 + c * 55 + (r % 2 ? 27 : 0), y = 90 + r * 44;
    if (x < cx - 222 || x > cx + 222) continue;
    stars += `<g class="st" style="animation-delay:${((r * 7 + c * 3) % 11) * 0.11}s">${K.star8(x, y, r % 3 === 0 ? 3.8 : 2.6, '#dcb468')}</g>`;
  }
  return `<svg class="hero-art" viewBox="0 0 ${w} ${h}" role="img" aria-label="Vezir Paşa, kemerin altında">
    <path d="${outer}" fill="none" stroke="#c39338" stroke-width="1.6"/>
    <path d="${mid}" fill="none" stroke="#dcb468" stroke-width="5" stroke-dasharray="2 5" opacity=".8"/>
    <path d="${arch}" fill="#0b1a3d"/>
    <clipPath id="ha"><path d="${arch}"/></clipPath>
    <g clip-path="url(#ha)">${stars}<circle cx="${cx + 130}" cy="170" r="40" fill="#dcb468"/><circle cx="${cx + 148}" cy="159" r="36" fill="#0b1a3d"/></g>
    ${K.vezir(cx, by, 1.12, { mood: 'calm' })}
  </svg>`;
}
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -480 300 300"><rect x="-150" y="-480" width="300" height="300" rx="56" fill="#10224d"/>${K.vezir(0, 0, 1, { mood: 'calm' })}</svg>`;

function layout({ t, title, desc, body, rel, cls, image }) {
  const alt = t.lang === 'tr' ? 'en/' : '';
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${image ? `<meta property="og:image" content="https://yagiz-tyl.github.io/vezir/assets/kapaklar/${image}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="${rel}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${rel}assets/fonts/Gloock-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${rel}assets/fonts/CrimsonPro-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${rel}assets/site.css">
</head>
<body class="${cls}">
<a class="skip" href="#icerik">${t.lang === 'tr' ? 'İçeriğe geç' : 'Skip to content'}</a>
<header class="bar">
  <a class="mark" href="${rel}${t.lang === 'tr' ? '' : 'en/'}index.html">${t.site}</a>
  <nav>
    <a href="${rel}${t.lang === 'tr' ? '' : 'en/'}index.html#bolumler">${t.nav.posts}</a>
    <a href="https://lichess.org/@/CLAUDE_BOT-1" rel="noopener">${t.nav.bot}</a>
    <a href="${REPO}" rel="noopener">${t.nav.code}</a>
    <a href="${rel}${t.lang === 'tr' ? 'en/' : ''}index.html" lang="${t.other}" hreflang="${t.other}">${t.otherLabel}</a>
  </nav>
</header>
${body}
<footer class="foot">
  <div class="foot-in">
    <svg viewBox="-110 -470 220 480" class="foot-vezir" aria-hidden="true">${K.vezir(0, 0, 1, { mood: 'calm' })}</svg>
    <p>${t.footer}<br><a href="${REPO}" rel="noopener">${t.footerCode}</a></p>
  </div>
</footer>
</body>
</html>
`;
}
const postHref = (t, p, rel) => `${rel}${t.postDir}/${p.slug}.html`;

function home(t, posts) {
  const rel = t.lang === 'tr' ? '' : '../';
  const items = posts.map((p, i) => `
    <article class="plate ${i % 2 ? 'flip' : ''}">
      <a class="plate-img" href="${postHref(t, p, rel)}" tabindex="-1" aria-hidden="true"><img src="${rel}assets/kapaklar/${p.kapak}" alt="" width="1600" height="900" loading="${i ? 'lazy' : 'eager'}"></a>
      <div class="plate-text">
        <p class="num">${t.levha} ${ROMAN[p.seri]}</p>
        <h3><a href="${postHref(t, p, rel)}">${p.baslik}</a></h3>
        <p class="sum">${p.ozet}</p>
        <p class="meta">${fmtDate(p.tarih, t)}, ${t.read(p.minutes)}</p>
      </div>
    </article>`).join('');
  const body = `
<main id="icerik">
  <section class="hero">
    <div class="hero-text">
      <h1><span>${t.heroTitle[0]}</span> <span>${t.heroTitle[1]}</span></h1>
      <p>${t.heroText}</p>
      <a class="cta" href="${postHref(t, posts[0], rel)}">${t.heroCta}</a>
    </div>
    ${heroArt()}
  </section>
  <section class="plates" id="bolumler">
    <div class="plates-head"><h2>${t.listTitle}</h2><p>${t.listNote}</p></div>
    ${items}
  </section>
</main>`;
  return layout({ t, title: t.site, desc: t.heroText, body, rel, cls: 'home', image: posts[0].kapak });
}

function post(t, p, posts) {
  const rel = t.lang === 'tr' ? '../' : '../../';
  const i = posts.indexOf(p), prev = posts[i - 1], next = posts[i + 1];
  const body = `
<main id="icerik">
  <header class="post-head">
    <p class="num">${t.levha} ${ROMAN[p.seri]}</p>
    <h1>${p.baslik}</h1>
    <p class="sum">${p.ozet}</p>
    <p class="meta">${fmtDate(p.tarih, t)}, ${t.read(p.minutes)}</p>
  </header>
  <figure class="cover"><img src="${rel}assets/kapaklar/${p.kapak}" alt="" width="1600" height="900"></figure>
  <article class="prose">
${markdown(p.body, t)}
  </article>
  <nav class="pager">
    ${prev ? `<a class="prev" href="${postHref(t, prev, rel)}"><span>${t.prev}</span>${prev.baslik}</a>` : '<span></span>'}
    ${next ? `<a class="next" href="${postHref(t, next, rel)}"><span>${t.next}</span>${next.baslik}</a>` : `<a class="next" href="${rel}${t.lang === 'tr' ? '' : 'en/'}index.html#bolumler"><span>${t.back}</span>${t.listTitle}</a>`}
  </nav>
</main>`;
  return layout({ t, title: `${p.baslik} | ${t.site}`, desc: p.ozet, body, rel, cls: 'post', image: p.kapak });
}

// Lichess'e yapıştırmalık: başlık, giriş ve kapak ayrı alanlara; gövde düz markdown.
function lichessPack(t, p) {
  const tr = t.lang === 'tr';
  return `${tr ? 'BAŞLIK' : 'TITLE'}: ${p.baslik}
${tr ? 'GİRİŞ' : 'INTRO'}: ${p.ozet}
${tr ? 'KAPAK' : 'COVER'}: blog/kapaklar/${p.kapak}
${tr ? 'ETİKETLER' : 'TOPICS'}: Chess engine, Chess bot, Software Development
------------------------------------------------------------------ ${tr ? 'aşağıdan itibaren gövdeye yapıştır' : 'paste everything below into the body'}

${p.body.trim().replace(/^# .*\n+/, '')}
`;
}

// ------------------------------------------------------------------ Üret
function writeFile(f, s) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); }
fs.mkdirSync(path.join(DOCS, 'assets', 'kapaklar'), { recursive: true });
for (const f of fs.readdirSync(path.join(__dirname, 'kapaklar')).filter((f) => f.endsWith('.jpg'))) {
  const out = path.join(DOCS, 'assets', 'kapaklar', f);
  execFileSync('convert', [path.join(__dirname, 'kapaklar', f), '-strip', '-quality', '84', '-sampling-factor', '4:2:0', out]);
}
writeFile(path.join(DOCS, 'assets', 'favicon.svg'), favicon);
writeFile(path.join(DOCS, '.nojekyll'), '');
for (const lang of ['tr', 'en']) {
  const t = T[lang];
  if (!fs.existsSync(path.join(__dirname, lang))) continue;
  const posts = load(lang);
  if (!posts.length) continue;
  writeFile(path.join(DOCS, lang === 'tr' ? '' : 'en', 'index.html'), home(t, posts));
  for (const p of posts) {
    writeFile(path.join(DOCS, t.postDir, `${p.slug}.html`), post(t, p, posts));
    writeFile(path.join(__dirname, 'lichess', lang, p.file), lichessPack(t, p));
  }
  console.log(lang, posts.length, 'yazı');
}
