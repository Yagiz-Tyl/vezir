const L = require('./lib.js'); const { P, W, H } = L;
exports.name = '03-mezarlik' + (L.EN ? '-en' : '');
const cypress = (x, by, h, w, fill) => `<path d="M ${x} ${by - h} C ${x + w * 0.18} ${by - h * 0.82} ${x + w * 0.5} ${by - h * 0.45} ${x + w * 0.42} ${by - 8} L ${x - w * 0.42} ${by - 8} C ${x - w * 0.5} ${by - h * 0.45} ${x - w * 0.18} ${by - h * 0.82} ${x} ${by - h} Z" fill="${fill}"/>
  <rect x="${x - 3}" y="${by - 12}" width="6" height="14" fill="${fill}"/>`;
// Mezar taşı: dikdörtgen gövde + tepede sarık. kind: kavuk | fes | kallavi | kafes
function grave(x, by, h, kind, l1, l2, score, tone, orn) {
  const w = 106, top = by - h;
  const sp = Math.max(l1.length, (l2 || '').length) > 9 ? 1.3 : 2.2;
  const t = P.cream, f = P.fold, ink = P.ink;
  let head = '';
  if (kind === 'kavuk') head = `<ellipse cx="${x}" cy="${top - 26}" rx="40" ry="30" fill="${t}"/>
      <path d="M ${x - 38} ${top - 20} Q ${x} ${top - 8} ${x + 38} ${top - 20}" stroke="${f}" stroke-width="2" fill="none"/>
      <path d="M ${x - 34} ${top - 34} Q ${x} ${top - 22} ${x + 34} ${top - 34}" stroke="${f}" stroke-width="2" fill="none"/>
      <path d="M ${x - 24} ${top - 48} Q ${x} ${top - 38} ${x + 24} ${top - 48}" stroke="${f}" stroke-width="2" fill="none"/>`;
  if (kind === 'fes') head = `<path d="M ${x - 28} ${top - 4} L ${x - 22} ${top - 58} L ${x + 22} ${top - 58} L ${x + 28} ${top - 4} Z" fill="${t}"/>
      <path d="M ${x + 2} ${top - 58} Q ${x + 30} ${top - 52} ${x + 30} ${top - 24}" stroke="${f}" stroke-width="3" fill="none"/><circle cx="${x + 30}" cy="${top - 22}" r="4" fill="${f}"/>`;
  if (kind === 'kallavi') head = `<path d="M ${x - 26} ${top - 10} C ${x - 29} ${top - 46} ${x - 24} ${top - 76} ${x - 17} ${top - 94} C ${x - 11} ${top - 106} ${x + 11} ${top - 106} ${x + 17} ${top - 94} C ${x + 24} ${top - 76} ${x + 29} ${top - 46} ${x + 26} ${top - 10} Z" fill="${t}"/>
      <path d="M ${x - 27} ${top - 30} L ${x + 26} ${top - 74} L ${x + 27} ${top - 62} L ${x - 27} ${top - 18} Z" fill="${orn ? P.gold : f}"/>
      ${orn ? `<path d="M ${x - 27} ${top - 24} L ${x + 27} ${top - 68}" stroke="${P.coral}" stroke-width="2.4"/>${L.star8(x, top - 112, 7, P.gold)}<line x1="${x}" y1="${top - 104}" x2="${x}" y2="${top - 98}" stroke="${P.gold}" stroke-width="2"/>` : ''}
      <ellipse cx="${x}" cy="${top - 8}" rx="36" ry="12" fill="${t}"/>`;
  if (kind === 'kafes') head = `<path d="M ${x - 36} ${top - 6} C ${x - 44} ${top - 50} ${x + 44} ${top - 50} ${x + 36} ${top - 6} Z" fill="${t}"/>
      ${[-24, -8, 8, 24].map((d) => `<path d="M ${x + d * 0.4} ${top - 40} Q ${x + d * 1.25} ${top - 26} ${x + d} ${top - 6}" stroke="${f}" stroke-width="2" fill="none"/>`).join('')}
      <circle cx="${x}" cy="${top - 42}" r="6" fill="${t}"/>`;
  const neck = `<rect x="${x - 22}" y="${top - 8}" width="44" height="14" fill="${t}"/>`;
  return `<g>${neck}${head}
    <path d="M ${x - w / 2} ${by} L ${x - w / 2} ${top + 18} Q ${x - w / 2} ${top} ${x - w / 2 + 18} ${top} L ${x + w / 2 - 18} ${top} Q ${x + w / 2} ${top} ${x + w / 2} ${top + 18} L ${x + w / 2} ${by} Z" fill="${t}"/>
    <rect x="${x - w / 2 + 9}" y="${top + 14}" width="${w - 18}" height="${h - 28}" fill="none" stroke="${f}" stroke-width="1.6"/>
    ${L.star8o(x, top + 42, 10, P.gold, 1.6)}
    ${L.label(x, top + 82, l1, { size: 13, anchor: 'middle', spacing: sp, color: ink })}
    ${l2 ? L.label(x, top + 100, l2, { size: 13, anchor: 'middle', spacing: sp, color: ink }) : ''}
    <line x1="${x - 20}" y1="${top + 118}" x2="${x + 20}" y2="${top + 118}" stroke="${P.gold}" stroke-width="1.4"/>
    ${L.mono(x, top + 146, score, { size: 13.5, anchor: 'middle', spacing: 0, color: tone })}
  </g>`;
}
exports.svg = () => {
  const px = 120, py = 96, pw = W - 240, ph = 670, gy = py + ph - 70;
  let stars = '';
  const pts = [[220, 170, 4], [330, 240, 2.6], [470, 150, 3], [610, 210, 2.6], [760, 140, 4], [900, 230, 2.6], [1010, 160, 3], [1180, 250, 2.6], [1300, 150, 3], [1420, 260, 2.6], [560, 300, 2.4], [1100, 320, 2.4], [260, 330, 2.4]];
  for (const [x, y, r] of pts) stars += L.star8(x, y, r, P.goldL);
  const ground = `M ${px} ${gy - 6} C ${px + 300} ${gy - 30} ${px + 700} ${gy + 14} ${px + pw} ${gy - 18} L ${px + pw} ${py + ph} L ${px} ${py + ph} Z`;
  const cyp = '#1c4643';
  const G = L.EN ? [
    ['kavuk', 'Singular', 'extension', '+0.4 ± 7.1', P.ink, 236],
    ['kallavi', 'Correction', 'history', '−5.6 ± 9.1', P.ink, 250],
    ['fes', 'Aggressive', 'null move', 'REJECTED', P.coral, 222],
    ['kavuk', 'LMR', '2.25', 'REJECTED', P.coral, 214],
    ['kafes', 'Narrow', 'window', '+1.8 ± 7.3', P.ink, 240],
    ['kallavi', 'Mirrored', 'network', '−113 ± 47', P.coral, 300, true],
    ['fes', 'Fifty-move', 'scaling', '−4 ± 18', P.ink, 228],
    ['kafes', 'Multi-move', 'ponder', 'NO MATCH', P.ink, 206],
  ] : [
    ['kavuk', 'Tekil', 'uzatma', '+0,4 ± 7,1', P.ink, 236],
    ['kallavi', 'Düzeltme', 'geçmişi', '−5,6 ± 9,1', P.ink, 250],
    ['fes', 'Güçlü', 'boş hamle', 'RET', P.coral, 222],
    ['kavuk', 'LMR', '2,25', 'RET', P.coral, 214],
    ['kafes', 'Dar', 'pencere', '+1,8 ± 7,3', P.ink, 240],
    ['kallavi', 'Aynalı', 'ağ', '−113 ± 47', P.coral, 300, true],
    ['fes', '50 hamle', 'ölçeği', '−4 ± 18', P.ink, 228],
    ['kafes', 'Çoklu', 'ponder', 'MAÇSIZ', P.ink, 206],
  ];
  const graves = G.map(([k, a, b, sc, tone, h, orn], i) => [200 + i * 142, h, k, a, b, sc, tone, orn]);
  const yAt = (x) => gy - 4 + Math.sin((x - px) / pw * Math.PI * 1.6) * -6;
  return L.svg(`
    ${L.paper()}
    <clipPath id="pc"><rect x="${px}" y="${py}" width="${pw}" height="${ph}"/></clipPath>
    <g clip-path="url(#pc)">
      <rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="${P.night}"/>
      ${stars}
      <circle cx="1290" cy="220" r="58" fill="${P.goldL}"/><circle cx="1316" cy="204" r="54" fill="${P.night}"/>
      ${cypress(413, gy, 470, 66, cyp)}${cypress(697, gy, 520, 74, cyp)}${cypress(981, gy, 450, 66, cyp)}${cypress(1268, gy, 400, 60, cyp)}${cypress(150, gy, 360, 56, cyp)}
      <path d="${ground}" fill="#1a3433"/>
      ${graves.map(([x, h, k, a, b, sc, tone, orn]) => grave(x, yAt(x) + 14, h, k, a, b, sc, tone, orn)).join('')}
      ${L.vezir(1362, gy + 44, 0.72, { mood: 'calm', look: -1, kaftan: P.coral })}
    </g>
    <rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="none" stroke="${P.gold}" stroke-width="2"/>
    <rect x="${px - 10}" y="${py - 10}" width="${pw + 20}" height="${ph + 20}" fill="none" stroke="${P.gold}" stroke-width="0.8"/>
    ${L.label(px, 836, L.tx('Bölüm III', 'Part III'), { size: 18, color: P.coral })}
    ${L.label(W / 2, 836, L.tx('Burada ölçülüp tartılmış fikirler yatar', 'Here lie ideas, weighed and measured'), { size: 16, anchor: 'middle', op: 0.8 })}
    ${L.label(px + pw, 836, L.tx('Ruhlarına Elo', 'Rest in Elo'), { size: 18, anchor: 'end', op: 0.75 })}
    ${L.frame()}
    ${L.grainTop()}
  `);
};
