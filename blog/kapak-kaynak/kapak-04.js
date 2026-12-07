const L = require('./lib.js'); const { P, W, H } = L;
exports.name = '04-dondu' + (L.EN ? '-en' : '');
const ice = '#cfe3ea';
function cursor(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(-8)">
    <path d="M 0 0 L 0 116 L 28 88 L 46 132 L 66 124 L 48 81 L 86 81 Z" fill="${P.cream}" stroke="${P.ink}" stroke-width="5" stroke-linejoin="round"/></g>`;
}
exports.svg = () => {
  const wx = 170, wy = 120, ww = 760, wh = 600;
  const lines = [
    ['23:41:02', L.tx('hamle', 'move') + ' 29', 'd18', L.tx('+0,44', '+0.44'), L.tx('1 180', '1,180') + ' ms'],
    ['23:41:07', L.tx('hamle', 'move') + ' 30', 'd19', L.tx('+0,40', '+0.40'), '  960 ms'],
    ['23:41:12', L.tx('hamle', 'move') + ' 31', 'd18', L.tx('+0,47', '+0.47'), L.tx('1 020', '1,020') + ' ms'],
    ['23:41:19', L.tx('hamle', 'move') + ' 32', 'd17', L.tx('+0,51', '+0.51'), '  905 ms'],
  ];
  let log = '';
  lines.forEach((l, i) => { const y = wy + 120 + i * 44; log += L.mono(wx + 40, y, `[${l[0]}]  ${l[1]}  ·  ${l[2]}  ${l[3]}  ·  ${l[4]}`, { size: 21, color: P.cream, spacing: 0.4, op: 0.88 }); });
  const cutY = wy + 120 + 4 * 44;
  log += L.mono(wx + 40, cutY, '[23:41:2', { size: 21, color: P.cream, spacing: 0.4, op: 0.88 });
  // QuickEdit seçimi: ters renkli blok.
  const sel = `<rect x="${wx + 34}" y="${cutY - 22}" width="122" height="30" fill="${P.cream}"/>` + L.mono(wx + 40, cutY, '[23:41:2', { size: 21, color: P.night, spacing: 0.4 });
  let flakes = '';
  [[1180, 180, 9], [1330, 140, 6], [1450, 230, 8], [1130, 330, 5], [1480, 380, 6], [1210, 250, 4.5], [1400, 300, 4]].forEach(([x, y, r]) => { flakes += `<g transform="translate(${x} ${y})" stroke="${P.cobalt}" stroke-width="1.5" stroke-linecap="round" fill="none">${[0, 60, 120].map((a) => `<g transform="rotate(${a})"><line x1="0" y1="${-r * 1.4}" x2="0" y2="${r * 1.4}"/><path d="M ${-r * 0.4} ${-r * 0.95} L 0 ${-r * 0.6} L ${r * 0.4} ${-r * 0.95} M ${-r * 0.4} ${r * 0.95} L 0 ${r * 0.6} L ${r * 0.4} ${r * 0.95}"/></g>`).join('')}</g>`; });
  const by = 760;
  return L.svg(`
    ${L.paper()}
    <rect x="${wx + 14}" y="${wy + 14}" width="${ww}" height="${wh}" fill="${P.gold}" opacity="0.5"/>
    <rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${P.night}"/>
    <rect x="${wx}" y="${wy}" width="${ww}" height="54" fill="${P.paper2}"/>
    <line x1="${wx}" y1="${wy + 54}" x2="${wx + ww}" y2="${wy + 54}" stroke="${P.ink}" stroke-width="1.5"/>
    <rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="none" stroke="${P.ink}" stroke-width="2"/>
    ${L.mono(wx + 24, wy + 35, L.tx('Seç', 'Select'), { size: 19, color: P.coral, spacing: 0.6 })}<line x1="${wx + 22}" y1="${wy + 42}" x2="${wx + 24 + L.tx(3, 6) * 12.3}" y2="${wy + 42}" stroke="${P.coral}" stroke-width="2"/>${L.mono(wx + 24 + L.tx(5, 8) * 12.3, wy + 35, L.tx('Vezir · Lichess botu', 'Vezir · Lichess bot'), { size: 19, color: P.ink, spacing: 0.6 })}
    ${[0, 1, 2].map((i) => `<rect x="${wx + ww - 150 + i * 46}" y="${wy + 15}" width="26" height="24" fill="none" stroke="${P.ink}" stroke-width="1.6"/>`).join('')}
    <line x1="${wx + ww - 144}" y1="${wy + 33}" x2="${wx + ww - 130}" y2="${wy + 33}" stroke="${P.ink}" stroke-width="2"/>
    <rect x="${wx + ww - 98}" y="${wy + 21}" width="14" height="12" fill="none" stroke="${P.ink}" stroke-width="1.6"/>
    <path d="M ${wx + ww - 52} ${wy + 20} l 14 14 M ${wx + ww - 38} ${wy + 20} l -14 14" stroke="${P.coral}" stroke-width="2"/>
    ${log}${sel}
    ${cursor(wx + 150, cutY + 2, 0.95)}
    ${L.label(wx + 40, wy + wh - 40, L.tx('Hızlı Düzenleme · açık', 'QuickEdit · on'), { size: 15, color: P.goldL, op: 0.9 })}

    <line x1="1050" y1="${by}" x2="${W - 120}" y2="${by}" stroke="${P.ink}" stroke-width="2"/>
    <line x1="1050" y1="${by + 8}" x2="${W - 120}" y2="${by + 8}" stroke="${P.gold}" stroke-width="1"/>
    ${flakes}
    ${L.vezir(1300, by, 0.98, { mood: 'frozen', kaftan: P.cobalt, base: P.deep })}
    <path d="M 1172 ${by} L 1172 ${by - 446} L 1198 ${by - 474} L 1262 ${by - 486} L 1318 ${by - 478} L 1392 ${by - 492} L 1428 ${by - 452} L 1428 ${by} Z" fill="${ice}" opacity="0.45"/>
    <path d="M 1172 ${by} L 1172 ${by - 446} L 1198 ${by - 474} L 1262 ${by - 486} L 1318 ${by - 478} L 1392 ${by - 492} L 1428 ${by - 452} L 1428 ${by}" fill="none" stroke="${P.cobalt}" stroke-width="1.8" opacity="0.6" stroke-linejoin="round"/>
    <path d="M 1198 ${by - 474} L 1214 ${by - 430} L 1262 ${by - 486} M 1318 ${by - 478} L 1340 ${by - 440} L 1392 ${by - 492} M 1340 ${by - 440} L 1428 ${by - 452}" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.8"/>
    <path d="M 1410 ${by - 300} l -22 34 l 10 22 l -16 30 M 1190 ${by - 210} l 18 26 l -6 20" fill="none" stroke="${P.cobalt}" stroke-width="1.2" opacity="0.45"/>
    <path d="M 1190 ${by - 440} L 1190 ${by - 350} M 1204 ${by - 444} L 1204 ${by - 410}" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.75"/>
    <path d="M 1172 ${by} C 1180 ${by - 16} 1196 ${by - 10} 1206 ${by - 20} C 1220 ${by - 8} 1236 ${by - 14} 1250 ${by - 6} L 1250 ${by} Z M 1350 ${by} C 1362 ${by - 12} 1380 ${by - 6} 1392 ${by - 18} C 1404 ${by - 8} 1418 ${by - 14} 1428 ${by - 8} L 1428 ${by} Z" fill="#ffffff" opacity="0.8"/>
    ${L.label(1300, by - 510, L.tx('Süre', 'Clock'), { size: 15, anchor: 'middle', op: 0.8 })}
    ${L.mono(1300, by - 540, '0:00', { size: 40, anchor: 'middle', color: P.coral })}

    ${L.label(120, 836, L.tx('Bölüm IV', 'Part IV'), { size: 18, color: P.coral })}
    ${L.label(W - 120, 836, L.tx('Vezir · divan defteri', 'Vezir · the divan notebook'), { size: 18, anchor: 'end', op: 0.75 })}
    ${L.frame()}
    ${L.grainTop()}
  `);
};
