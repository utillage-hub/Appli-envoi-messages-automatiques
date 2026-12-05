/* Écran « Modèles » : bibliothèque d'événements, menus ⋮, modèles personnels, sélecteur dans l'envoi. Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L, M = App.M;
  var el = UI.el, vider = UI.vider, pluriel = UI.pluriel;

  var EXEMPLE = { prenom: 'Marie', famille: 'Dupont', nom: 'Marie Dupont', surnom: '' };
  var VARIABLES = ['{Prénom}', '{Surnom|Prénom}', '{Nom}', '{Nom complet}', '{Année voeux}', '{Date}', '{Heure}', '{Lieu}', '{Produit}', '{Code}'];
  var variante = {}; // événement -> style affiché
  var filtre = { q: '', cat: '', favoris: false, masques: false };

  function etat() { return M.normaliserEtat(UI.reglageJson('modeles', {})); }
  function sauver(s) { UI.reglerJson('modeles', s); }

  /** Texte d'exemple : variables remplies pour « Marie », champs libres montrés entre crochets. */
  function exemple(texte) {
    var commun = {}; L.champsLibres(texte).forEach(function (c) { commun[c] = '[' + c + ']'; });
    return L.appliquer(texte, EXEMPLE, commun, new Date()).texte;
  }
  function compteurTexte(texte) {
    var c = L.compter(texte), s = L.compter(L.simplifier(texte, true));
    var t = c.caracteres + ' caractères · ' + pluriel(c.morceaux, 'SMS', 'SMS');
    if (c.encodage === 'UCS2') t += ' · accents spéciaux : 70 par SMS' + (s.morceaux < c.morceaux ? ' (sans eux : ' + s.morceaux + ' SMS)' : '');
    return t;
  }
  function inserer(ta, texte, apres) {
    var d = ta.selectionStart == null ? ta.value.length : ta.selectionStart, f = ta.selectionEnd == null ? d : ta.selectionEnd;
    ta.value = ta.value.slice(0, d) + texte + ta.value.slice(f); ta.focus(); ta.selectionStart = ta.selectionEnd = d + texte.length;
    if (apres) apres();
  }
  /** Rangée de puces pour insérer les variables dans un champ texte. */
  function puces(ta, apres) {
    var z = el('div', { class: 'chips fixe', role: 'group', 'aria-label': 'Insérer une variable' });
    VARIABLES.forEach(function (v) { z.appendChild(el('button', { class: 'chip', texte: v, onclick: function () { inserer(ta, v, apres); } })); });
    return z;
  }

  // ------------------------------------------------------------ édition d'un modèle
  function editer(m, apres) {
    var perso = m.perso, nom = el('input', { type: 'text', value: m.nom, autocomplete: 'off' });
    var ta = el('textarea', { rows: '6', 'aria-label': 'Texte du modèle' }); ta.value = m.texte;
    var compteur = el('p', { class: 'compteur', role: 'status', 'aria-live': 'polite' }), apercu = el('div', { class: 'apercu-texte' });
    function maj() { compteur.textContent = compteurTexte(exemple(ta.value)); apercu.textContent = exemple(ta.value) || '(vide)'; }
    UI.feuille(perso ? 'Mon modèle' : 'Modifier « ' + m.nom + ' »', function (corps, pied, f) {
      if (perso) corps.appendChild(el('label', { class: 'champ' }, ['Nom du modèle', nom]));
      else corps.appendChild(el('p', { class: 'doux petit', texte: 'Votre version remplace celle de la bibliothèque. Vous pouvez la réinitialiser à tout moment depuis le menu ⋮.' }));
      corps.appendChild(el('label', { class: 'champ' }, ['Texte', ta]));
      corps.appendChild(puces(ta, maj));
      corps.appendChild(el('p', { class: 'doux petit', texte: '{Prénom|cher ami} : si le prénom manque, le texte après | le remplace. Un nom comme {Date} ou {Produit} devient un champ à remplir à l\'envoi.' }));
      corps.appendChild(compteur);
      corps.appendChild(el('h3', { texte: 'Aperçu avec « Marie »' }));
      corps.appendChild(apercu);
      ta.addEventListener('input', maj); maj();
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Enregistrer', 'principal grandit', function () {
        var t = ta.value.trim();
        if (!t) { UI.info('Texte vide', 'Écrivez le message.'); return; }
        var s = etat();
        if (perso) {
          s = M.modifier(s, m.cle, t);
          s.perso = s.perso.map(function (p) { return 'perso/' + p.id === m.cle ? { id: p.id, nom: nom.value.trim() || p.nom, cat: p.cat, texte: t, commercial: p.commercial } : p; });
        } else {
          var origine = M.trouver(m.evenement).variantes.filter(function (v) { return m.cle === m.evenement + '/' + v.id; })[0];
          s = origine && origine.texte === t ? M.reinitialiser(s, m.cle) : M.modifier(s, m.cle, t);
        }
        sauver(s); f.fermer(); if (apres) apres();
        UI.toast('Modèle enregistré.');
      })]));
    });
  }
  function nouveau(apres, textePrefill) {
    var s = etat(), r = M.ajouterPerso(s, 'Mon modèle', textePrefill || 'Bonjour {Prénom}, ', 'proches', false);
    sauver(r.etat);
    var m = M.tous(r.etat).filter(function (x) { return x.cle === r.cle; })[0];
    editer(m, apres);
  }

  function menuModele(m, apres) {
    return function () {
      var s = etat();
      var items = [
        { ico: '✎', texte: 'Modifier le texte', action: function () { editer(m, apres); } },
        { ico: '⧉', texte: 'Dupliquer en mon modèle', action: function () { var r = M.dupliquer(s, m); sauver(r.etat); apres(); UI.toast('Copie ajoutée dans « Mes modèles ».'); } },
        { ico: m.favori ? '★' : '☆', texte: m.favori ? 'Retirer des favoris' : 'Ajouter aux favoris', action: function () { sauver(M.basculer(s, 'favoris', m.cle)); apres(); } }
      ];
      if (m.perso) items.push({ separateur: true }, { ico: '🗑', texte: 'Supprimer', danger: true, action: function () {
        UI.confirmer('Supprimer ce modèle ?', '« ' + m.nom + ' » sera supprimé.', 'Supprimer', function () { sauver(M.supprimerPerso(s, m.cle)); apres(); }, true); } });
      else {
        if (m.modifie) items.push({ ico: '↺', texte: 'Revenir au texte d\'origine', action: function () { sauver(M.reinitialiser(s, m.cle)); apres(); UI.toast('Texte d\'origine rétabli.'); } });
        items.push({ separateur: true }, { ico: m.masque ? '👁' : '🚫', texte: m.masque ? 'Afficher à nouveau' : 'Masquer ce modèle', action: function () {
          sauver(M.basculer(s, 'masques', m.cle)); apres(); if (!m.masque) UI.toast('Modèle masqué.', 'Annuler', function () { sauver(M.basculer(etat(), 'masques', m.cle)); apres(); }); } });
      }
      return items;
    };
  }

  // ------------------------------------------------------------ bibliothèque
  /**
   * Dessine la bibliothèque dans `zone`. opts.choisir(modele) : appelé par « Utiliser ».
   */
  function bibliotheque(zone, opts) {
    var s = etat(), tous = M.tous(s, { avecMasques: filtre.masques });
    if (filtre.masques) tous = tous.filter(function (m) { return m.masque; });
    var nbMasques = M.tous(s, { avecMasques: true }).filter(function (m) { return m.masque; }).length;
    var apres = function () { vider(zone); bibliotheque(zone, opts); };

    var rech = el('input', { type: 'search', placeholder: 'Chercher un événement ou un mot', 'aria-label': 'Chercher un modèle', autocomplete: 'off' }); rech.value = filtre.q;
    rech.addEventListener('input', function () { filtre.q = rech.value; renduListe(); });
    zone.appendChild(el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [rech]), UI.bouton('+ Nouveau', 'principal', function () { nouveau(apres); })]));

    var chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrer les modèles' });
    function chip(texte, actif, action) { chips.appendChild(el('button', { class: 'chip', 'aria-pressed': actif ? 'true' : 'false', texte: texte, onclick: action })); }
    chip('Tous', !filtre.cat && !filtre.favoris && !filtre.masques, function () { filtre.cat = ''; filtre.favoris = false; filtre.masques = false; apres(); });
    chip('★ Favoris', filtre.favoris, function () { filtre.favoris = !filtre.favoris; filtre.masques = false; apres(); });
    M.CATEGORIES.forEach(function (c) { chip(c.nom, filtre.cat === c.id, function () { filtre.cat = filtre.cat === c.id ? '' : c.id; filtre.masques = false; apres(); }); });
    if (nbMasques) chip('Masqués (' + nbMasques + ')', filtre.masques, function () { filtre.masques = !filtre.masques; apres(); });
    zone.appendChild(chips);

    var liste = el('div');
    zone.appendChild(liste);

    function carteEvenement(titre, modeles, sousTitre) {
      var courant = variante[modeles[0].evenement];
      var m = modeles.filter(function (x) { return x.style === courant; })[0] || modeles[0];
      var c = el('div', { class: 'carte modele' });
      function dessiner() {
        vider(c);
        var tete = el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: (m.favori ? '★ ' : '') + titre }), sousTitre ? el('div', { class: 'sous', texte: sousTitre }) : null]),
          UI.boutonMenu('Actions pour ' + titre, menuModele(m, apres))]);
        c.appendChild(tete);
        if (modeles.length > 1) {
          var seg = el('div', { class: 'segments', role: 'group', 'aria-label': 'Style du message' });
          modeles.forEach(function (x) {
            seg.appendChild(el('button', { class: 'segment', 'aria-pressed': x === m ? 'true' : 'false', texte: M.STYLES[x.style] || x.style,
              onclick: function () { variante[x.evenement] = x.style; m = x; dessiner(); } }));
          });
          c.appendChild(seg);
        }
        var ex = exemple(m.texte);
        c.appendChild(el('div', { class: 'apercu-texte', texte: ex }));
        c.appendChild(el('div', { class: 'sous', texte: compteurTexte(ex) + (m.modifie ? ' · modifié' : '') + (m.commercial ? ' · commercial (mention STOP)' : '') }));
        var rang = el('div', { class: 'rang' });
        if (m.masque) rang.appendChild(UI.bouton('Afficher à nouveau', '', function () { sauver(M.basculer(etat(), 'masques', m.cle)); apres(); }));
        else if (opts.choisir) rang.appendChild(UI.bouton('Utiliser', 'principal', function () { opts.choisir(m); }));
        c.appendChild(rang);
      }
      dessiner();
      return c;
    }

    function renduListe() {
      vider(liste);
      var q = filtre.q;
      var f = M.filtrer(tous, { q: q, cat: filtre.cat && filtre.cat !== 'perso' ? filtre.cat : '', favoris: filtre.favoris }, L.cle);
      if (!q && !filtre.cat && !filtre.favoris && !filtre.masques) {
        var sais = M.saisonniers(f, new Date());
        if (sais.length) {
          liste.appendChild(el('h2', { texte: 'En ce moment' }));
          sais.slice(0, 3).forEach(function (m) { liste.appendChild(carteEvenement(m.nom, [m], 'Saison')); });
        }
      }
      // modèles personnels d'abord
      var persos = f.filter(function (m) { return m.perso; });
      if (persos.length) {
        liste.appendChild(el('h2', { texte: 'Mes modèles' }));
        persos.forEach(function (m) { liste.appendChild(carteEvenement(m.nom, [m], 'Modèle personnel')); });
      }
      M.CATEGORIES.forEach(function (cat) {
        var deLaCat = f.filter(function (m) { return !m.perso && m.cat === cat.id; });
        if (!deLaCat.length) return;
        liste.appendChild(el('h2', { texte: cat.nom }));
        var groupes = {}, ordre = [];
        deLaCat.forEach(function (m) { if (!groupes[m.evenement]) { groupes[m.evenement] = []; ordre.push(m.evenement); } groupes[m.evenement].push(m); });
        ordre.forEach(function (id) { liste.appendChild(carteEvenement(groupes[id][0].nom, groupes[id])); });
      });
      if (!liste.firstChild) liste.appendChild(UI.vide('🔍', 'Aucun modèle trouvé.', filtre.favoris ? 'Touchez ⋮ sur un modèle, puis « Ajouter aux favoris ».' : 'Essayez un autre mot, ou créez le vôtre avec « + Nouveau ».'));
    }
    renduListe();
  }

  function vue(z) {
    z.appendChild(el('p', { class: 'doux petit', texte: 'Textes neutres : ni tu ni vous, ils conviennent à toute une liste. Touchez ⋮ pour modifier, dupliquer ou masquer.' }));
    bibliotheque(z, { choisir: function (m) {
      var b = App.E.brouillon;
      b.defaut = m.texte; b.modele = m.cle; b.commun = b.commun || {};
      App.sauverBrouillon();
      UI.toast('Modèle « ' + m.nom + ' » prêt à l\'envoi.');
      App.aller('envoyer');
    } });
  }

  /** Feuille de choix d'un modèle, depuis l'écran d'envoi. */
  function choisir(onChoix) {
    UI.feuille('Choisir un modèle', function (corps, pied, f) {
      var zone = el('div'); corps.appendChild(zone);
      bibliotheque(zone, { choisir: function (m) { f.fermer(); onChoix(m); } });
    });
  }

  App.modules.Modeles = { vue: vue, choisir: choisir, editer: editer, nouveau: nouveau, puces: puces, inserer: inserer, compteurTexte: compteurTexte, exemple: exemple, etat: etat, sauver: sauver };
})(window);
