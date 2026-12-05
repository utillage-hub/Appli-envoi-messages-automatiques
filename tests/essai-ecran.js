// Essai de l'écran dans Chromium avec le faux pont : parcours complet à 320 et 390 px, captures, erreurs JS, débordements.
// Usage : NODE_PATH=$(npm root -g) node tests/essai-ecran.js [dossier-captures]
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const sortie = process.argv[2] || '/tmp/captures';
  fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch();
  const erreurs = []; let echecs = 0;
  function verifie(cond, msg) { if (!cond) { echecs++; console.log('ÉCHEC', msg); } }

  for (const [w, h] of [[320, 640], [390, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: false });
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(w + ': ' + e.message));
    p.on('console', m => { if (m.type() === 'error') erreurs.push(w + ' console: ' + m.text()); });
    await p.addInitScript({ path: path.join(__dirname, 'mock-pont.js') });
    await p.addInitScript(() => { window.__VITESSE = 150; });
    await p.goto('file://' + path.resolve(__dirname, '../web/index.html'));
    await p.waitForSelector('#vue');

    const verifier = async (nom) => {
      const sur = await p.evaluate(() => {
        const l = [];
        document.querySelectorAll('#vue *, .calque *, #onglets *, #alertes *, .toast *').forEach(n => {
          if (n.closest('.chips:not(.fixe)') && !n.classList.contains('chips')) return; // défilement horizontal voulu
          if (n.closest('.revue-fond') || n.closest('.revue-carte.tire')) return;
          const r = n.getBoundingClientRect();
          if (r.width && (r.right > window.innerWidth + 1 || r.left < -1)) l.push((n.className || n.tagName) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
        });
        const bad = [];
        document.querySelectorAll('button, .onglet, .chip, .segment, input[type=checkbox], input[type=radio]').forEach(n => {
          if (n.closest('.chips:not(.fixe)') && false) return;
          const r = n.getBoundingClientRect();
          if (r.width && r.height && n.offsetParent !== null && r.height < 40 && !n.classList.contains('coche')) bad.push((n.textContent || n.className || '').trim().slice(0, 24) + ' h=' + Math.round(r.height));
        });
        return { debord: l.slice(0, 6), petits: bad.slice(0, 6), defil: document.documentElement.scrollWidth > window.innerWidth };
      });
      if (sur.debord.length || sur.defil) { echecs++; console.log('DÉBORDEMENT', w, nom, JSON.stringify(sur)); }
      if (sur.petits.length) console.log('cible < 40 px', w, nom, JSON.stringify(sur.petits));
      await p.screenshot({ path: `${sortie}/${w}-${nom}.png` });
    };
    const attendre = (ms) => p.waitForTimeout(ms);
    const retour = () => p.locator('body > .calque button[aria-label="Retour"]').last().click();
    const enr = () => p.locator('body > .calque').last().locator('button:has-text("Enregistrer")').first().click();

    // 1. accueil + proposition d'anniversaire (Papa fête son anniversaire aujourd'hui dans les données fictives)
    await p.waitForSelector('.dialogue', { timeout: 4000 });
    await verifier('00-popup-anniversaire');
    await p.click('.dialogue >> text=Plus tard'); await attendre(150);
    await verifier('01-accueil');

    // 2. créer une liste : filtre par libellé, accordéon des numéros
    await p.click('text=Créer ma première liste');
    await p.waitForSelector('.contacts .contact');
    await p.fill('input[type=text]', 'Famille et amis');
    await verifier('02-editeur');
    await p.click('.chip:has-text("Famille (")');
    await attendre(100);
    const nbFamille = await p.locator('.contacts .contact').count();
    verifie(nbFamille > 0 && nbFamille < 60, 'filtre libellé Famille : ' + nbFamille);
    await p.click('button:has-text("Cocher (")');
    await p.click('.chip:has-text("Tous (")');
    await p.fill('input[type=search]', 'Jean');
    await attendre(100);
    await p.click('button[aria-label^="Afficher les numéros de Jean"]');
    await verifier('03-numeros-deplies');
    verifie(await p.locator('.numeros input[type=checkbox]').count() === 4, 'accordéon : 1 « tous » + 3 numéros');
    await p.click('input[aria-label="Tous les numéros de Jean Martin"]');
    const coches = await p.locator('.numeros input:checked').count();
    verifie(coches === 4, 'tous les numéros cochés : ' + coches);
    await p.fill('input[type=search]', '');
    await attendre(100);

    // 3. relecture façon cartes : glisser à droite pour choisir
    await p.click('.chip:has-text("Amis (")');
    await attendre(100);
    await p.click('button:has-text("Trier un par un")');
    await p.waitForSelector('.revue-carte:not(.derriere)');
    await verifier('04-revue');
    const carte = await p.locator('.revue-carte:not(.derriere)').boundingBox();
    await p.mouse.move(carte.x + carte.width / 2, carte.y + 120);
    await p.mouse.down(); await p.mouse.move(carte.x + carte.width / 2 + 70, carte.y + 125, { steps: 6 });
    await verifier('05-revue-glisse-droite');
    await p.mouse.move(carte.x + carte.width / 2 + 160, carte.y + 130, { steps: 6 }); await p.mouse.up();
    await attendre(450);
    await p.click('button[aria-label="Passer"]'); await attendre(450);
    await p.click('button[aria-label="Annuler"]'); await attendre(100);
    await p.click('button[aria-label="Choisir"]'); await attendre(450);
    await p.keyboard.press('ArrowLeft'); await attendre(450);
    // toucher la carte : ouvre la modification
    const c2 = await p.locator('.revue-carte:not(.derriere)').boundingBox();
    await p.mouse.click(c2.x + c2.width / 2, c2.y + 40);
    await p.waitForSelector('text=Champs personnalisés');
    await verifier('06-modifier-contact');
    await p.fill('input[aria-label="Nom du nouveau champ"]', 'Ville'); await p.click('button:has-text("Ajouter")');
    await enr();
    await attendre(200);
    // quitter la relecture
    await retour();
    await attendre(200);
    await verifier('07-editeur-apres-revue');
    const compte = await p.locator('.compteur').first().textContent();
    verifie(/contacts? choisis?/.test(compte), 'compteur : ' + compte);
    await p.click('button:has-text("Enregistrer (")');
    await attendre(300);
    await verifier('08-listes');

    // 4. bibliothèque de modèles
    await p.click('.onglet[data-id=modeles]');
    await p.waitForSelector('.modele');
    await verifier('09-modeles');
    await p.click('.modele >> nth=0 >> button[aria-label^="Actions pour"]');
    await verifier('10-menu-modele');
    await p.click('text=Modifier le texte');
    await p.waitForSelector('textarea');
    await verifier('11-modifier-modele');
    await enr(); await attendre(200);
    await p.fill('input[type=search]', 'anniversaire'); await attendre(150);
    await p.click('.modele >> nth=0 >> button:has-text("Utiliser")');
    await attendre(300);

    // 5. envoyer : liste, canal, programmation, aperçu
    await p.waitForSelector('text=1. À qui ?');
    await p.click('label:has-text("Famille et amis")');
    await attendre(200);
    await verifier('12-envoyer');
    await p.evaluate(() => document.querySelector('#vue').scrollTop = 600);
    await verifier('13-envoyer-bas');
    await p.click('.segment:has-text("Programmer")'); await attendre(200);
    await p.evaluate(() => document.querySelector('#vue').scrollTop = 900);
    await verifier('14-programmer');
    await p.click('.segment:has-text("Maintenant")'); await attendre(150);
    await p.click('label:has-text("WhatsApp")'); await attendre(200);
    await verifier('15-canal-whatsapp');
    await p.click('label:has-text("SMS")'); await attendre(200);
    await p.evaluate(() => document.querySelector('#vue').scrollTop = 99999);
    await p.click('button:has-text("Envoyer à")');
    await verifier('16-confirmation');
    await p.click('.dialogue button:has-text("Envoyer")');
    await p.waitForSelector('.barre'); await attendre(1500);
    await verifier('17-suivi-direct');
    await attendre(3500);
    await retour(); await attendre(200);

    // 6. programmer un envoi, puis agenda
    await p.click('.onglet[data-id=envoyer]'); await attendre(150);
    await p.click('.segment:has-text("Programmer")'); await attendre(150);
    await p.evaluate(() => document.querySelector('#vue').scrollTop = 99999);
    await p.click('button:has-text("Programmer pour")');
    await p.click('.dialogue button:has-text("Programmer")'); await attendre(300);
    await p.screenshot({ path: `${sortie}/${w}-17b-apres-programmer.png` });
    await p.click('.onglet[data-id=agenda]'); await attendre(250);
    await verifier('18-agenda');
    await p.click('button:has-text("Souhaiter") >> nth=0'); await p.waitForSelector('text=Choisir un message');
    await verifier('19-souhaiter');
    await retour(); await attendre(150);
    await p.click('text=+ Nouvel événement'); await p.waitForSelector('text=Prévenir les participants');
    await p.fill('input[placeholder^="Ex. Réunion"]', 'Réunion de chantier');
    await p.click('label:has-text("Rappel aux participants")'); await attendre(150);
    await verifier('20-evenement');
    await enr(); await attendre(300);
    await verifier('21-agenda-evenement');

    // 7. suivi et statistiques
    await p.click('.onglet[data-id=suivi]'); await attendre(200);
    await verifier('22-suivi');
    await p.click('.segment:has-text("Statistiques")'); await attendre(250);
    await verifier('23-statistiques');

    // 8. menu général, désinscrits
    await p.click('#menu-general'); await verifier('24-menu-general');
    await p.click('text=Désinscrits (STOP)'); await attendre(150); await verifier('25-desinscrits');
    await ctx.close();
  }
  await b.close();
  console.log(erreurs.length ? 'ERREURS JS:\n' + erreurs.join('\n') : 'aucune erreur JS');
  process.exit(erreurs.length || echecs ? 1 : 0);
})();
