// Divan Geometrisi: kapaklar için ortak çizim parçaları (SVG metni üretir).
const P = {
  paper: '#efe5cf', paper2: '#e6d9bd', ink: '#1d1b29', cobalt: '#1f4aa0', deep: '#13295e', night: '#0f1d40',
  turq: '#2f9c95', coral: '#c4442f', gold: '#c39338', goldL: '#dcb468', cream: '#f8f1e1', skin: '#e6c19a', fold: '#d8cbb0',
};
const W = 1600, H = 900;
const EN = process.env.KAPAK_DIL === 'en';
/** Kapak metni: Türkçe ya da İngilizce. */
const tx = (tr, en) => (EN ? en : tr);

function defs(extra = '') {
  return `<defs>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7" result="n"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0.55 0" />
  </filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="3"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.35  0 0 0 0 0.2  0 0 0 0.16 0" />
  </filter>
  ${extra}
</defs>`;
}

/** Kâğıt yüzeyi: düz renk + iri lekelenme + ince tane. */
function paper(color = P.paper) {
  return `<rect width="${W}" height="${H}" fill="${color}"/>
  <rect width="${W}" height="${H}" filter="url(#mottle)"/>`;
}
function grainTop(op = 0.32) {
  return `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${op}" style="mix-blend-mode:multiply"/>`;
}

/** Sekiz köşeli yıldız (iki kare). */
function star8(cx, cy, r, fill, rot = 0) {
  const s = r * 0.7071 * 2; // karenin kenarı, köşesi r'de
  const h = s / 2;
  return `<g transform="translate(${cx} ${cy}) rotate(${rot})">
    <rect x="${-h}" y="${-h}" width="${s}" height="${s}" fill="${fill}"/>
    <rect x="${-h}" y="${-h}" width="${s}" height="${s}" fill="${fill}" transform="rotate(45)"/></g>`;
}
/** Sekiz köşeli yıldız (çizgi). */
function star8o(cx, cy, r, stroke, sw = 1.5) {
  const s = r * 1.4142, h = s / 2;
  return `<g transform="translate(${cx} ${cy})" fill="none" stroke="${stroke}" stroke-width="${sw}">
    <rect x="${-h}" y="${-h}" width="${s}" height="${s}"/><rect x="${-h}" y="${-h}" width="${s}" height="${s}" transform="rotate(45)"/></g>`;
}

/** Tezhip çerçevesi: çift altın çizgi + köşe yıldızları. */
function frame(inset = 34, color = P.gold) {
  const a = inset, b = inset + 9;
  const c = (x, y) => star8(x, y, 9, color, 0) + `<circle cx="${x}" cy="${y}" r="2.6" fill="${P.paper}"/>`;
  return `<g>
    <rect x="${a}" y="${a}" width="${W - 2 * a}" height="${H - 2 * a}" fill="none" stroke="${color}" stroke-width="2"/>
    <rect x="${b}" y="${b}" width="${W - 2 * b}" height="${H - 2 * b}" fill="none" stroke="${color}" stroke-width="0.8"/>
    ${c(a + 4.5, a + 4.5)}${c(W - a - 4.5, a + 4.5)}${c(a + 4.5, H - a - 4.5)}${c(W - a - 4.5, H - a - 4.5)}
  </g>`;
}

/** Sivri (Osmanlı) kemer yolu: taban genişliği w, omuz yüksekliği sh, toplam yükseklik h; (cx, taban y). */
function archPath(cx, by, w, h, sh) {
  const l = cx - w / 2, r = cx + w / 2, top = by - h, shoulder = by - sh;
  return `M ${l} ${by} L ${l} ${shoulder} C ${l} ${shoulder - (sh - (by - h)) * 0} ${l + w * 0.02} ${top + (shoulder - top) * 0.35} ${cx} ${top}
          C ${r - w * 0.02} ${top + (shoulder - top) * 0.35} ${r} ${shoulder} ${r} ${shoulder} L ${r} ${by} Z`;
}

