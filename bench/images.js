'use strict';

/**
 * Rendu PNG des images du pilote et des aperçus du widget aux tailles Homey, depuis docs/images-src
 * (scripts/images.py). L'image de l'app est une photo : docs/images-src/CREDITS.md.
 *   python3 scripts/images.py && node bench/images.js
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const S = (n) => path.join(ROOT, 'docs/images-src', n);
const O = (n) => path.join(ROOT, n);
const JOBS = [
  [S('driver-image.svg'), O('drivers/user/assets/images/small.png'), 75, 75],
  [S('driver-image.svg'), O('drivers/user/assets/images/large.png'), 500, 500],
  [S('driver-image.svg'), O('drivers/user/assets/images/xlarge.png'), 1000, 1000],
  [S('widget-preview-light.svg'), O('widgets/statut-maison/preview-light.png'), 1024, 1024, true],
  [S('widget-preview-dark.svg'), O('widgets/statut-maison/preview-dark.png'), 1024, 1024, true],
];

(async () => {
  const browser = await chromium.launch();
  for (const [inp, out, w, h, transparent] of JOBS) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const svg = fs.readFileSync(inp, 'utf8')
      .replace(/<svg ([^>]*?)>/, (m, a) => `<svg ${a.replace(/ (width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`);
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.screenshot({ path: out, omitBackground: !!transparent, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
    console.log(path.relative(ROOT, out));
  }
  await browser.close();
  fs.copyFileSync(S('driver-icon.svg'), O('drivers/user/assets/icon.svg'));
})();
