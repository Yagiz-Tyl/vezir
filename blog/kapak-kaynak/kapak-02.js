const L = require('./lib.js'); const { P, W, H } = L;
exports.name = '02-terazi' + (L.EN ? '-en' : '');
function chains(x, y, len, w) {
  return [-w / 2, w / 2].map((d) => `<line x1="${x}" y1="${y}" x2="${x + d}" y2="${y + len}" stroke="${P.gold}" stroke-width="1.6"/>`).join('') + `<circle cx="${x}" cy="${y}" r="5" fill="${P.gold}"/>`;
}
function pan(x, y, w) {
  return `<path d="M ${x - w / 2} ${y} Q ${x} ${y + w * 0.36} ${x + w / 2} ${y} Z" fill="${P.gold}"/>
    <line x1="${x - w / 2 - 6}" y1="${y}" x2="${x + w / 2 + 6}" y2="${y}" stroke="${P.gold}" stroke-width="4" stroke-linecap="round"/>`;
}
function net(x, y) { // y = tabanın üstü
  const layers = [[-44, -18, 8, 34], [-30, -4, 22], [-10]].map((l) => l);
  const cols = [x - 32, x, x + 32];
  const ys = [[y - 16, y - 40, y - 64, y - 88], [y - 28, y - 52, y - 76], [y - 52]];
  let s = '';
  for (let c = 0; c < 2; c++) for (const a of ys[c]) for (const b of ys[c + 1]) s += `<line x1="${cols[c]}" y1="${a}" x2="${cols[c + 1]}" y2="${b}" stroke="${P.ink}" stroke-width="1.2" opacity="0.7"/>`;
  ys.forEach((col, c) => col.forEach((yy) => { s += `<circle cx="${cols[c]}" cy="${yy}" r="7.5" fill="${c === 2 ? P.coral : P.turq}" stroke="${P.ink}" stroke-width="1.5"/>`; }));
  return s;
}
function weight(x, y) { // pirinç ağırlık, üstünde 2,6
  return `<g transform="translate(${x} ${y})">
    <path d="M -20 0 L -15 -30 L 15 -30 L 20 0 Z" fill="${P.goldL}" stroke="${P.ink}" stroke-width="1.6" stroke-linejoin="round"/>
    <rect x="-6" y="-38" width="12" height="8" rx="2" fill="${P.goldL}" stroke="${P.ink}" stroke-width="1.6"/>
    <text x="0" y="-9" font-family="DM Mono" font-size="13" text-anchor="middle" fill="${P.ink}">${L.tx('2,6', '2.6')}</text></g>`;
}
function pawn(x, y, fill) {
  return `<g transform="translate(${x} ${y})">
    <rect x="-34" y="-12" width="68" height="12" rx="2" fill="${fill}"/>
    <path d="M -26 -12 C -22 -30 -12 -46 -12 -62 L 12 -62 C 12 -46 22 -30 26 -12 Z" fill="${fill}"/>
    <ellipse cx="0" cy="-64" rx="20" ry="5" fill="${fill}"/>
    <circle cx="0" cy="-86" r="20" fill="${fill}"/></g>`;
}
exports.svg = () => {
  const cx = 800, by = 790, s = 1.1;
  const pivotY = by - 458 * s - 26;
  const ang = -7 * Math.PI / 180, half = 300;
  const lx = cx - half * Math.cos(ang), ly = pivotY + half * Math.sin(ang) * -1 * -1 - 0;
  const ex = (d) => [cx + d * half * Math.cos(ang), pivotY + d * half * Math.sin(ang)];
  const [lX, lY] = ex(-1), [rX, rY] = ex(1);
  const chain = 230;
  // Sol sütun: iki sigmoid. Yanlış ölçek (yumuşak) mercan, doğru ölçek (dik) turkuaz.
  const gx = 150, gy = 290, gw = 280, gh = 200;
  const curve = (k) => { let d = ''; for (let i = 0; i <= 80; i++) { const t = i / 80, xv = (t - 0.5) * 8, yv = 1 / (1 + Math.exp(-k * xv)); d += `${i ? 'L' : 'M'} ${(gx + t * gw).toFixed(1)} ${(gy + gh - yv * gh).toFixed(1)} `; } return d; };
  return L.svg(`
    ${L.paper()}
    <line x1="120" y1="${by}" x2="${W - 120}" y2="${by}" stroke="${P.ink}" stroke-width="2"/>
    <line x1="120" y1="${by + 8}" x2="${W - 120}" y2="${by + 8}" stroke="${P.gold}" stroke-width="1"/>
    ${L.vezir(cx, by, s, { mood: 'proud', kaftan: P.turq })}
    <line x1="${cx}" y1="${pivotY}" x2="${cx}" y2="${by - 458 * s + 2}" stroke="${P.gold}" stroke-width="5"/>
    <line x1="${lX}" y1="${lY}" x2="${rX}" y2="${rY}" stroke="${P.gold}" stroke-width="7" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${pivotY}" r="11" fill="${P.gold}"/><circle cx="${cx}" cy="${pivotY}" r="4" fill="${P.paper}"/>
    ${L.star8(cx, pivotY - 30, 13, P.gold)}
    <line x1="${cx}" y1="${pivotY - 18}" x2="${cx}" y2="${pivotY - 6}" stroke="${P.gold}" stroke-width="3"/>
    ${chains(lX, lY, chain, 150)}${pan(lX, lY + chain, 170)}${net(lX - 14, lY + chain - 2)}${weight(lX + 52, lY + chain - 1)}
    ${chains(rX, rY, chain, 150)}${pan(rX, rY + chain, 170)}${pawn(rX, rY + chain - 2, P.cobalt)}
    ${L.label(lX, lY + chain + 70, L.tx('Sinir ağı', 'Neural net'), { size: 15, anchor: 'middle', op: 0.8 })}
    ${L.label(rX, rY + chain + 70, L.tx('El yapımı', 'Handcrafted'), { size: 15, anchor: 'middle', op: 0.8 })}

    ${L.label(gx, gy - 30, L.tx('Eğitim hedefi', 'Training target'), { size: 16, op: 0.8 })}
    <rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="none" stroke="${P.ink}" stroke-width="0.8" stroke-opacity="0.4"/>
    <line x1="${gx}" y1="${gy + gh / 2}" x2="${gx + gw}" y2="${gy + gh / 2}" stroke="${P.ink}" stroke-width="0.6" stroke-opacity="0.3" stroke-dasharray="3 4"/>
    <line x1="${gx + gw / 2}" y1="${gy}" x2="${gx + gw / 2}" y2="${gy + gh}" stroke="${P.ink}" stroke-width="0.6" stroke-opacity="0.3" stroke-dasharray="3 4"/>
    <path d="${curve(0.55)}" fill="none" stroke="${P.coral}" stroke-width="3"/>
    <path d="${curve(1.43)}" fill="none" stroke="${P.cobalt}" stroke-width="3"/>
    ${L.mono(gx, gy + gh + 36, L.tx('yanlış ölçek', 'wrong scale'), { size: 15, color: P.coral })}
    ${L.mono(gx, gy + gh + 62, L.tx('doğru ölçek: 2,6', 'right scale: 2.6'), { size: 15, color: P.cobalt })}

    ${L.label(W - 160, 140, L.tx('Unutulan katsayı', 'The forgotten factor'), { size: 16, anchor: 'end', op: 0.8 })}
    ${L.display(W - 160, 262, L.tx('2,6', '2.6'), { size: 132, anchor: 'end' })}
    <line x1="${W - 380}" y1="296" x2="${W - 160}" y2="296" stroke="${P.coral}" stroke-width="3"/>
    ${L.mono(W - 160, 336, '−142  →  +115', { size: 18, anchor: 'end', color: P.ink })}

    ${L.label(120, 836, L.tx('Bölüm II', 'Part II'), { size: 18, color: P.coral })}
    ${L.label(W - 120, 836, L.tx('Vezir · divan defteri', 'Vezir · the divan notebook'), { size: 18, anchor: 'end', op: 0.75 })}
    ${L.frame()}
    ${L.grainTop()}
  `);
};
