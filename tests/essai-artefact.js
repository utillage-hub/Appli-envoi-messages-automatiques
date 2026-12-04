const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const err = [];
  for (const [w, h] of [[390, 800], [1100, 800]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    p.on('pageerror', e => err.push(w + ' ' + e.message)); p.on('console', m => { if (m.type() === 'error') err.push(w + ' ' + m.text()); });
    await p.goto('file://' + path.resolve(__dirname, '../demo/artefact/build/index.html'));
    await p.click('text=+ Nouvelle liste'); await p.fill('input[type=text]', 'Voeux'); await p.click('text=Tout cocher'); await p.click('text=Enregistrer la liste');
    await p.click('.onglet[data-id=message]'); await p.click('label:has-text("Voeux")');
    await p.click('text=Continuer'); await p.waitForSelector('text=Aperçu contact par contact');
    await p.screenshot({ path: `/tmp/art-${w}-apercu.png` });
    await p.click('button:has-text("Envoyer à")'); await p.click('.dialogue >> text=Envoyer'); await p.waitForSelector('.barre'); await p.waitForTimeout(2500);
    await p.screenshot({ path: `/tmp/art-${w}-suivi.png` });
  }
  console.log(err.length ? err.join('\n') : 'aucune erreur'); await b.close();
})();