function label(x, y, text0, { size = 17, color = P.ink, anchor = 'start', spacing = 4.5, op = 1 } = {}) {
  const text = text0.toLocaleUpperCase(EN ? 'en' : 'tr');
  return `<text x="${x}" y="${y}" font-family="Arsenal SC" font-size="${size}" letter-spacing="${spacing}" fill="${color}" text-anchor="${anchor}" opacity="${op}">${text}</text>`;
}
function mono(x, y, text, { size = 16, color = P.ink, anchor = 'start', spacing = 1.5, op = 1 } = {}) {
  return `<text x="${x}" y="${y}" font-family="DM Mono" font-size="${size}" letter-spacing="${spacing}" fill="${color}" text-anchor="${anchor}" opacity="${op}">${text}</text>`;
}
function display(x, y, text, { size = 80, color = P.ink, anchor = 'start', spacing = 0, op = 1, italic = false } = {}) {
  return `<text x="${x}" y="${y}" font-family="${italic ? 'Crimson Pro' : 'Gloock'}" ${italic ? 'font-style="italic"' : ''} font-size="${size}" letter-spacing="${spacing}" fill="${color}" text-anchor="${anchor}" opacity="${op}">${text}</text>`;
}

/**
 * Vezir Paşa: satranç taşı gövdeli, kallavi sarıklı vezir. Orijin taban ortası, yükseklik ~440 birim.
 * o: { kaftan, trim, base, mood: 'calm'|'proud'|'shock'|'frozen', look: -1..1 }
 */
