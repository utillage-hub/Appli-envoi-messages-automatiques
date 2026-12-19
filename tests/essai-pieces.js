// Pièces jointes : ajout, limites, SMS qui les ignore, envoi assisté qui les transmet, fichier disparu. 320 et 390 px.
// Usage : NODE_PATH=$(npm root -g) node tests/essai-pieces.js [dossier-captures]
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const sortie = process.argv[2]; if (sortie) fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch(); let echecs = 0; const erreurs = [];
  const ok = (c, m) => { if (!c) { echecs++; console.log('ÉCHEC', m); } };
  for (const w of [320, 390]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 780 } })).newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    await p.addInitScript({ path: path.join(__dirname, 'mock-pont.js') });
    await p.addInitScript(() => {
      NBEnvoi.regler('brouillon', JSON.stringify({ defaut: 'Bonjour {Prénom}, voici l\'affiche.', canal: 'sms', contactsDirects: [{ id: '1', nom: 'Marie Dupont', prenom: 'Marie', numero: '+33612345678', email: 'marie@exemple.fr' }, { id: '5', nom: 'Sophie Bernard', prenom: 'Sophie', numero: '+33612345679', email: '' }] }));
    });
    await p.goto('file://' + path.resolve(__dirname, '../web/index.html')); await p.waitForTimeout(400);
    try { await p.waitForSelector('.dialogue', { timeout: 2500 }); await p.click('.dialogue >> text=Plus tard'); } catch (e) { /* pas d'anniversaire aujourd'hui */ }
    await p.evaluate(() => App.aller('envoyer')); await p.waitForTimeout(200);
    const t = () => p.locator('.carte.pieces').innerText();
    const large = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.pieces *')].every(e => e.getBoundingClientRect().right <= innerWidth)), w + ' ' + n + ' déborde');
    ok(/Un SMS ne transporte que du texte/.test(await t()), 'SMS : explication');
    ok(await p.locator('.carte.pieces button').count() === 0, 'SMS : pas de bouton d\'ajout');
    await p.check('input[name=canal][value=whatsapp]'); await p.waitForTimeout(150);
    await p.click('text=Joindre une image ou un document'); await p.waitForTimeout(150);
    ok(/Affiche fête de quartier\.jpg/.test(await t()) && /1,8 Mo/.test(await t()), 'image ajoutée : ' + await t());
    ok(await p.locator('.pj img').count() === 1, 'vignette');
    await p.click('text=Ajouter un autre fichier'); await p.waitForTimeout(150);
    ok(await p.locator('.pj').count() === 2, 'deux fichiers'); await large('deux fichiers');
    if (sortie) await p.locator('.carte.pieces').screenshot({ path: `${sortie}/${w}-pieces.png` });
    // trop gros et illisible
    await p.evaluate(() => auPieces({ pieces: [], erreurs: [{ nom: 'film.mp4', erreur: 'taille' }] })); await p.waitForTimeout(150);
    ok(/film\.mp4.*dépasse 64 Mo/.test(await p.locator('.dialogue').last().innerText()), 'message trop gros');
    await p.locator('.dialogue button').last().click(); await p.waitForTimeout(100);
    // plafond de cinq
    await p.evaluate(() => auPieces({ pieces: [1, 2, 3, 4].map(i => ({ id: 'doc00' + i, nom: 'doc' + i + '.pdf', mime: 'application/pdf', taille: 1000 })), erreurs: [] })); await p.waitForTimeout(150);
    ok(/Cinq fichiers au plus/.test(await p.locator('.dialogue').last().innerText()), 'message cinq au plus');
    await p.locator('.dialogue button').last().click(); await p.waitForTimeout(100);
    ok(await p.locator('.pj').count() === 5, 'cinq fichiers gardés');
    ok(await p.locator('text=Ajouter un autre fichier').isDisabled(), 'ajout bloqué à cinq');
    for (let i = 0; i < 3; i++) { await p.locator('.pj button').last().click(); await p.waitForTimeout(80); }
    ok(await p.locator('.pj').count() === 2, 'retrait');
    // e-mail trop lourd
    await p.check('input[name=canal][value=email]'); await p.waitForTimeout(100);
    await p.evaluate(() => { App.E.brouillon.pieces[0].taille = 25 * 1048576; App.vue(); }); ok(/plus de 20 Mo/.test(await t()), 'alerte e-mail');
    // retour en SMS : gardés, mais prévenu
    await p.check('input[name=canal][value=sms]'); await p.waitForTimeout(100);
    ok(/ne partiront pas/.test(await t()), 'SMS : fichiers ignorés, dit clairement');
    const sms = await p.evaluate(() => { const id = App.modules.Envoyer.creerEtLancer({ titre: 't', canal: 'sms', pieces: App.E.brouillon.pieces, envois: [{ nom: 'x', numero: '+33612345678', texte: 'a' }] }); NBEnvoi.arreter(); return JSON.parse(NBEnvoi.campagne(id)).pieces; });
    ok(sms.length === 0, 'campagne SMS sans fichier'); await p.evaluate(() => { while (window.auRetour && auRetour()); App.aller('envoyer'); }); await p.waitForTimeout(150);
    // envoi assisté
    await p.check('input[name=canal][value=whatsapp]'); await p.waitForTimeout(100);
    await p.click('text=Commencer l\'envoi assisté'); await p.waitForTimeout(150);
    ok(/2 fichiers sont joints à chaque message/.test(await p.locator('.dialogue').last().innerText()), 'confirmation');
    await p.locator('.dialogue button:has-text("Commencer")').click(); await p.waitForTimeout(250);
    ok(await p.locator('.assiste .pj').count() === 2, 'fichiers rappelés'); await large('assistant');
    if (sortie) await p.screenshot({ path: `${sortie}/${w}-assiste.png` });
    await p.click('button:has-text("Ouvrir WhatsApp")'); await p.waitForTimeout(100);
    const c = await p.evaluate(() => [window.__dernierCanal, window.__copie]);
    ok(c[0].canal === 'whatsapp' && c[0].dest === '+33612345678' && c[0].pieces.length === 2 && /^[a-z0-9]+$/.test(c[0].pieces[0]), 'transmis : ' + JSON.stringify(c[0]));
    ok(c[1] === c[0].texte && /Marie/.test(c[1]), 'texte copié en secours');
    await p.evaluate(() => { NBEnvoi.ouvrirCanalPieces = () => '{"ok":false,"raison":"fichier"}'; });
    await p.locator('button:has-text("Ouvrir WhatsApp")').click(); await p.waitForTimeout(100);
    ok(/n'est plus sur le téléphone/.test(await p.locator('.dialogue').last().innerText()), 'fichier disparu');
    await p.close();
  }
  await b.close();
  if (erreurs.length) { echecs++; console.log('ERREURS JS', erreurs.slice(0, 4)); }
  console.log(echecs ? echecs + ' échec(s)' : 'pièces jointes : tout est bon'); process.exit(echecs ? 1 : 0);
})();
