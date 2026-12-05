/* Bibliothèque de modèles de messages par événement + gestion des modèles personnalisés.
   Textes volontairement neutres : ni tutoiement ni vouvoiement (on peut les utiliser pour toute une liste mixte).
   Variables : {Prénom} {Surnom|Prénom} {Nom} {Année voeux}, et champs libres ({Date} {Heure} {Lieu} {Produit} {Code}…).
   Écrit pour Chrome 78 : pas de ?. ni ??. */
(function (racine) {
  'use strict';

  var CATEGORIES = [
    { id: 'fetes', nom: 'Fêtes et saisons' },
    { id: 'proches', nom: 'Famille et proches' },
    { id: 'vie', nom: 'Moments de vie' },
    { id: 'equipe', nom: 'Équipe et rendez-vous' },
    { id: 'commerce', nom: 'Clients et commerce' }
  ];

  // style : chaleureux | court | soigne
  function v(id, style, texte) { return { id: id, style: style, texte: texte }; }
  function e(id, cat, nom, mois, champs, variantes, opt) {
    var o = opt || {};
    return { id: id, cat: cat, nom: nom, mois: mois, champs: champs || [], variantes: variantes, commercial: !!o.commercial };
  }

  var CATALOGUE = [
    // ------------------------------------------------------------ fêtes et saisons
    e('nouvel-an', 'fetes', 'Bonne année', 12, [], [
      v('a', 'chaleureux', 'Bonne année {Prénom} ! Que {Année voeux} apporte santé, joie et de belles surprises, pour soi et pour tous les proches.'),
      v('b', 'court', 'Bonne année {Année voeux} {Prénom} ! Santé, bonheur et réussite.'),
      v('c', 'soigne', 'Très belle année {Année voeux}, {Prénom}. Que chaque mois apporte son lot de bonnes nouvelles et de moments précieux.')
    ]),
    e('noel', 'fetes', 'Joyeux Noël', 12, [], [
      v('a', 'chaleureux', 'Joyeux Noël {Prénom} ! Une belle fête, une table joyeuse et des moments de tendresse partagés.'),
      v('b', 'court', 'Joyeux Noël {Prénom} !'),
      v('c', 'soigne', 'Excellentes fêtes de fin d\'année {Prénom}. Que cette parenthèse soit douce et lumineuse.')
    ]),
    e('fetes-fin-annee', 'fetes', 'Joyeuses fêtes (Noël et nouvel an)', 12, [], [
      v('a', 'chaleureux', 'Joyeuses fêtes {Prénom} ! Que Noël soit tendre et que {Année voeux} commence sous les meilleurs auspices.'),
      v('b', 'court', 'Joyeuses fêtes {Prénom}, et bonne année {Année voeux} !')
    ]),
    e('saint-valentin', 'fetes', 'Saint-Valentin', 2, [], [
      v('a', 'chaleureux', 'Bonne Saint-Valentin {Prénom} ! Que cette journée soit remplie de tendresse et de petites attentions.'),
      v('b', 'court', 'Bonne Saint-Valentin {Prénom} !')
    ]),
    e('paques', 'fetes', 'Joyeuses Pâques', 4, [], [
      v('a', 'chaleureux', 'Joyeuses Pâques {Prénom} ! Une belle chasse aux oeufs, du soleil et beaucoup de chocolat.'),
      v('b', 'court', 'Joyeuses Pâques {Prénom} !'),
      v('c', 'soigne', 'Belles fêtes de Pâques {Prénom}, dans la douceur du printemps.')
    ]),
    e('fete-meres', 'fetes', 'Fête des mères', 5, [], [
      v('a', 'chaleureux', 'Bonne fête des mères {Prénom} ! Une pensée affectueuse en cette journée, avec tous les remerciements du monde.'),
      v('b', 'court', 'Bonne fête des mères {Prénom} !')
    ]),
    e('fete-peres', 'fetes', 'Fête des pères', 6, [], [
      v('a', 'chaleureux', 'Bonne fête des pères {Prénom} ! Une journée à la hauteur de tout ce qui est donné au quotidien.'),
      v('b', 'court', 'Bonne fête des pères {Prénom} !')
    ]),
    e('fete-grands-meres', 'fetes', 'Fête des grands-mères / grands-pères', 3, [], [
      v('a', 'chaleureux', 'Bonne fête {Prénom} ! Une tendre pensée pour une journée qui rappelle combien les grands-parents comptent.'),
      v('b', 'court', 'Bonne fête {Prénom}, avec toute mon affection !')
    ]),
    e('ramadan', 'fetes', 'Ramadan Moubarak', 3, [], [
      v('a', 'chaleureux', 'Ramadan Moubarak {Prénom} ! Que ce mois soit empli de paix, de partage et de sérénité.'),
      v('b', 'court', 'Ramadan Moubarak {Prénom} !')
    ]),
    e('aid', 'fetes', 'Aïd Moubarak', 4, [], [
      v('a', 'chaleureux', 'Aïd Moubarak {Prénom} ! Une belle fête, entourée de ceux qui comptent, dans la joie et la paix.'),
      v('b', 'court', 'Aïd Moubarak {Prénom} !')
    ]),
    e('vacances-ete', 'fetes', 'Bonnes vacances', 7, [], [
      v('a', 'chaleureux', 'Bonnes vacances {Prénom} ! Du soleil, du repos et de belles découvertes. À très vite pour les récits.'),
      v('b', 'court', 'Bonnes vacances {Prénom} !')
    ]),
    e('rentree', 'fetes', 'Bonne rentrée', 9, [], [
      v('a', 'chaleureux', 'Bonne rentrée {Prénom} ! Que ce nouveau départ soit riche en projets, en énergie et en bonne humeur.'),
      v('b', 'court', 'Bonne rentrée {Prénom} !')
    ]),

    // ------------------------------------------------------------ famille et proches
    e('anniversaire', 'proches', 'Joyeux anniversaire', 0, [], [
      v('a', 'chaleureux', 'Joyeux anniversaire {Prénom} ! Une journée pleine de joie, de gourmandises et de gens aimés, et une année riche en belles choses.'),
      v('b', 'court', 'Joyeux anniversaire {Prénom} !'),
      v('c', 'soigne', 'Très bon anniversaire {Prénom}. Que cette nouvelle année apporte santé, sérénité et projets heureux.')
    ]),
    e('anniversaire-mariage', 'proches', 'Anniversaire de mariage', 0, [], [
      v('a', 'chaleureux', 'Bon anniversaire de mariage {Prénom} ! Que l\'amour continue de grandir, chaque année un peu plus.'),
      v('b', 'court', 'Joyeux anniversaire de mariage {Prénom} !')
    ]),
    e('nouvelles', 'proches', 'Prendre des nouvelles', 0, [], [
      v('a', 'chaleureux', 'Bonjour {Prénom}, une pensée en passant. J\'espère que tout va bien. Au plaisir d\'avoir des nouvelles !'),
      v('b', 'court', 'Bonjour {Prénom}, comment ça va ? Des nouvelles quand possible.')
    ]),
    e('merci', 'proches', 'Remerciements', 0, [], [
      v('a', 'chaleureux', 'Merci {Prénom} pour tout, vraiment. Cela compte énormément.'),
      v('b', 'court', 'Un grand merci {Prénom} !'),
      v('c', 'soigne', 'Sincères remerciements {Prénom}, pour l\'aide et la gentillesse apportées. Elles n\'ont pas été oubliées.')
    ]),
    e('invitation', 'proches', 'Invitation', 0, ['Date', 'Heure', 'Lieu'], [
      v('a', 'chaleureux', '{Prénom}, une invitation ! Rendez-vous le {Date} à {Heure}, {Lieu}. Ce serait un vrai plaisir de partager ce moment. Confirmation bienvenue.'),
      v('b', 'court', 'Invitation {Date} à {Heure}, {Lieu}. Réponse bienvenue, {Prénom} !')
    ]),
    e('rappel-invitation', 'proches', 'Rappel d\'invitation', 0, ['Date', 'Heure', 'Lieu'], [
      v('a', 'chaleureux', 'Petit rappel {Prénom} : rendez-vous le {Date} à {Heure}, {Lieu}. À très bientôt !'),
      v('b', 'court', 'Rappel : {Date} à {Heure}, {Lieu}. À bientôt {Prénom} !')
    ]),

    // ------------------------------------------------------------ moments de vie
    e('naissance', 'vie', 'Félicitations naissance', 0, [], [
      v('a', 'chaleureux', 'Félicitations {Prénom} pour cette merveilleuse naissance ! Tous les voeux de bonheur et de douces nuits pour la petite famille.'),
      v('b', 'court', 'Félicitations {Prénom} pour la naissance ! Beaucoup de bonheur.')
    ]),
    e('mariage', 'vie', 'Félicitations mariage', 0, [], [
      v('a', 'chaleureux', 'Félicitations {Prénom} pour ce mariage ! Que la vie à deux soit pleine de rires, de tendresse et de beaux projets.'),
      v('b', 'court', 'Félicitations {Prénom} pour le mariage !')
    ]),
    e('diplome', 'vie', 'Félicitations réussite / diplôme', 0, [], [
      v('a', 'chaleureux', 'Bravo {Prénom} pour cette réussite ! Un travail récompensé, et de belles perspectives qui s\'ouvrent.'),
      v('b', 'court', 'Bravo {Prénom} pour cette réussite !')
    ]),
    e('nouvel-emploi', 'vie', 'Nouveau poste, nouvelle maison', 0, [], [
      v('a', 'chaleureux', 'Félicitations {Prénom} pour ce nouveau départ ! Plein de réussite et de bonheur dans cette nouvelle étape.'),
      v('b', 'court', 'Félicitations {Prénom} pour ce nouveau départ !')
    ]),
    e('retablissement', 'vie', 'Bon rétablissement', 0, [], [
      v('a', 'chaleureux', 'Bon rétablissement {Prénom}. Une pensée affectueuse, du repos et de la douceur. Des nouvelles quand cela sera possible.'),
      v('b', 'court', 'Bon rétablissement {Prénom}, prompt retour à la forme !')
    ]),
    e('condoleances', 'vie', 'Condoléances', 0, [], [
      v('a', 'soigne', 'Sincères condoléances {Prénom}. Une pensée émue et tout le soutien possible en ces moments difficiles.'),
      v('b', 'court', 'Pensées sincères {Prénom}, en ce moment douloureux.')
    ]),
    e('soutien', 'vie', 'Soutien, pensée', 0, [], [
      v('a', 'chaleureux', 'Une pensée pour {Prénom}. Courage, et que ces jours-ci soient plus doux. Présence à distance, toujours.'),
      v('b', 'court', 'Pensée pour {Prénom}. Courage !')
    ]),

    // ------------------------------------------------------------ équipe et rendez-vous
    e('rdv', 'equipe', 'Rappel de rendez-vous', 0, ['Date', 'Heure', 'Lieu'], [
      v('a', 'soigne', 'Bonjour {Prénom}, rappel de rendez-vous le {Date} à {Heure}, {Lieu}. Prévenir en cas d\'empêchement, merci.'),
      v('b', 'court', 'Rappel RDV {Date} à {Heure}, {Lieu}. Merci {Prénom} !')
    ]),
    e('reunion', 'equipe', 'Rappel de réunion', 0, ['Date', 'Heure', 'Lieu'], [
      v('a', 'soigne', 'Bonjour {Prénom}, réunion le {Date} à {Heure}, {Lieu}. Présence souhaitée, confirmation bienvenue.'),
      v('b', 'court', 'Réunion {Date} à {Heure}, {Lieu}. Confirmation bienvenue {Prénom}.')
    ]),
    e('planning', 'equipe', 'Information planning', 0, ['Date', 'Heure'], [
      v('a', 'soigne', 'Bonjour {Prénom}, mise à jour du planning : {Date}, {Heure}. Merci de prendre note.'),
      v('b', 'court', 'Planning mis à jour : {Date}, {Heure}. Merci {Prénom}.')
    ]),
    e('changement', 'equipe', 'Report ou annulation', 0, ['Date', 'Heure'], [
      v('a', 'soigne', 'Bonjour {Prénom}, changement : le rendez-vous est reporté au {Date} à {Heure}. Désolé pour la gêne occasionnée.'),
      v('b', 'court', 'Report au {Date} à {Heure}. Désolé {Prénom} pour la gêne.')
    ]),
    e('fermeture', 'equipe', 'Fermeture, congés', 0, ['Date'], [
      v('a', 'soigne', 'Bonjour {Prénom}, information : fermeture jusqu\'au {Date}. Reprise des activités ensuite. Merci pour la compréhension.'),
      v('b', 'court', 'Fermeture jusqu\'au {Date}. Bonnes fêtes {Prénom} !')
    ]),

    // ------------------------------------------------------------ clients et commerce
    e('devis-pret', 'commerce', 'Devis prêt', 0, ['Produit'], [
      v('a', 'soigne', 'Bonjour {Prénom}, le devis pour {Produit} est prêt. Disponible sur simple demande, avec plaisir de répondre aux questions.'),
      v('b', 'court', 'Bonjour {Prénom}, devis {Produit} prêt. Réception à confirmer, merci.')
    ]),
    e('commande-prete', 'commerce', 'Commande prête', 0, ['Produit', 'Date'], [
      v('a', 'soigne', 'Bonjour {Prénom}, la commande ({Produit}) est prête. Retrait possible dès le {Date}. Bonne journée !'),
      v('b', 'court', 'Commande {Produit} prête depuis le {Date}. Merci {Prénom} !')
    ]),
    e('relance-devis', 'commerce', 'Relance de devis', 0, ['Produit'], [
      v('a', 'soigne', 'Bonjour {Prénom}, un petit rappel concernant le devis {Produit}. Toujours à disposition pour toute question ou ajustement.'),
      v('b', 'court', 'Bonjour {Prénom}, des nouvelles du devis {Produit} ?')
    ]),
    e('livraison', 'commerce', 'Livraison prévue', 0, ['Produit', 'Date'], [
      v('a', 'soigne', 'Bonjour {Prénom}, livraison de {Produit} prévue le {Date}. Une présence est nécessaire pour la réception.'),
      v('b', 'court', 'Livraison {Produit} le {Date}. Merci {Prénom} !')
    ]),
    e('remerciement-client', 'commerce', 'Merci pour la confiance', 0, [], [
      v('a', 'soigne', 'Merci {Prénom} pour la confiance accordée. Au plaisir de poursuivre la collaboration.'),
      v('b', 'court', 'Merci {Prénom} pour la confiance !')
    ]),
    e('promo', 'commerce', 'Offre promotionnelle', 0, ['Produit', 'Date', 'Code'], [
      v('a', 'chaleureux', 'Bonjour {Prénom}, offre sur {Produit} jusqu\'au {Date} avec le code {Code}. À découvrir !'),
      v('b', 'court', '{Produit} en promo jusqu\'au {Date}, code {Code}.')
    ], { commercial: true }),
    e('nouveaute', 'commerce', 'Nouveauté', 0, ['Produit', 'Date'], [
      v('a', 'chaleureux', 'Bonjour {Prénom}, nouveauté : {Produit}, disponible dès le {Date}. À découvrir sans attendre !'),
      v('b', 'court', 'Nouveau : {Produit}, dès le {Date}.')
    ], { commercial: true })
  ];

  var STYLES = { chaleureux: 'Chaleureux', court: 'Court', soigne: 'Soigné' };
  // Mots qui trahissent un tutoiement ou un vouvoiement : le catalogue ne doit pas en contenir.
  var TUVOUS = /(^|[^a-z-])(tu|toi|te|ton|ta|tes|vous|votre|vos)([^a-z-]|$)|(^|[^a-z])t'/i; // à appliquer à un texte sans accents (Logique.cle) ; « rendez-vous » est permis

  function trouver(id) {
    var i;
    for (i = 0; i < CATALOGUE.length; i++) if (CATALOGUE[i].id === id) return CATALOGUE[i];
    return null;
  }

  // ------------------------------------------------------------ état utilisateur (modifs, favoris, perso)
  // etat = { modifs:{ 'evt/var': texte }, favoris:{ 'evt/var': true }, masques:{ 'evt/var': true }, perso:[{id, nom, cat, texte, commercial}] }
  function etatVide() { return { modifs: {}, favoris: {}, masques: {}, perso: [] }; }
  function normaliserEtat(x) {
    var s = x && typeof x === 'object' ? x : {};
    return { modifs: s.modifs || {}, favoris: s.favoris || {}, masques: s.masques || {}, perso: Array.isArray(s.perso) ? s.perso : [] };
  }

  /** Liste plate des modèles à afficher : catalogue (avec modifs), puis perso. */
  function tous(etat, opts) {
    var o = opts || {}, st = normaliserEtat(etat), res = [];
    CATALOGUE.forEach(function (ev) {
      ev.variantes.forEach(function (va) {
        var k = ev.id + '/' + va.id;
        res.push({
          cle: k, evenement: ev.id, cat: ev.cat, nom: ev.nom, style: va.style, mois: ev.mois, champs: ev.champs, commercial: ev.commercial,
          texte: st.modifs[k] !== undefined ? st.modifs[k] : va.texte, modifie: st.modifs[k] !== undefined,
          favori: !!st.favoris[k], masque: !!st.masques[k], perso: false
        });
      });
    });
    st.perso.forEach(function (p) {
      res.push({
        cle: 'perso/' + p.id, evenement: 'perso', cat: p.cat || 'proches', nom: p.nom, style: 'perso', mois: 0, champs: [], commercial: !!p.commercial,
        texte: p.texte, modifie: false, favori: !!st.favoris['perso/' + p.id], masque: false, perso: true
      });
    });
    if (!o.avecMasques) res = res.filter(function (m) { return !m.masque; });
    return res;
  }

  /** Filtre : texte libre (sans accents), catégorie, favoris. */
  function filtrer(liste, f, cle) {
    var o = f || {}, q = o.q ? cle(o.q) : '';
    return liste.filter(function (m) {
      if (o.cat && m.cat !== o.cat) return false;
      if (o.favoris && !m.favori) return false;
      if (q && cle(m.nom + ' ' + m.texte).indexOf(q) < 0) return false;
      return true;
    });
  }

  /** Mise en avant selon la saison : les événements du mois courant ou suivant passent en tête. */
  function saisonniers(liste, date) {
    var d = date || new Date(), m = d.getMonth() + 1, n = m === 12 ? 1 : m + 1;
    return liste.filter(function (x) { return x.mois && (x.mois === m || x.mois === n) && x.style === 'chaleureux'; });
  }

  function modifier(etat, cleModele, texte) {
    var s = normaliserEtat(etat);
    if (cleModele.indexOf('perso/') === 0) {
      s.perso = s.perso.map(function (p) { return 'perso/' + p.id === cleModele ? { id: p.id, nom: p.nom, cat: p.cat, texte: texte, commercial: p.commercial } : p; });
    } else s.modifs[cleModele] = texte;
    return s;
  }
  function reinitialiser(etat, cleModele) { var s = normaliserEtat(etat); delete s.modifs[cleModele]; return s; }
  function basculer(etat, champ, cleModele) {
    var s = normaliserEtat(etat);
    if (s[champ][cleModele]) delete s[champ][cleModele]; else s[champ][cleModele] = true;
    return s;
  }
  function ajouterPerso(etat, nom, texte, cat, commercial) {
    var s = normaliserEtat(etat), id = 'p' + (Date.now().toString(36)) + Math.floor(Math.random() * 1000);
    s.perso = s.perso.concat([{ id: id, nom: nom || 'Mon modèle', cat: cat || 'proches', texte: texte, commercial: !!commercial }]);
    return { etat: s, cle: 'perso/' + id };
  }
  function dupliquer(etat, m) { return ajouterPerso(etat, m.nom + ' (copie)', m.texte, m.cat, m.commercial); }
  function supprimerPerso(etat, cleModele) {
    var s = normaliserEtat(etat);
    s.perso = s.perso.filter(function (p) { return 'perso/' + p.id !== cleModele; });
    delete s.favoris[cleModele];
    return s;
  }

  var API = {
    CATEGORIES: CATEGORIES, CATALOGUE: CATALOGUE, STYLES: STYLES, TUVOUS: TUVOUS, trouver: trouver,
    etatVide: etatVide, normaliserEtat: normaliserEtat, tous: tous, filtrer: filtrer, saisonniers: saisonniers,
    modifier: modifier, reinitialiser: reinitialiser, basculer: basculer, ajouterPerso: ajouterPerso, dupliquer: dupliquer, supprimerPerso: supprimerPerso
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Modeles = API;
})(typeof window !== 'undefined' ? window : this);
