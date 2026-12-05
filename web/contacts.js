/* Contacts : sélecteur avec numéros dépliables, filtre par libellés, import de fichier, éditeur de liste.
   Écrit pour Chrome 78 : pas de ?. ni ??, pas de gap en flex. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L, E = App.E, P = App.P;
  var el = UI.el, vider = UI.vider, pluriel = UI.pluriel, j = UI.j;
  var LOT = 50; // lignes affichées à la fois : fluide même avec des milliers de contacts

  // ------------------------------------------------------------ choix : { idContact: { numero: true } }
  function cibles(c) {
    var m = c.numeros.filter(function (x) { return x.mobile; });
    var r = (m.length ? m : c.numeros).map(function (x) { return x.n; });
    return r.length ? r : [''];
  }
  function nChoisis(choisis, c) { var o = choisis[c.id]; return o ? Object.keys(o).length : 0; }
  function cocherContact(choisis, c, oui) {
    if (!oui) { delete choisis[c.id]; return; }
    choisis[c.id] = {};
    cibles(c).forEach(function (n) { choisis[c.id][n] = true; });
  }
  function cocherTous(choisis, c, oui) {
    if (!oui) { delete choisis[c.id]; return; }
    choisis[c.id] = {};
    if (!c.numeros.length) choisis[c.id][''] = true;
    c.numeros.forEach(function (x) { choisis[c.id][x.n] = true; });
  }
  function basculerNumero(choisis, c, n, oui) {
    if (oui) { if (!choisis[c.id]) choisis[c.id] = {}; choisis[c.id][n] = true; }
    else if (choisis[c.id]) { delete choisis[c.id][n]; if (!Object.keys(choisis[c.id]).length) delete choisis[c.id]; }
  }
  function etatCoche(choisis, c) {
    var k = nChoisis(choisis, c);
    if (!k) return { coche: false, partiel: false };
    var cib = cibles(c), tous = cib.every(function (n) { return choisis[c.id][n]; });
    return { coche: tous, partiel: !tous };
  }
  function compterChoisis(choisis) { return Object.keys(choisis).length; }

  // ------------------------------------------------------------ anniversaire : texte <-> stockage
  function annivVersTexte(a) {
    var p = L.parseAnniv(a); if (!p) return '';
    var d = (p.jour < 10 ? '0' : '') + p.jour + '/' + (p.mois < 10 ? '0' : '') + p.mois;
    return p.annee ? d + '/' + p.annee : d;
  }
  function texteVersAnniv(t) {
    t = String(t || '').trim(); if (!t) return '';
    var p = L.parseAnniv(t); if (!p) return null;
    var m = (p.mois < 10 ? '0' : '') + p.mois, d = (p.jour < 10 ? '0' : '') + p.jour;
    return p.annee ? p.annee + '-' + m + '-' + d : '--' + m + '-' + d;
  }

  // ------------------------------------------------------------ membres à partir du choix
  function membresDepuisChoix(st) {
    var res = [];
    E.contacts.forEach(function (c) {
      var o = st.choisis[c.id]; if (!o) return;
      var nums = c.numeros.map(function (x) { return x.n; });
      if (!nums.length) nums = [''];
      nums.forEach(function (n) {
        if (!o[n]) return;
        var m = App.membreDepuisContact(c, n), k = st.corr[c.id], x;
        if (k) for (x in k) if (Object.prototype.hasOwnProperty.call(k, x)) m[x] = k[x];
        res.push(m);
      });
    });
    return res;
  }

  // ------------------------------------------------------------ éditeur d'un contact (corrections locales à la liste)
  function editerContact(c, st, apres) {
    var base = st.corr[c.id] || {};
    var prenom = el('input', { type: 'text', value: base.prenom !== undefined ? base.prenom : c.prenom, autocomplete: 'off' });
    var famille = el('input', { type: 'text', value: base.famille !== undefined ? base.famille : c.famille, autocomplete: 'off' });
    var surnom = el('input', { type: 'text', value: base.surnom !== undefined ? base.surnom : c.surnom, autocomplete: 'off' });
    var anniv = el('input', { type: 'text', value: annivVersTexte(base.anniv !== undefined ? base.anniv : c.anniv), placeholder: 'jj/mm ou jj/mm/aaaa', autocomplete: 'off', inputmode: 'numeric' });
    var champs = {}, k0 = base.champs || c.champs || {};
    Object.keys(k0).forEach(function (k) { champs[k] = k0[k]; });
    UI.feuille('Modifier ' + (c.nom || 'le contact'), function (corps, pied, f) {
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Ces changements valent pour cette liste. Votre répertoire n\'est pas modifié.' }));
      corps.appendChild(el('label', { class: 'champ' }, ['Prénom', prenom]));
      corps.appendChild(el('label', { class: 'champ' }, ['Nom', famille]));
      corps.appendChild(el('label', { class: 'champ' }, ['Surnom (facultatif)', surnom]));
      corps.appendChild(el('label', { class: 'champ' }, ['Anniversaire (facultatif)', anniv]));
      corps.appendChild(el('h3', { texte: 'Champs personnalisés' }));
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Utilisables dans le message, par exemple {Ville} ou {Produit}. Vide : la valeur commune de l\'envoi est utilisée.' }));
      var zoneChamps = el('div');
      function dessinerChamps() {
        vider(zoneChamps);
        Object.keys(champs).forEach(function (k) {
          var v = el('input', { type: 'text', value: champs[k], 'aria-label': 'Valeur de ' + k, autocomplete: 'off' });
          v.addEventListener('input', function () { champs[k] = v.value; });
          zoneChamps.appendChild(el('div', { class: 'rang nowrap' }, [el('label', { class: 'grandit' }, [el('span', { class: 'petit doux', texte: k }), v]),
            el('button', { class: 'bouton rond', 'aria-label': 'Retirer le champ ' + k, texte: '×', onclick: function () { delete champs[k]; dessinerChamps(); } })]));
        });
      }
      dessinerChamps();
      corps.appendChild(zoneChamps);
      var nomNouveau = el('input', { type: 'text', placeholder: 'Nom du champ (ex. Ville)', 'aria-label': 'Nom du nouveau champ', autocomplete: 'off' });
      corps.appendChild(el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [nomNouveau]), UI.bouton('Ajouter', '', function () {
        var n = nomNouveau.value.trim(); if (!n) return; if (champs[n] === undefined) champs[n] = ''; nomNouveau.value = ''; dessinerChamps();
      })]));
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Enregistrer', 'principal grandit', function () {
        var a = texteVersAnniv(anniv.value);
        if (a === null) { UI.info('Date à corriger', 'Écrivez l\'anniversaire sous la forme 12/03 ou 12/03/1985.'); return; }
        var pr = prenom.value.trim(), fa = famille.value.trim();
        var nom = (pr || fa) && (pr !== c.prenom || fa !== c.famille) ? (pr + ' ' + fa).trim() : c.nom;
        var propres = {}; Object.keys(champs).forEach(function (k) { if (champs[k] !== '') propres[k] = champs[k]; });
        st.corr[c.id] = { nom: nom, prenom: pr, famille: fa, surnom: surnom.value.trim(), anniv: a, champs: propres };
        f.fermer(); if (apres) apres();
      })]));
    });
  }

  // ------------------------------------------------------------ sélecteur de contacts
  /**
   * st : { choisis, corr, ouvert, filtre:{q, lib, tri, seulChoisis} }
   * Construit dans `zone` ; `scroller` est l'élément qui défile (chargement progressif).
   */
  function selecteur(zone, scroller, st) {
    var f = st.filtre = st.filtre || { q: '', lib: null, tri: 'az', seulChoisis: false };
    if (!st.ouvert) st.ouvert = {};
    var visibles = [], affiches = 0;

    var champRech = el('input', { type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher un contact', autocomplete: 'off' });
    champRech.value = f.q;
    var chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrer par libellé' });
    var tri = el('select', { 'aria-label': 'Trier les contacts' });
    [['az', 'A → Z'], ['za', 'Z → A'], ['choisis', 'Choisis d\'abord']].forEach(function (o) { tri.appendChild(el('option', { value: o[0], texte: o[1] })); });
    tri.value = f.tri;
    var compteur = el('p', { class: 'compteur', role: 'status', 'aria-live': 'polite' });
    var actions = el('div', { class: 'rang barre-outils' });
    var lignes = el('div', { class: 'contacts' });
    var suite = el('button', { class: 'bouton plein', onclick: function () { rendre(LOT); } });

    function dessinerChips() {
      vider(chips);
      function chip(texte, actif, action) {
        chips.appendChild(el('button', { class: 'chip', 'aria-pressed': actif ? 'true' : 'false', texte: texte, onclick: action }));
      }
      chip('Tous (' + E.contacts.length + ')', !f.lib && !f.seulChoisis, function () { f.lib = null; f.seulChoisis = false; filtrer(); dessinerChips(); });
      chip('Choisis (' + compterChoisis(st.choisis) + ')', f.seulChoisis, function () { f.seulChoisis = true; f.lib = null; filtrer(); dessinerChips(); });
      E.libelles.forEach(function (l) {
        chip(l.nom + ' (' + l.n + ')', f.lib === l.id, function () { f.lib = f.lib === l.id ? null : l.id; f.seulChoisis = false; filtrer(); dessinerChips(); });
      });
    }

    function filtrer() {
      var q = L.cle(f.q || '');
      visibles = E.contacts.filter(function (c) {
        if (f.seulChoisis && !st.choisis[c.id]) return false;
        if (f.lib && c.libelles.indexOf(f.lib) < 0) return false;
        if (q && c._k.indexOf(q) < 0) return false;
        return true;
      });
      visibles.sort(function (a, b) {
        if (f.tri === 'choisis') { var d = (st.choisis[b.id] ? 1 : 0) - (st.choisis[a.id] ? 1 : 0); if (d) return d; }
        var r = (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' });
        return f.tri === 'za' ? -r : r;
      });
      vider(lignes); affiches = 0;
      rendre(LOT);
      majBarre();
    }

    function rendre(n) {
      var fin = Math.min(visibles.length, affiches + n), i;
      for (i = affiches; i < fin; i++) lignes.appendChild(ligne(visibles[i]));
      affiches = fin;
      if (!visibles.length) {
        lignes.appendChild(UI.vide('🔍', E.contacts.length ? 'Aucun contact ne correspond.' : 'Aucun contact pour l\'instant.',
          E.contacts.length ? 'Essayez un autre nom ou un autre libellé.' : 'Autorisez l\'accès au répertoire, ou importez un fichier (menu ⋮ en haut).'));
      }
      suite.hidden = affiches >= visibles.length;
      suite.textContent = 'Afficher les ' + Math.min(LOT, visibles.length - affiches) + ' suivants (' + (visibles.length - affiches) + ' restants)';
    }

    function majBarre() {
      var k = compterChoisis(st.choisis);
      compteur.textContent = pluriel(k, 'contact choisi', 'contacts choisis') + ' · ' + visibles.length + ' affiché' + (visibles.length > 1 ? 's' : '') + ' sur ' + E.contacts.length;
      vider(actions);
      if (visibles.length) {
        var m = visibles.length;
        actions.appendChild(UI.bouton('Cocher (' + m + ')', 'grandit', function () { visibles.forEach(function (c) { cocherContact(st.choisis, c, true); }); apresChangement(true); }));
        actions.appendChild(UI.bouton('Décocher', 'grandit', function () { visibles.forEach(function (c) { cocherContact(st.choisis, c, false); }); apresChangement(true); }));
      }
      var revue = racine.App.modules.Revue;
      if (revue && k) actions.appendChild(UI.bouton('Relire (' + k + ')', 'doux grandit', function () {
        var liste = E.contacts.filter(function (c) { return st.choisis[c.id]; });
        revue.lancer({ contacts: liste, mode: 'choisis', st: st, apres: function () { filtrer(); dessinerChips(); } });
      }));
      if (revue && visibles.length) actions.appendChild(UI.bouton('Trier un par un', 'doux grandit', function () {
        var liste = visibles.filter(function (c) { return !st.choisis[c.id]; });
        if (!liste.length) { UI.toast('Tous les contacts affichés sont déjà choisis.'); return; }
        revue.lancer({ contacts: liste, mode: 'trier', st: st, apres: function () { filtrer(); dessinerChips(); } });
      }));
      if (st.surChangement) st.surChangement();
    }
    function apresChangement(toutRedessiner) {
      if (toutRedessiner) { if (f.seulChoisis) filtrer(); else { var n = affiches; vider(lignes); affiches = 0; rendre(Math.max(n, LOT)); majBarre(); } }
      dessinerChips();
    }

    function ligne(c) {
      var conteneur = el('div', { class: 'contact' });
      function construire() {
        vider(conteneur);
        var s = etatCoche(st.choisis, c);
        var coche = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Choisir ' + (c.nom || 'ce contact') });
        coche.checked = s.coche; coche.indeterminate = s.partiel;
        coche.addEventListener('change', function () { cocherContact(st.choisis, c, coche.checked); majApres(); });
        var plusieurs = c.numeros.length > 1, ouvert = !!st.ouvert[c.id] && plusieurs;
        var corr = st.corr[c.id];
        var nomAffiche = (corr && corr.nom) || c.nom || '(sans nom)';
        var k = nChoisis(st.choisis, c);
        var sous = plusieurs ? c.numeros.length + ' numéros' + (k ? ' · ' + k + ' choisi' + (k > 1 ? 's' : '') : '')
          : (c.numeros.length ? L.joli(c.numeros[0].n) + (c.numeros[0].mobile ? '' : ' · fixe') : (c.emails.length ? c.emails[0] : 'Pas de numéro'));
        var libs = c.libelles.slice(0, 2).map(App.nomLibelle).filter(function (x) { return x; }).join(', ');
        var corps = el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: nomAffiche }), el('div', { class: 'sous', texte: sous + (libs ? ' · ' + libs : '') })]);
        var rang = el('div', { class: 'ligne' }, [el('label', { class: 'zone-coche' }, [coche]), corps]);
        if (plusieurs) {
          rang.appendChild(el('button', { class: 'bouton rond', 'aria-expanded': ouvert ? 'true' : 'false', 'aria-label': (ouvert ? 'Masquer' : 'Afficher') + ' les numéros de ' + (c.nom || 'ce contact'),
            texte: ouvert ? '▴' : '▾', onclick: function () { st.ouvert[c.id] = !ouvert; construire(); } }));
        }
        rang.appendChild(el('button', { class: 'bouton rond', 'aria-label': 'Modifier ' + (c.nom || 'ce contact'), texte: '✎', onclick: function () { editerContact(c, st, function () { construire(); }); } }));
        conteneur.appendChild(rang);
        if (ouvert) {
          var z = el('div', { class: 'numeros', role: 'group', 'aria-label': 'Numéros de ' + c.nom });
          var tousCoches = c.numeros.every(function (x) { return st.choisis[c.id] && st.choisis[c.id][x.n]; });
          var cTous = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Tous les numéros de ' + c.nom }); cTous.checked = tousCoches;
          cTous.addEventListener('change', function () { cocherTous(st.choisis, c, cTous.checked); majApres(); });
          z.appendChild(el('label', { class: 'ligne num' }, [el('span', { class: 'zone-coche' }, [cTous]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Tous les numéros' })])]));
          c.numeros.forEach(function (x) {
            var cn = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Numéro ' + L.joli(x.n) }); cn.checked = !!(st.choisis[c.id] && st.choisis[c.id][x.n]);
            cn.addEventListener('change', function () { basculerNumero(st.choisis, c, x.n, cn.checked); majApres(); });
            z.appendChild(el('label', { class: 'ligne num' }, [el('span', { class: 'zone-coche' }, [cn]),
              el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: L.joli(x.n) }), el('div', { class: 'sous', texte: x.mobile ? 'Mobile' : 'Fixe : ne reçoit pas de SMS' })])]));
          });
          conteneur.appendChild(z);
        }
      }
      function majApres() { construire(); majBarre(); dessinerChips(); }
      construire();
      return conteneur;
    }

    champRech.addEventListener('input', function () { f.q = champRech.value; filtrer(); });
    tri.addEventListener('change', function () { f.tri = tri.value; filtrer(); });
    if (scroller) scroller.addEventListener('scroll', function () {
      if (!suite.hidden && scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 300) rendre(LOT);
    });
    tri.className = 'tri';
    zone.appendChild(el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [champRech]), tri]));
    zone.appendChild(chips);
    zone.appendChild(actions);
    zone.appendChild(compteur);
    zone.appendChild(lignes);
    zone.appendChild(el('div', { class: 'rang' }, [suite]));
    dessinerChips(); filtrer();
    return { rafraichir: function () { filtrer(); dessinerChips(); } };
  }

  // ------------------------------------------------------------ éditeur de liste
  function editerListe(id, apres) {
    if (!E.contacts.length) App.chargerContacts();
    var existante = id == null ? null : j(P.liste(id), null);
    var st = { choisis: {}, corr: {}, ouvert: {}, horsRep: [], filtre: null };
    var type = existante && existante.type ? existante.type : 'perso';
    if (existante) {
      existante.membres.forEach(function (m) {
        var c = App.contactParId(m.id);
        if (!c) { st.horsRep.push(m); return; }
        if (!st.choisis[m.id]) st.choisis[m.id] = {};
        st.choisis[m.id][m.numero || ''] = true;
        var diff = (m.prenom || '') !== (c.prenom || '') || (m.famille || '') !== (c.famille || '') || (m.surnom || '') !== (c.surnom || '') ||
          (m.nom || '') !== (c.nom || '') || (m.anniv || '') !== (c.anniv || '') || JSON.stringify(m.champs || {}) !== JSON.stringify(c.champs || {});
        if (diff) st.corr[m.id] = { nom: m.nom, prenom: m.prenom || '', famille: m.famille || '', surnom: m.surnom || '', anniv: m.anniv || '', champs: m.champs || {} };
      });
    }
    var nomChamp = el('input', { type: 'text', value: existante ? existante.nom : '', placeholder: 'Ex. Famille', autocomplete: 'off' });
    UI.feuille(existante ? 'Modifier la liste' : 'Nouvelle liste', function (corps, pied, feuille) {
      corps.appendChild(el('label', { class: 'champ' }, ['Nom de la liste', nomChamp]));
      var groupe = el('div', { class: 'segments', role: 'group', 'aria-label': 'Type de liste' });
      var explic = el('p', { class: 'doux petit' });
      function dessinerType() {
        vider(groupe);
        [['perso', 'Personnelle'], ['commercial', 'Commerciale']].forEach(function (o) {
          groupe.appendChild(el('button', { class: 'segment', 'aria-pressed': type === o[0] ? 'true' : 'false', texte: o[1], onclick: function () { type = o[0]; dessinerType(); } }));
        });
        explic.textContent = type === 'perso' ? 'Famille, amis, équipe : pas de mention STOP.' : 'Démarchage : la mention STOP est ajoutée et les désinscrits sont écartés.';
      }
      dessinerType();
      corps.appendChild(groupe); corps.appendChild(explic);
      corps.appendChild(el('h3', { texte: 'Contacts' }));
      var zone = el('div');
      var enr = UI.bouton('Enregistrer', 'principal grandit', function () {
        var nom = nomChamp.value.trim();
        if (!nom) { UI.info('Nom manquant', 'Donnez un nom à la liste.'); return; }
        var membres = st.horsRep.concat(membresDepuisChoix(st));
        if (!membres.length) { UI.info('Liste vide', 'Cochez au moins un contact.'); return; }
        var r = P.sauverListe(JSON.stringify({ id: existante ? existante.id : -1, nom: nom, type: type, membres: membres }));
        if (r === '-1') { UI.info('Échec', 'La liste n\'a pas pu être enregistrée.'); return; }
        feuille.fermer(); App.chargerListes(); if (apres) apres();
        UI.toast('Liste « ' + nom + ' » enregistrée (' + pluriel(membres.length, 'numéro', 'numéros') + ').');
      });
      st.surChangement = function () { enr.textContent = 'Enregistrer (' + compterChoisis(st.choisis) + ')'; };
      corps.appendChild(zone);
      selecteur(zone, corps, st);
      if (st.horsRep.length) corps.appendChild(el('p', { class: 'doux petit', texte: pluriel(st.horsRep.length, 'contact de la liste n\'est plus', 'contacts de la liste ne sont plus') + ' dans le répertoire : ' + (st.horsRep.length > 1 ? 'ils sont conservés.' : 'il est conservé.') }));
      var rangPied = el('div', { class: 'rang' }, [enr]);
      rangPied.appendChild(UI.bouton('+ Contact', '', function () { contactManuel(function () { App.chargerContacts(); feuille.fermer(); editerListe(existante ? existante.id : null, apres); UI.toast('Contact ajouté : retrouvez-le dans la liste.'); }); }));
      if (existante) rangPied.appendChild(UI.bouton('Supprimer', 'danger', function () {
        UI.confirmer('Supprimer la liste ?', '« ' + existante.nom + ' » sera supprimée. Vos contacts du téléphone ne sont pas touchés.', 'Supprimer', function () {
          P.supprimerListe(existante.id);
          E.brouillon.listes = E.brouillon.listes.filter(function (x) { return String(x) !== String(existante.id); });
          App.sauverBrouillon(); feuille.fermer(); App.chargerListes(); if (apres) apres();
        }, true);
      }));
      pied.appendChild(rangPied);
    });
  }

  // ------------------------------------------------------------ ajout d'un contact à la main (stocké avec les importés)
  function contactManuel(apres) {
    var prenom = el('input', { type: 'text', autocomplete: 'off' }), famille = el('input', { type: 'text', autocomplete: 'off' });
    var tel = el('input', { type: 'tel', placeholder: '06 12 34 56 78', autocomplete: 'off' }), mail = el('input', { type: 'text', placeholder: 'facultatif', autocomplete: 'off' });
    UI.feuille('Nouveau contact', function (corps, pied, f) {
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Le contact est gardé dans l\'appli (pas dans votre répertoire).' }));
      corps.appendChild(el('label', { class: 'champ' }, ['Prénom', prenom]));
      corps.appendChild(el('label', { class: 'champ' }, ['Nom', famille]));
      corps.appendChild(el('label', { class: 'champ' }, ['Téléphone mobile', tel]));
      corps.appendChild(el('label', { class: 'champ' }, ['E-mail', mail]));
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Ajouter', 'principal grandit', function () {
        var n = L.normaliser(tel.value, App.PAYS), pr = prenom.value.trim(), fa = famille.value.trim(), em = mail.value.trim();
        if (!pr && !fa) { UI.info('Nom manquant', 'Indiquez au moins un prénom ou un nom.'); return; }
        if (!(n.valide) && !em) { UI.info('Numéro à corriger', n.raison || 'Indiquez un mobile ou un e-mail.'); return; }
        var imp = App.importes();
        imp.contacts.push({ id: 'man-' + Date.now().toString(36), nom: (pr + ' ' + fa).trim(), prenom: pr, famille: fa, surnom: '', numeros: n.valide ? [{ n: n.n, mobile: !n.fixe }] : [],
          emails: em ? [em] : [], libelles: [], anniv: '', champs: {}, source: 'import' });
        App.sauverImportes(imp); f.fermer(); if (apres) apres();
      })]));
    });
  }

  // ------------------------------------------------------------ import d'un fichier CSV
  function lireFichier(fichier, retour) {
    var r = new FileReader();
    r.onload = function () {
      var t = String(r.result || '');
      if (t.indexOf('\uFFFD') >= 0) { var r2 = new FileReader(); r2.onload = function () { retour(String(r2.result || '')); }; r2.readAsText(fichier, 'windows-1252'); }
      else retour(t);
    };
    r.onerror = function () { retour(null); };
    r.readAsText(fichier, 'utf-8');
  }
  function importerFichier(apres) {
    var inp = el('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain,application/vnd.ms-excel', style: 'position:fixed;left:-999px' });
    inp.addEventListener('change', function () {
      var fichier = inp.files && inp.files[0];
      if (inp.parentNode) inp.parentNode.removeChild(inp);
      if (!fichier) return;
      lireFichier(fichier, function (txt) { if (txt === null) { UI.info('Lecture impossible', 'Le fichier n\'a pas pu être lu.'); return; } apercuImport(txt, fichier.name, apres); });
    });
    document.body.appendChild(inp); inp.click();
  }
  function apercuImport(txt, nomFichier, apres) {
    var rows = L.parseCsv(txt), r = L.importerContacts(rows, App.PAYS);
    if (!r.contacts.length) { UI.info('Rien à importer', 'Aucun contact avec un numéro de mobile ou un e-mail n\'a été trouvé. Le fichier doit avoir une ligne d\'en-têtes (Prénom, Nom, Téléphone…) ; l\'export « CSV Google » convient.'); return; }
    UI.feuille('Importer ' + (nomFichier || 'un fichier'), function (corps, pied, f) {
      corps.appendChild(el('div', { class: 'kpis' }, [UI.kpi('Contacts', String(r.contacts.length)), UI.kpi('Libellés', String(r.libelles.length)), UI.kpi('Ignorés', String(r.ignores), '', 'sans numéro ni e-mail')]));
      var col = r.colonnes;
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Reconnu : ' + pluriel(col.telephones, 'colonne téléphone', 'colonnes téléphone') + (col.libelles ? ', libellés' : '') + (col.anniversaires ? ', anniversaires' : '') +
        (col.champs ? ', ' + pluriel(col.champs, 'champ personnalisé', 'champs personnalisés') : '') + '.' }));
      if (r.libelles.length) corps.appendChild(el('div', { class: 'chips fixe' }, r.libelles.slice(0, 20).map(function (l) { return el('span', { class: 'puce neutre', texte: l.nom + ' (' + l.n + ')' }); })));
      corps.appendChild(el('h3', { texte: 'Aperçu' }));
      var cadre = el('div', { class: 'carte' });
      r.contacts.slice(0, 6).forEach(function (c) {
        cadre.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: c.nom }),
          el('div', { class: 'sous', texte: (c.numeros.length ? c.numeros.map(function (x) { return L.joli(x.n); }).join(' · ') : c.emails[0]) })])]));
      });
      corps.appendChild(cadre);
      if (r.contacts.length > 6) corps.appendChild(el('p', { class: 'doux petit', texte: '… et ' + (r.contacts.length - 6) + ' autres.' }));
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Importer ' + pluriel(r.contacts.length, 'contact', 'contacts'), 'principal grandit', function () {
        var imp = App.importes(), connus = {}, stamp = Date.now().toString(36), ajoutes = 0;
        imp.contacts.forEach(function (c) { c.numeros.forEach(function (x) { connus[x.n] = true; }); });
        r.contacts.forEach(function (c, i) {
          if (c.numeros.length && c.numeros.every(function (x) { return connus[x.n]; })) return;
          c.id = 'imp-' + stamp + '-' + i; ajoutes++; imp.contacts.push(c);
        });
        var parId = {}; (imp.libelles || []).forEach(function (l) { parId[l.id] = l; });
        r.libelles.forEach(function (l) { if (!parId[l.id]) { parId[l.id] = { id: l.id, nom: l.nom, n: 0 }; } });
        imp.libelles = Object.keys(parId).map(function (k) { return parId[k]; });
        App.sauverImportes(imp); App.chargerContacts(); f.fermer();
        UI.toast(pluriel(ajoutes, 'contact importé', 'contacts importés') + (ajoutes < r.contacts.length ? ' (' + (r.contacts.length - ajoutes) + ' déjà présents)' : '') + '.');
        if (apres) apres();
      })]));
    });
  }
  function gererImport(apres) {
    var imp = App.importes();
    UI.feuille('Contacts importés', function (corps, pied, f) {
      if (!imp.contacts.length) { corps.appendChild(UI.vide('📥', 'Rien d\'importé', 'Importez un fichier CSV (Google Contacts, Excel enregistré en CSV) depuis le menu ⋮.')); return; }
      corps.appendChild(el('p', { texte: pluriel(imp.contacts.length, 'contact importé', 'contacts importés') + ' · ' + pluriel((imp.libelles || []).length, 'libellé', 'libellés') + '.' }));
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Ces contacts sont gardés dans l\'appli seulement. Les listes déjà créées les conservent même si vous les retirez ici.' }));
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Tout retirer de l\'appli', 'danger grandit', function () {
        UI.confirmer('Retirer les contacts importés ?', 'Les listes déjà enregistrées ne changent pas. Votre répertoire n\'est pas touché.', 'Retirer', function () {
          App.sauverImportes({ contacts: [], libelles: [] }); App.chargerContacts(); f.fermer(); if (apres) apres();
        }, true);
      })]));
    });
  }

  App.modules.Contacts = { selecteur: selecteur, editerListe: editerListe, editerContact: editerContact, importerFichier: importerFichier, gererImport: gererImport, contactManuel: contactManuel,
    membresDepuisChoix: membresDepuisChoix, cocherContact: cocherContact, annivVersTexte: annivVersTexte, texteVersAnniv: texteVersAnniv, cibles: cibles };
})(window);
