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
 * Vezir Paşa: satranç taşı gövdeli, kallavi sarıklı, kürk yakalı kaftanlı, sakallı sadrazam. Orijin taban ortası, yükseklik ~470 birim.
 * o: { kaftan, trim, base, robe, mood: 'calm'|'proud'|'shock'|'frozen', look: -1..1 }
 */
let VID = 0;
/** Rengi koyulaştır (k<1) ya da açıklaştır (k>1). */
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function vezir(x, y, s = 1, o = {}) {
  const id = 'vz' + (++VID);
  const kaftan = o.kaftan ?? P.coral, trim = o.trim ?? P.gold, base = o.base ?? P.cobalt, ink = o.ink ?? P.ink;
  const skin = o.skin ?? P.skin, turban = o.turban ?? P.cream, mood = o.mood ?? 'calm', lk = (o.look ?? 0) * 3;
  const robe = o.robe ?? P.deep, beard = o.beard ?? '#4a3829';
  const sable = o.fur ?? '#5e412d', sableL = '#8f6a4a', dark = shade(kaftan, 0.72), skinD = '#c49a74';
  const OL = `stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"`, ol = `stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"`;
  // Taban: tornada çekilmiş satranç taşı ayağı.
  const foot = 'M -104 0 L 104 0 C 108 -8 106 -18 96 -22 C 104 -26 104 -36 92 -38 L 78 -44 C 70 -46 70 -52 76 -56 L -76 -56 C -70 -52 -70 -46 -78 -44 L -92 -38 C -104 -36 -104 -26 -96 -22 C -106 -18 -108 -8 -104 0 Z';
  // Kaftan: vezir taşının gövdesi gibi, belde daralıp eteğe açılan.
  const body = 'M -94 -58 C -86 -92 -62 -116 -58 -142 C -55 -168 -66 -196 -82 -218 C -70 -234 -40 -242 0 -242 C 40 -242 70 -234 82 -218 C 66 -196 55 -168 58 -142 C 62 -116 86 -92 94 -58 Z';
  // Çintemani: iri, seyrek motif.
  const cint = `<pattern id="${id}p" width="58" height="52" patternUnits="userSpaceOnUse" patternTransform="translate(-29 -10)">
      <circle cx="14" cy="9" r="4.6" fill="${trim}"/><circle cx="24" cy="9" r="4.6" fill="${trim}"/><circle cx="19" cy="1" r="4.6" fill="${trim}"/>
      <path d="M 7 21 q 6 -5 12 0 t 12 0" stroke="${trim}" stroke-width="2.3" fill="none"/><path d="M 7 27 q 6 -5 12 0 t 12 0" stroke="${trim}" stroke-width="2.3" fill="none"/>
      <circle cx="43" cy="35" r="4.6" fill="${trim}"/><circle cx="53" cy="35" r="4.6" fill="${trim}"/><circle cx="48" cy="27" r="4.6" fill="${trim}"/>
      <path d="M 36 47 q 6 -5 12 0 t 12 0" stroke="${trim}" stroke-width="2.3" fill="none"/></pattern>`;
  const folds = [[-50, -126, -60, -96, -76, -74, -86, -60], [-36, -128, -40, -100, -48, -78, -54, -60], [36, -128, 40, -100, 48, -78, 54, -60], [50, -126, 60, -96, 76, -74, 86, -60]]
    .map(([a, b, c, d, e, f, g, h]) => `<path d="M ${a} ${b} C ${c} ${d} ${e} ${f} ${g} ${h}" stroke="${dark}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`).join('');
  const inner = 'M -21 -58 L -12 -234 L 12 -234 L 21 -58 Z';
  const frogs = [-78, -98, -118, -186, -206].map((yy) => {
    const w = 6 + ((yy + 234) / 176) * 8;
    return `<path d="M ${-w} ${yy} C ${-w / 2} ${yy - 3} ${w / 2} ${yy - 3} ${w} ${yy}" stroke="${trim}" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="${-w}" cy="${yy}" r="2.4" fill="${trim}"/><circle cx="${w}" cy="${yy}" r="2.4" fill="${trim}"/>`;
  }).join('');
  const lapL = 'M -34 -58 L -21 -58 L -10 -232 L -24 -234 Z', lapR = 'M 34 -58 L 21 -58 L 10 -232 L 24 -234 Z';
  const sash = `<g clip-path="url(#${id}c)"><rect x="-100" y="-154" width="200" height="22" fill="${trim}"/>
      <rect x="-100" y="-145" width="200" height="4" fill="${P.coral}"/>
      <path d="M -100 -150.5 L 100 -150.5 M -100 -135.5 L 100 -135.5" stroke="${P.goldL}" stroke-width="1.1" stroke-dasharray="2 3"/></g>
      <path d="M -100 -154 L 100 -154 M -100 -132 L 100 -132" stroke="${ink}" stroke-width="1.1" clip-path="url(#${id}c)"/>
      <path d="M -40 -134 C -42 -122 -46 -112 -48 -100 L -40 -101 C -38 -112 -35 -122 -33 -134 Z" fill="${trim}" ${ol}/>
      <path d="M -49 -100 L -51 -92 M -45 -100.5 L -45 -92 M -41 -101 L -39 -93" stroke="${trim}" stroke-width="1.6" stroke-linecap="round"/>`;
  // Kollar (kapaniçe yenleri) ve samur kolluklar.
  const arm = (sx) => `<path d="M ${sx * 82} -218 C ${sx * 68} -198 ${sx * 57} -172 ${sx * 57} -150 L ${sx * 44} -148 L ${sx * 26} -150 L ${sx * 26} -165 L ${sx * 42} -168 C ${sx * 52} -174 ${sx * 60} -192 ${sx * 70} -214 Z" fill="${dark}" ${OL}/>
      <path d="M ${sx * 22} -168 C ${sx * 30} -171 ${sx * 38} -170 ${sx * 42} -167 L ${sx * 44} -148 C ${sx * 38} -145 ${sx * 30} -146 ${sx * 22} -148 Z" fill="${sable}" ${ol}/>`;
  // Ferman: yarı açılmış, hat yazılı, kırmızı mühürlü.
  const ferman = `<g transform="rotate(-6 0 -160)">
      <path d="M -30 -166 L 30 -166 L 29 -118 C 20 -112 8 -121 -2 -115 C -12 -110 -22 -118 -30 -113 Z" fill="${P.cream}" ${ol}/>
      <path d="M -8 -156 c -9 -7 -10 5 -1 3 c 9 -2 10 -10 1 -6 M 2 -154 q 4 -8 8 0 M -14 -152 l 30 0" stroke="${trim}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      ${[-144, -136, -128].map((yy, i) => `<path d="M -22 ${yy} q 5 -3.5 10 0 t 10 0 t 10 0 ${i < 2 ? 't 10 0' : ''}" stroke="${ink}" stroke-width="1.15" fill="none" opacity=".85"/>`).join('')}
      <path d="M 20 -118 l -3 20 l 4 -3 l 3 4 Z" fill="${P.coral}" ${ol}/><circle cx="20" cy="-120" r="6.5" fill="${P.coral}" ${ol}/><circle cx="20" cy="-120" r="2.6" fill="${trim}"/>
      <rect x="-46" y="-173" width="92" height="12" rx="6" fill="${P.cream}" ${ol}/>
      <ellipse cx="-46" cy="-167" rx="3.5" ry="6" fill="${P.fold}" ${ol}/><ellipse cx="46" cy="-167" rx="3.5" ry="6" fill="${P.fold}" ${ol}/>
      <ellipse cx="-23" cy="-165" rx="9.5" ry="7.5" fill="${skin}" ${ol}/><ellipse cx="23" cy="-165" rx="9.5" ry="7.5" fill="${skin}" ${ol}/></g>`;
  // Samur yaka: geniş, taşın yakası gibi bir disk.
  let scal = '';
  for (let i = 0; i <= 22; i++) { const xx = -86 + i * (172 / 22); const yy = -230 + 19 * Math.sqrt(Math.max(0, 1 - (xx / 92) ** 2)); scal += `<circle cx="${xx.toFixed(1)}" cy="${(yy - 1).toFixed(1)}" r="5.2" fill="${sable}"/>`; }
  let tips = '';
  for (let i = 0; i < 26; i++) { const t = (i * 37) % 26 / 26, xx = -78 + t * 156, yy = -236 + ((i * 53) % 13) + 6 * Math.sqrt(Math.max(0, 1 - (xx / 92) ** 2)); tips += `<path d="M ${xx.toFixed(1)} ${yy.toFixed(1)} l ${(i % 3) - 1} 6" stroke="${sableL}" stroke-width="1.4" stroke-linecap="round"/>`; }
  let tufts = ''; for (let i = 0; i <= 18; i++) { const xx = -80 + i * (160 / 18); const yy = -230 - 19 * Math.sqrt(Math.max(0, 1 - (xx / 92) ** 2)); tufts += `<circle cx="${xx.toFixed(1)}" cy="${(yy + 2).toFixed(1)}" r="4.6" fill="${sable}"/>`; }
  const collar = `<g><ellipse cx="0" cy="-230" rx="92" ry="20" fill="${sable}" ${OL}/>${tufts}${scal}${tips}</g>`;
  // Yüz.
  const lidY = mood === 'proud' ? 3.2 : 0;
  const eye = (sx) => {
    const ex = sx * 15 + lk, ey = -282;
    if (mood === 'shock') return `<circle cx="${ex}" cy="${ey}" r="6.2" fill="${P.cream}" ${ol}/><circle cx="${ex}" cy="${ey}" r="2.6" fill="${ink}"/>`;
    if (mood === 'frozen') return `<path d="M ${ex - 9} ${ey} L ${ex + 9} ${ey}" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
    return `<path d="M ${ex - 10} ${ey} C ${ex - 5} ${ey - 5} ${ex + 5} ${ey - 5} ${ex + 10} ${ey} C ${ex + 5} ${ey + 4} ${ex - 5} ${ey + 4} ${ex - 10} ${ey} Z" fill="${P.cream}"/>
      <circle cx="${ex + lk * 0.4}" cy="${ey + 0.6}" r="3.9" fill="${ink}"/>
      <path d="M ${ex - 11} ${ey + 0.6} C ${ex - 6} ${ey - 7} ${ex + 6} ${ey - 7} ${ex + 11} ${ey + 0.6} C ${ex + 6} ${ey - 2.2 + lidY} ${ex - 6} ${ey - 2.2 + lidY} ${ex - 11} ${ey + 0.6} Z" fill="${ink}"/>
      <path d="M ${ex - 6} ${ey + 3.6} Q ${ex} ${ey + 5.6} ${ex + 6} ${ey + 3.6}" stroke="${skinD}" stroke-width="1" fill="none"/>`;
  };
  const by = mood === 'shock' ? -6 : mood === 'proud' ? -2 : 0;
  const brow = (sx) => `<path d="M ${sx * 5} ${-292 + by} C ${sx * 12} ${-297 + by} ${sx * 20} ${-298 + by} ${sx * 28} ${-293 + by} C ${sx * 20} ${-292 + by} ${sx * 12} ${-291.5 + by} ${sx * 5} ${-287 + by} Z" fill="${ink}"/>`;
  const crease = mood === 'shock' ? '' : `<path d="M -2.5 -291 L -1.5 -285 M 2.5 -291 L 1.5 -285" stroke="${skinD}" stroke-width="1" stroke-linecap="round"/>`;
  const nose = `<path d="M -2 -285 C -4 -275 -9 -267 -7.5 -262 C -4.5 -258.5 2.5 -258.5 5.5 -261.5 C 3.5 -266 2.5 -276 2.5 -285 Z" fill="${skinD}"/>`;
  const beardP = `<path d="M -36 -268 C -39 -252 -38 -238 -32 -224 C -28 -208 -18 -198 -8 -194 L 0 -190 L 8 -194 C 18 -198 28 -208 32 -224 C 38 -238 39 -252 36 -268 C 31 -260 22 -256 12 -255 C 4 -259 -4 -259 -12 -255 C -22 -256 -31 -260 -36 -268 Z" fill="${beard}" ${OL}/>
      <path d="M -22 -240 C -22 -228 -19 -218 -14 -209 M -9 -246 C -10 -232 -8 -220 -5 -207 M 9 -246 C 10 -232 8 -220 5 -207 M 22 -240 C 22 -228 19 -218 14 -209 M 0 -250 L 0 -205" stroke="#5c4636" stroke-width="1.3" fill="none"/>
      <path d="M -16 -244 C -17 -232 -14 -222 -10 -213 M 15 -238 C 15 -228 13 -220 10 -213 M -29 -246 C -29 -236 -27 -228 -24 -222" stroke="${P.cream}" stroke-width="1.6" fill="none" opacity=".55" stroke-linecap="round"/>`;
  const shockMouth = mood === 'shock' ? `<ellipse cx="0" cy="-246" rx="6" ry="8" fill="#6b2a1e" ${ol}/>` : '';
  const must = [-1, 1].map((sx) => `<path d="M 0 -259 C ${sx * -10} -264 ${sx * -24} -262 ${sx * -32} -254 C ${sx * -38} -248 ${sx * -42} -240 ${sx * -44} -232 C ${sx * -45} -228 ${sx * -41} -227 ${sx * -40} -231 C ${sx * -36} -241 ${sx * -26} -249 ${sx * -12} -253 C ${sx * -6} -254.5 ${sx * -2} -255 0 -255 Z" fill="${shade(beard, 0.55)}" stroke="${ink}" stroke-width="1"/><path d="M ${sx * -8} -258 C ${sx * -18} -259 ${sx * -26} -255 ${sx * -32} -249" stroke="${P.cream}" stroke-width="1.1" fill="none" opacity=".45"/>`).join('');
  // Kallavi: yukarı doğru hafifçe genişleyen uzun sarık, çapraz sırma şerit.
  const kal = 'M -36 -306 C -40 -360 -46 -410 -50 -436 C -50 -448 -30 -452 0 -452 C 30 -452 50 -448 50 -436 C 46 -410 40 -360 36 -306 Z';
  const kfolds = [[-340, 3], [-364, -2], [-393, 2], [-421, -1]].map(([yy, t]) => { const w = 37 + (-(yy) - 306) * 0.09; return `<path d="M ${-w} ${yy + t} Q 0 ${yy + 9} ${w} ${yy - t}" stroke="${P.fold}" stroke-width="1.7" fill="none"/>`; }).join('');
  const band = `<g clip-path="url(#${id}k)"><path d="M -60 -334 L 60 -424 L 60 -400 L -60 -310 Z" fill="${trim}"/>
      <path d="M -60 -322 L 60 -412" stroke="${P.coral}" stroke-width="2.6"/>
      <path d="M -60 -331 L 60 -421 M -60 -313 L 60 -403" stroke="${P.goldL}" stroke-width="1.2" stroke-dasharray="2 3"/>
      <path d="M 32 -310 C 36 -350 39 -400 40 -444 L 50 -440 L 50 -300 Z" fill="${P.fold}" opacity=".55"/></g>`;
  const wrap = `<path d="M -49 -300 C -54 -312 -50 -326 -36 -330 C -12 -336 12 -336 36 -330 C 50 -326 54 -312 49 -300 C 40 -290 -40 -290 -49 -300 Z" fill="${turban}" ${OL}/>
    <path d="M -48 -303 C -22 -294 18 -294 48 -304" stroke="${P.fold}" stroke-width="1.8" fill="none"/>
    <path d="M -50 -313 C -16 -302 24 -305 50 -315" stroke="${P.fold}" stroke-width="1.6" fill="none"/>
    <path d="M -42 -324 C -12 -316 14 -315 42 -325" stroke="${P.fold}" stroke-width="1.3" fill="none"/>`;
  const footStars = [-66, -33, 0, 33, 66].map((d) => star8(d, -11, 4.2, P.goldL)).join('');
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <defs>${cint}<clipPath id="${id}c"><path d="${body}"/></clipPath><clipPath id="${id}k"><path d="${kal}"/></clipPath></defs>
    <path d="${foot}" fill="${base}" ${OL}/>
    <path d="M -97 -22 L 97 -22" stroke="${P.goldL}" stroke-width="1.4"/>${footStars}
    <path d="M -84 -41 L 84 -41" stroke="${trim}" stroke-width="5"/>
    <path d="${body}" fill="${kaftan}"/>
    <path d="${body}" fill="url(#${id}p)" opacity=".8"/>
    <g clip-path="url(#${id}c)">${folds}<rect x="-110" y="-70" width="220" height="10" fill="${trim}"/><path d="M -110 -70 L 110 -70" stroke="${ink}" stroke-width="1"/></g>
    <path d="${body}" fill="none" ${OL}/>
    <path d="${inner}" fill="${robe}" ${ol}/>${frogs}
    <path d="${lapL}" fill="${sable}" ${ol}/><path d="${lapR}" fill="${sable}" ${ol}/>
    ${sash}
    ${arm(-1)}${arm(1)}
    ${ferman}
    ${collar}
    <ellipse cx="-38" cy="-277" rx="5" ry="8" fill="${skin}" ${ol}/><ellipse cx="38" cy="-277" rx="5" ry="8" fill="${skin}" ${ol}/>
    <ellipse cx="0" cy="-281" rx="38" ry="45" fill="${skin}" ${OL}/>
    ${beardP}${nose}${must}${shockMouth}<ellipse cx="-21" cy="-266" rx="7" ry="5" fill="${P.coral}" opacity=".22"/><ellipse cx="21" cy="-266" rx="7" ry="5" fill="${P.coral}" opacity=".22"/>${eye(-1)}${eye(1)}${brow(-1)}${brow(1)}${crease}
    <g transform="translate(0 -6)"><path d="${kal}" fill="${turban}"/><g clip-path="url(#${id}k)">${kfolds}</g>${band}<path d="${kal}" fill="none" ${OL}/>${wrap}</g>
  </g>`;
}

function svg(body, extraDefs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs(extraDefs)}${body}</svg>`;
}

if (typeof module !== 'undefined') module.exports = { EN, tx, P, W, H, defs, paper, grainTop, star8, star8o, frame, archPath, label, mono, display, vezir, svg };
