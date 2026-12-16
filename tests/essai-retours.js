// Essai de la statistique « Qui répond ? » avec un historique fictif (faux pont).
// Usage : NODE_PATH=$(npm root -g) node tests/essai-retours.js
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); let echecs = 0; const erreurs = [];
  const ok = (c, m) => { if (!c) { echecs++; console.log('ÉCHEC', m); } };
  for (const w of [320, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 800 } })).newPage();
    p.on('pageerror', e => erreurs.push(w + ': ' + e.message));
    await p.addInitScript({ path: path.join(__dirname, 'mock-pont.js') });
    await p.addInitScript('NBEnvoiMock.amorcerHistorique();');
    await p.goto('file://' + path.resolve(__dirname, '../web/index.html'));
    await p.waitForSelector('#vue');
    await p.evaluate(() => { var d = document.querySelector('.calque'); });
    await p.click('nav >> text=Suivi');
    await p.click('button.segment:has-text("Statistiques")');
    await p.waitForSelector('text=Qui répond ?');
    const texte = await p.locator('#vue').innerText();
    ok(/Ont répondu/.test(texte) && /Sans réponse/.test(texte) && /À renseigner/.test(texte), w + ' : trois compteurs absents');
    ok(/Répondent \(/.test(texte), w + ' : liste « Répondent » absente');
    ok(/Ne répondent pas \(/.test(texte), w + ' : liste « Ne répondent pas » absente');
    ok(/Réponses par liste/.test(texte), w + ' : réponses par liste absentes');
    ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), w + ' : débordement horizontal');
    await p.screenshot({ path: '/tmp/captures/retours-' + w + '.png', fullPage: true });
    // renseigner à la main
    const avant = await p.locator('.kpi:has-text("À renseigner") .val').innerText();
    await p.click('button:has-text("Renseigner qui a répondu")');
    await p.waitForSelector('text=Quel envoi ?');
    await p.click('text=Bonne année 2027');
    await p.waitForSelector('text=Qui a répondu ?');
    ok(await p.locator('.segments.retour').count() === 5, w + ' : cinq lignes attendues (l\'échec est exclu)');
    const h = await p.locator('.segments.retour .segment').first().evaluate(e => e.getBoundingClientRect().height);
    ok(h >= 44, w + ' : cible trop petite ' + h);
    await p.locator('.segments.retour').first().locator('button:has-text("A répondu")').click();
    await p.screenshot({ path: '/tmp/captures/retours-feuille-' + w + '.png' });
    await p.click('button:has-text("Fermer")');
    await p.waitForSelector('text=Qui répond ?');
    const apres = await p.locator('.kpi:has-text("À renseigner") .val').innerText();
    ok(Number(apres) !== Number(avant) || avant === '0', w + ' : le compteur « à renseigner » n\'a pas bougé (' + avant + ' → ' + apres + ')');
    // détection : demander l'autorisation puis chercher
    await p.click('button:has-text("Détecter les réponses SMS")');
    await p.click('button:has-text("Continuer")');
    await p.waitForSelector('button:has-text("Chercher les réponses SMS")');
    await p.click('button:has-text("Chercher les réponses SMS")');
    await p.waitForSelector('text=Qui répond ?');
  }
  ok(erreurs.length === 0, 'erreurs JS : ' + erreurs.join(' | '));
  await b.close();
  console.log(echecs ? echecs + ' échec(s)' : 'retours : tout est bon');
  process.exit(echecs ? 1 : 0);
})();
