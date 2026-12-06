// Kullanım: node render.js 01 [02 ...]  → ../kapaklar/<ad>.jpg (1600×900); İngilizce: KAPAK_DIL=en node render.js ...
const path = require('path');
const { chromium } = require('playwright');
const fonts = path.join(__dirname, 'fonts');
const ff = (fam, file, style = 'normal', weight = 400) => `@font-face{font-family:'${fam}';src:url(data:font/ttf;base64,${require('fs').readFileSync(path.join(fonts, file)).toString('base64')});font-style:${style};font-weight:${weight}}`;
const css = ff('Gloock', 'Gloock-Regular.ttf') + ff('Crimson Pro', 'CrimsonPro-Regular.ttf') + ff('Crimson Pro', 'CrimsonPro-Italic.ttf', 'italic') +
  ff('Crimson Pro', 'CrimsonPro-Bold.ttf', 'normal', 700) + ff('Arsenal SC', 'ArsenalSC-Regular.ttf') + ff('DM Mono', 'IBMPlexMono-Regular.ttf');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  for (const id of process.argv.slice(2)) {
    const mod = require(`./kapak-${id}.js`);
    delete require.cache[require.resolve(`./kapak-${id}.js`)];
    await p.setContent(`<html><head><style>${css} html,body{margin:0;padding:0}</style></head><body>${mod.svg()}</body></html>`, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    const bad = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family + ':' + f.status));
    if (bad.length) console.log('FONT SORUNU', bad);
    await p.waitForTimeout(150);
    const out = path.join(__dirname, '..', 'kapaklar', `${mod.name}.png`);
    await p.screenshot({ path: out, clip: { x: 0, y: 0, width: 1600, height: 900 } });
    // Depoda PNG yerine yüksek kaliteli JPG (kâğıt dokusu PNG'yi ~2 MB yapıyor).
    const jpg = out.replace(/\.png$/, '.jpg');
    require('child_process').execFileSync('convert', [out, '-strip', '-quality', '92', jpg]);
    require('fs').unlinkSync(out);
    console.log('yazıldı', jpg);
  }
  await b.close();
})();
