// Essai de l'écran dans Chromium avec le faux pont : captures à 320 et 390 px, erreurs JS, débordements.
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const sortie = process.argv[2] || '/tmp/captures';
  fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch();
  const erreurs = []; let echecs = 0;
  for (const [w, h] of [[320, 640], [390, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(w + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error') erreurs.push(w + ' console: ' + m.text()); });
    await p.addInitScript({ path: path.join(__dirname, 'mock-pont.js') });
    await p.goto('file://' + path.resolve(__dirname, '../web/index.html'));
    const verifier = async (nom) => {
      const sur = await p.evaluate(() => {
        const l = [];
        document.querySelectorAll('#vue *, .calque *, #onglets *').forEach(n => {
          const r = n.getBoundingClientRect();
          if (r.width && (r.right > window.innerWidth + 1 || r.left < -1)) l.push((n.className || n.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
        });
        const bad = []; document.querySelectorAll('button, .onglet').forEach(n => { const r = n.getBoundingClientRect(); if (r.width && r.height && r.height < 40) bad.push((n.textContent || '').trim().slice(0, 20) + ' h=' + Math.round(r.height)); });
        return { debord: l.slice(0, 5), petits: bad.slice(0, 5), defil: document.documentElement.scrollWidth > window.innerWidth };
      });
      if (sur.debord.length || sur.defil) { echecs++; console.log('DÉBORDEMENT', w, nom, JSON.stringify(sur)); }
      if (sur.petits.length) console.log('cible < 40 px', w, nom, JSON.stringify(sur.petits));
      await p.screenshot({ path: `${sortie}/${w}-${nom}.png` });
    };
    await verifier('1-listes-vide');
    // créer une liste
    await p.click('text=+ Nouvelle liste'); await p.fill('input[type=text]', 'Famille');
    await p.click('text=Tout cocher'); await verifier('2-editeur');
    await p.click('text=Enregistrer la liste');
    await verifier('3-listes');
    await p.click('.onglet[data-id=message]'); await p.waitForSelector('textarea');
    await p.click('label:has-text("Famille")');
    await p.fill('textarea', 'Bonne année {Surnom|Prénom} ! L’équipe');
    await verifier('4-message');
    await p.click('text=Continuer');
    await p.waitForSelector('text=Aperçu contact par contact');
    await verifier('5-apercu');
    await p.click('button:has-text("Envoyer à")'); await p.click('.dialogue >> text=Envoyer'); await p.waitForSelector('.barre');
    await p.waitForTimeout(2500); await verifier('6-suivi');
    await p.waitForTimeout(3000); await verifier('7-suivi-fin');
    await ctx.close();
  }
  await b.close();
  console.log(erreurs.length ? 'ERREURS JS:\n' + erreurs.join('\n') : 'aucune erreur JS');
  process.exit(erreurs.length || echecs ? 1 : 0);
})();
