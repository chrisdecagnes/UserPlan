'use strict';

/**
 * Vérification de la page de réglages sous Chromium (Playwright) avec la vraie
 * application sur un Homey simulé : onglets Aujourd'hui, Programmes, Congés,
 * Réglages, dans les 4 langues. Échoue si une erreur JS apparaît, si une clé de
 * traduction s'affiche telle quelle ou si la page déborde en largeur.
 *
 *   node bench/check.js [dossier-captures] [--langs fr,en]
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { startServer } = require('./server');
const { ROOT } = require('./sim');

const args = process.argv.slice(2);
const li = args.indexOf('--langs');
const LANGS = li >= 0 ? args[li + 1].split(',') : ['fr', 'en', 'nl', 'de'];
const outDir = path.resolve(args.find((a, i) => !a.startsWith('--') && (li < 0 || i !== li + 1)) || path.join(ROOT, 'bench', 'out'));
const RAW_KEY = /\b(settings|ui|state|status|errors|holiday|pair|tokens)\.[a-z_]+(\.[a-z_]+)?\b/;

async function checkLang(browser, lang, problems) {
  const srv = await startServer({ lang });
  const shot = (n) => path.join(outDir, `${lang}-${n}.png`);
  try {
    const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errs.push(`console: ${m.text()}`));
    await page.goto(`${srv.base}/settings/`);
    await page.waitForFunction(() => window.__benchReady === true, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const tabs = [['overview', '1-apercu'], ['users', '2-utilisateurs'], ['settings', '3-reglages']];
    const raw = new Set();
    for (const [tab, name] of tabs) {
      await page.click(`.tabbtn[data-tab="${tab}"]`);
      if (tab === 'users') await page.click('#editors .ehead');
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot(name), fullPage: true });
      const text = await page.evaluate(() => document.body.innerText);
      text.split('\n').filter((l) => RAW_KEY.test(l)).slice(0, 3).forEach((l) => raw.add(`${tab}: ${l}`));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      if (overflow) problems.push(`${lang} ${tab} : débordement horizontal`);
    }
    if (raw.size) problems.push(`${lang} : clés non traduites → ${[...raw].join(' | ')}`);
    errs.forEach((e) => problems.push(`${lang} : ${e}`));
    await ctx.close();
  } finally {
    await srv.close();
  }
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const problems = [];
  try {
    for (const lang of LANGS) {
      await checkLang(browser, lang, problems);
      console.log(`${lang} : vérifié`);
    }
  } finally {
    await browser.close();
  }
  console.log(`captures : ${outDir}`);
  if (problems.length) {
    console.log('PROBLÈMES :');
    problems.forEach((p) => console.log(' -', p));
    process.exit(1);
  }
  console.log('aucune erreur JS, aucune clé non traduite');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(2); });
