const L = require('./lib.js'); const { P, W, H } = L;
exports.name = '05-kum-saati' + (L.EN ? '-en' : '');
exports.svg = () => {
  const cx = 860, t = 205, nk = 468, b = 728, r = 128;
  const glass = `M ${cx - r} ${t} C ${cx - r} ${t + 130} ${cx - 14} ${nk - 48} ${cx - 9} ${nk} C ${cx - 14} ${nk + 48} ${cx - r} ${b - 130} ${cx - r} ${b} L ${cx + r} ${b} C ${cx + r} ${b - 130} ${cx + 14} ${nk + 48} ${cx + 9} ${nk} C ${cx + 14} ${nk - 48} ${cx + r} ${t + 130} ${cx + r} ${t} Z`;
  const pile = `M ${cx - r - 4} ${b} L ${cx - r - 4} ${b - 70} Q ${cx} ${b - 190} ${cx + r + 4} ${b - 70} L ${cx + r + 4} ${b} Z`;
  const topSand = `M ${cx - r} ${nk - 92} Q ${cx} ${nk - 72} ${cx + r} ${nk - 92} L ${cx + r} ${nk + 2} L ${cx - r} ${nk + 2} Z`;
  const post = (x) => `<rect x="${x - 5}" y="${t}" width="10" height="${b - t}" fill="${P.gold}"/>
    ${[t + 40, (t + b) / 2, b - 40].map((y) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="7" fill="${P.gold}"/>`).join('')}`;
  const cap = (y, up) => `<rect x="${cx - 178}" y="${y}" width="356" height="30" rx="4" fill="${P.cobalt}"/>
    <rect x="${cx - 166}" y="${up ? y + 30 : y - 8}" width="332" height="8" fill="${P.gold}"/>
    ${[-120, -60, 0, 60, 120].map((d) => L.star8(cx + d, y + 15, 6, P.goldL)).join('')}`;
  const mark = (y, txt, dash) => `<line x1="${cx - r - 10}" y1="${y}" x2="${cx + r + 10}" y2="${y}" stroke="${P.ink}" stroke-width="2" ${dash ? 'stroke-dasharray="7 6"' : ''} clip-path="url(#g)"/>
    <line x1="${cx + 172}" y1="${y}" x2="${cx + 226}" y2="${y}" stroke="${P.ink}" stroke-width="1" stroke-dasharray="2 4"/>
    ${L.mono(cx + 236, y + 6, txt, { size: 18, color: P.ink })}`;
  const by = 790;
  return L.svg(`
    ${L.paper()}
    <line x1="120" y1="${by}" x2="${W - 120}" y2="${by}" stroke="${P.ink}" stroke-width="2"/>
    <line x1="120" y1="${by + 8}" x2="${W - 120}" y2="${by + 8}" stroke="${P.gold}" stroke-width="1"/>
    <clipPath id="g"><path d="${glass}"/></clipPath>
    <path d="${glass}" fill="${P.cream}" opacity="0.75"/>
    <g clip-path="url(#g)">
      <path d="${topSand}" fill="${P.coral}"/>
      <path d="${pile}" fill="${P.coral}"/>
      <rect x="${cx - 1.6}" y="${nk}" width="3.2" height="${b - nk - 120}" fill="${P.coral}"/>
    </g>
    <path d="${glass}" fill="none" stroke="${P.ink}" stroke-width="2.4"/>
    <path d="M ${cx - r + 22} ${t + 24} C ${cx - r + 22} ${t + 90} ${cx - 70} ${t + 160} ${cx - 50} ${t + 190}" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.7"/>
    ${post(cx - 160)}${post(cx + 160)}
    ${cap(t - 30, true)}${cap(b, false)}
    <rect x="${cx - 190}" y="${b + 46}" width="380" height="${by - b - 46}" fill="${P.deep}"/>
    ${mark(b - 180, L.tx('sert sınır', 'hard limit'), false)}${mark(b - 110, L.tx('yumuşak sınır', 'soft limit'), true)}
    ${L.vezir(440, by, 1.02, { mood: 'calm', look: 1, kaftan: P.coral })}

    ${L.label(W - 160, 220, L.tx('Süre yönetimi · 140 oyun', 'Time management · 140 games'), { size: 16, anchor: 'end', op: 0.8 })}
    <text x="${W - 160}" y="340" font-family="Gloock" font-size="120" text-anchor="end" fill="${P.ink}"><tspan font-family="Crimson Pro" font-weight="700" font-size="104" dy="-4">+</tspan><tspan dy="4">159</tspan></text>
    <line x1="${W - 390}" y1="376" x2="${W - 160}" y2="376" stroke="${P.coral}" stroke-width="3"/>
    ${L.label(W - 160, 420, L.tx('yeni bilgi yok · yalnız sabır', 'no new knowledge · just patience'), { size: 15, anchor: 'end', op: 0.7 })}

    ${L.label(120, 836, L.tx('Bölüm V', 'Part V'), { size: 18, color: P.coral })}
    ${L.label(W - 120, 836, L.tx('Vezir · divan defteri', 'Vezir · the divan notebook'), { size: 18, anchor: 'end', op: 0.75 })}
    ${L.frame()}
    ${L.grainTop()}
  `);
};
