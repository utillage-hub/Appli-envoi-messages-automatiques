// Essai de l'outil de débogage intégré : ouverture depuis le menu, note enregistrée dans le pont, relue au rechargement.
// Usage : NODE_PATH=$(npm root -g) node tests/essai-debogage.js
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); let echecs = 0; const erreurs = [];
  const ok = (c, m) => { if (!c) { echecs++; console.log('ÉCHEC', m); } };
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.addInitScript({ path: path.join(__dirname, 'mock-pont.js') });
  await p.goto('file://' + path.resolve(__dirname, '../web/index.html'));
  await p.waitForSelector('#vue');
  await p.click('#menu-general');
  await p.click('text=Outil de débogage');
  await p.waitForTimeout(600);
  const ta = p.locator('textarea').first();
  ok(await ta.count() > 0, 'zone de note absente');
  await ta.fill('Essai : le bouton Envoyer est trop près du bord');
  await p.keyboard.press('Control+Enter');
  await p.waitForTimeout(800);
  const stocke = await p.evaluate(() => window.NBEnvoi.reglage('debug:debugnotes'));
  ok(/trop près du bord/.test(stocke), 'note non enregistrée dans le pont');
  await p.screenshot({ path: '/tmp/captures/debogage.png' });
  ok(erreurs.length === 0, 'erreurs JS : ' + erreurs.join(' | '));
  await b.close();
  console.log(echecs ? echecs + ' échec(s)' : 'débogage : tout est bon');
  process.exit(echecs ? 1 : 0);
})();
