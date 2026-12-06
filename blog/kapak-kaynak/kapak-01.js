const L = require('./lib.js'); const { P, W, H } = L;
exports.name = '01-dogus' + (L.EN ? '-en' : '');
exports.svg = () => {
  const cx = 800, by = 790;
  // Kemerin içi: gece göğü, sabırla dizilmiş altın yıldızlar.
  let stars = '';
  for (let r = 0; r < 14; r++) for (let c = 0; c < 9; c++) {
    const x = cx - 240 + c * 60 + (r % 2 ? 30 : 0), y = 150 + r * 46;
    if (x < cx - 250 || x > cx + 250) continue;
    stars += L.star8(x, y, r % 3 === 0 ? 4.2 : 2.8, P.goldL, 0);
  }
  // Sol: başlangıç konumunun doluluk bitboard'u (0xFFFF00000000FFFF).
  let grid = ''; const gx = 160, gy = 300, cs = 30;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const on = r < 2 || r > 5;
    grid += `<rect x="${gx + c * cs}" y="${gy + r * cs}" width="${cs}" height="${cs}" fill="${(r + c) % 2 ? P.paper2 : P.paper}" stroke="${P.ink}" stroke-width="0.6" stroke-opacity="0.35"/>`;
    grid += on ? `<circle cx="${gx + c * cs + cs / 2}" cy="${gy + r * cs + cs / 2}" r="6.5" fill="${r < 2 ? P.ink : P.coral}"/>` : `<circle cx="${gx + c * cs + cs / 2}" cy="${gy + r * cs + cs / 2}" r="1.6" fill="${P.ink}" opacity="0.35"/>`;
  }
  const arch = L.archPath(cx, by, 520, 680, 430);
  const archOuter = L.archPath(cx, by, 556, 712, 430);
  return L.svg(`
    ${L.paper()}
    <path d="${archOuter}" fill="none" stroke="${P.gold}" stroke-width="2"/>
    <path d="${arch}" fill="${P.night}"/>
    <clipPath id="ac"><path d="${arch}"/></clipPath>
    <g clip-path="url(#ac)">${stars}
      <circle cx="${cx + 150}" cy="230" r="44" fill="${P.goldL}"/><circle cx="${cx + 170}" cy="218" r="40" fill="${P.night}"/>
    </g>
    ${L.vezir(cx, by, 1.22, { mood: 'proud' })}
    <line x1="120" y1="${by}" x2="${W - 120}" y2="${by}" stroke="${P.ink}" stroke-width="2"/>
    <line x1="120" y1="${by + 8}" x2="${W - 120}" y2="${by + 8}" stroke="${P.gold}" stroke-width="1"/>
    ${grid}
    ${L.label(gx, gy - 28, L.tx('Başlangıç · 64 bit', 'Start · 64 bits'), { size: 16, op: 0.8 })}
    ${L.mono(gx, gy + 8 * cs + 40, '0xFFFF00000000FFFF', { size: 17, color: P.cobalt })}
    ${L.label(W - 160, 330, L.tx('perft · derinlik 5', 'perft · depth 5'), { size: 16, anchor: 'end', op: 0.8 })}
    ${L.display(W - 160, 418, L.tx('4 865 609', '4,865,609'), { size: 62, anchor: 'end', color: P.ink })}
    <line x1="${W - 420}" y1="452" x2="${W - 160}" y2="452" stroke="${P.coral}" stroke-width="3"/>
    ${L.label(W - 160, 500, L.tx('ne bir eksik · ne bir fazla', 'not one more · not one less'), { size: 15, anchor: 'end', op: 0.7 })}
    ${L.label(120, by + 52, L.tx('Levha I', 'Plate I'), { size: 18, color: P.coral })}
    ${L.label(W - 120, by + 52, L.tx('Vezir · divan defteri', 'Vezir · the divan notebook'), { size: 18, anchor: 'end', op: 0.75 })}
    ${L.frame()}
    ${L.grainTop()}
  `);
};