function vezir(x, y, s = 1, o = {}) {
  const kaftan = o.kaftan ?? P.coral, trim = o.trim ?? P.gold, base = o.base ?? P.cobalt, ink = o.ink ?? P.ink;
  const skin = o.skin ?? P.skin, turban = o.turban ?? P.cream, mood = o.mood ?? 'calm', lk = (o.look ?? 0) * 4;
  // Gövde (satranç taşı profili): tabandan boyna içbükey.
  const body = `M -66 -52 C -60 -92 -40 -150 -33 -200 C -30 -218 -30 -226 -34 -236 L 34 -236 C 30 -226 30 -218 33 -200 C 40 -150 60 -92 66 -52 Z`;
  const frogs = [-80, -104, -128, -152, -176].map((yy, i) => {
    const w = 22 - i * 2.4;
    return `<line x1="${-w}" y1="${yy}" x2="${w}" y2="${yy}" stroke="${trim}" stroke-width="3.2" stroke-linecap="round"/>
            <circle cx="${-w}" cy="${yy}" r="3.4" fill="${trim}"/><circle cx="${w}" cy="${yy}" r="3.4" fill="${trim}"/>`;
  }).join('');
  let eyes, brows, mouth = '';
  if (mood === 'shock') {
    eyes = `<circle cx="${-13 + lk}" cy="-276" r="6.2" fill="${P.cream}" stroke="${ink}" stroke-width="2.2"/><circle cx="${13 + lk}" cy="-276" r="6.2" fill="${P.cream}" stroke="${ink}" stroke-width="2.2"/>
            <circle cx="${-13 + lk}" cy="-276" r="2.2" fill="${ink}"/><circle cx="${13 + lk}" cy="-276" r="2.2" fill="${ink}"/>`;
    brows = `<path d="M -22 -292 Q -14 -298 -6 -293" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M 6 -293 Q 14 -298 22 -292" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    mouth = `<ellipse cx="0" cy="-246" rx="4.5" ry="5.5" fill="${ink}"/>`;
  } else if (mood === 'frozen') {
    eyes = `<line x1="-19" y1="-276" x2="-8" y2="-276" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><line x1="8" y1="-276" x2="19" y2="-276" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
    brows = `<path d="M -22 -287 L -6 -285" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><path d="M 6 -285 L 22 -287" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;
  } else if (mood === 'proud') {
    eyes = `<path d="M -20 -275 Q -13 -281 -6 -275" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M 6 -275 Q 13 -281 20 -275" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    brows = `<path d="M -23 -289 Q -14 -293 -5 -288" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M 5 -288 Q 14 -293 23 -289" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  } else {
    eyes = `<circle cx="${-13 + lk}" cy="-275" r="3.6" fill="${ink}"/><circle cx="${13 + lk}" cy="-275" r="3.6" fill="${ink}"/>`;
    brows = `<path d="M -22 -287 Q -14 -291 -6 -287" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M 6 -287 Q 14 -291 22 -287" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
  // Bıyık: iki kıvrık uç.
  const must = mood === 'shock'
    ? `<path d="M 0 -258 C -12 -264 -26 -260 -34 -250 C -38 -245 -44 -246 -46 -252 C -44 -242 -34 -240 -26 -247 C -18 -253 -8 -252 0 -252 Z" fill="${ink}"/>
       <path d="M 0 -258 C 12 -264 26 -260 34 -250 C 38 -245 44 -246 46 -252 C 44 -242 34 -240 26 -247 C 18 -253 8 -252 0 -252 Z" fill="${ink}"/>`
    : `<path d="M 0 -259 C -12 -266 -27 -262 -35 -254 C -41 -248 -48 -252 -47 -260 C -51 -250 -44 -240 -33 -245 C -22 -250 -10 -252 0 -251 Z" fill="${ink}"/>
       <path d="M 0 -259 C 12 -266 27 -262 35 -254 C 41 -248 48 -252 47 -260 C 51 -250 44 -240 33 -245 C 22 -250 10 -252 0 -251 Z" fill="${ink}"/>`;
  // Kallavi: uzun, şeker külahı biçimli sarık + çapraz altın şerit + kabarık taban sargısı.
  const cid = 'kal' + Math.round(x * 7 + y * 13 + s * 1000);
  const kal = `M -40 -304 C -45 -360 -38 -408 -27 -438 C -18 -458 18 -458 27 -438 C 38 -408 45 -360 40 -304 Z`;
  const folds = [-336, -366, -394, -420].map((yy, i) => { const w = 42 - i * 4.5; return `<path d="M ${-w} ${yy} Q 0 ${yy + 9} ${w} ${yy}" stroke="${P.fold}" stroke-width="1.6" fill="none"/>`; }).join('');
  const band = `<g clip-path="url(#${cid})"><path d="M -50 -330 L 50 -420 L 50 -400 L -50 -310 Z" fill="${trim}"/></g>`;
  const kalTop = '';
  const wrap = `<path d="M -54 -300 C -56 -326 56 -326 54 -300 C 52 -286 -52 -286 -54 -300 Z" fill="${turban}"/>
    <path d="M -52 -302 C -20 -292 20 -292 52 -302" stroke="${P.fold}" stroke-width="1.8" fill="none"/>
    <path d="M -50 -311 C -18 -302 18 -302 50 -311" stroke="${P.fold}" stroke-width="1.4" fill="none"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-96" y="-28" width="192" height="28" rx="3" fill="${base}"/>
    <rect x="-82" y="-40" width="164" height="12" rx="2" fill="${trim}"/>
    <rect x="-72" y="-56" width="144" height="16" rx="3" fill="${base}"/>
    <path d="${body}" fill="${kaftan}"/>
    <path d="M -9 -60 L -6 -232 L 6 -232 L 9 -60 Z" fill="${P.deep}" opacity="0.92"/>
    ${frogs}
    <ellipse cx="0" cy="-238" rx="40" ry="9" fill="${trim}"/>
    <circle cx="0" cy="-268" r="35" fill="${skin}"/>
    ${eyes}${brows}${must}${mouth}
    <g transform="translate(0 -7)"><clipPath id="${cid}"><path d="${kal}"/></clipPath><path d="${kal}" fill="${turban}"/>${folds}${band}${wrap}</g>
  </g>`;
}

function svg(body, extraDefs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs(extraDefs)}${body}</svg>`;
}

if (typeof module !== 'undefined') module.exports = { EN, tx, P, W, H, defs, paper, grainTop, star8, star8o, frame, archPath, label, mono, display, vezir, svg };
