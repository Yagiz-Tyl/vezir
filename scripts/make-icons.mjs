// PWA ikonlarını üretir (public/icons/*.png). Çalıştırma: npm run icons  (sharp gerekir)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = require('/opt/npm-tools/node_modules/sharp');
}

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/icons');
mkdirSync(out, { recursive: true });

// Uygulamadaki şah silueti (src/ui/pieces.tsx ile aynı çizim, 100x100 kutusu)
const KING = `
  <path d="M47 6 H53 V13 H60 V19 H53 V27 H47 V19 H40 V13 H47 Z"/>
  <path d="M50 28 C67 28 76 43 69 57 L72 76 H28 L31 57 C24 43 33 28 50 28 Z"/>
  <path d="M27 90 V82 Q27 77 33 77 H67 Q73 77 73 82 V90 Z"/>
  <path d="M33 62 H67 M40 44 Q50 38 60 44" fill="none" stroke="#232730" stroke-width="2.6" stroke-linecap="round"/>`;

function svg(size, { maskable }) {
  // Maskable ikonlarda güvenli alan merkezdeki %80'lik daire; şahı küçültüp ortalıyoruz.
  const scale = maskable ? 3.1 : 4.0;
  const k = 100 * scale;
  const tx = (size - k) / 2;
  const ty = (size - k) / 2 + (maskable ? 0 : size * 0.01);
  const radius = maskable ? 0 : size * 0.22;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c2b26"/><stop offset="1" stop-color="#0f1115"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="#10b981" stop-opacity="0.55"/><stop offset="1" stop-color="#10b981" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bg)"/>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#glow)"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})" fill="#f6efde" stroke="#0f1115" stroke-width="3" stroke-linejoin="round">${KING}</g>
</svg>`;
}

const jobs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
  ['favicon-32.png', 32, false],
];

for (const [name, size, maskable] of jobs) {
  await sharp(Buffer.from(svg(size, { maskable }))).png().toFile(path.join(out, name));
  console.log('✔', name);
}
writeFileSync(path.join(out, 'icon.svg'), svg(512, { maskable: false }));
console.log('✔ icon.svg');
