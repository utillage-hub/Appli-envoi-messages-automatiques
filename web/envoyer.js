/* Écran « Envoyer » : à qui, quel message, par quel canal, quand, puis vérification et lancement. Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L, E = App.E, P = App.P;
  var el = UI.el, vider = UI.vider, pluriel = UI.pluriel, j = UI.j;

  var CANAUX = [
    { id: 'sms', nom: 'SMS', ico: '💬', texte: 'Envoi automatique : un SMS par contact, sans rien toucher.' },
    { id: 'whatsapp', nom: 'WhatsApp', ico: '📱', texte: 'Assisté : WhatsApp s\'ouvre avec le message prêt, il reste à toucher Envoyer. (L\'automatisation de WhatsApp est interdite par ses conditions.)' },
    { id: 'email', nom: 'E-mail', ico: '✉️', texte: 'Assisté : votre appli de messagerie s\'ouvre avec le message prêt, un contact après l\'autre.' },
    { id: 'partage', nom: 'Partager', ico: '🔗', texte: 'Telegram, Signal ou toute autre appli : le menu de partage s\'ouvre avec le texte, vous choisissez la personne.' }
  ];
  var RAPPELS = [[0, 'Pas de rappel'], [5, '5 minutes avant'], [15, '15 minutes avant'], [30, '30 minutes avant'], [60, '1 heure avant'], [1440, 'La veille']];

  function canalDe(id) { return CANAUX.filter(function (c) { return c.id === id; })[0] || CANAUX[0]; }
  function nomListe(id) { return id === 'direct' ? 'Destinataires choisis' : App.nomListe(id); }

  /** Crée la campagne (et la programme ou la lance). Utilisé aussi par l'agenda. */
  function creerEtLancer(o) {
    var b = E.brouillon;
    var charge = { titre: o.titre, sim: b.sim, delai: b.delai, canal: o.canal || 'sms', quand: o.quand || 0, rappelMin: o.rappelMin || 0, evenement: o.evenement || '', envois: o.envois };
    var id = Number(P.creerCampagne(JSON.stringify(charge)));
    if (!(id > 0)) { UI.info('Échec', 'La campagne n\'a pas pu être créée.'); return null; }
    if (charge.quand > Date.now() + 30000) {
      var r = j(P.programmer(id, charge.quand, charge.rappelMin), { ok: false });
      if (!r.ok) { UI.info('Programmation impossible', 'Android a refusé de programmer l\'alarme. L\'envoi est gardé dans l\'agenda : ouvrez l\'appli à l\'heure prévue pour le lancer.'); }
      else if (r.exacte === false) UI.info('Heure approximative', 'Android n\'autorise pas les alarmes exactes pour cette appli : l\'envoi peut démarrer avec quelques minutes de retard. Laissez le téléphone allumé.');
      App.chargerCampagnes();
      UI.toast('Envoi programmé : ' + UI.quand(charge.quand) + '.', 'Voir l\'agenda', function () { App.aller('agenda'); });
      return id;
    }
    if (charge.canal !== 'sms') { App.modules.Suivi.assiste(id); return id; }
    var r2 = j(P.lancer(id), { ok: false });
    if (!r2.ok) {
      UI.info('Envoi non lancé', r2.raison === 'permission' ? 'L\'autorisation SMS manque.' : (r2.raison === 'occupe' ? 'Un autre envoi est déjà en cours.' : 'Android a refusé de démarrer le service d\'envoi.'));
      return id;
    }
    App.modules.Suivi.ouvrir(id);
    return id;
  }

  function vue(z) {
    var b = E.brouillon, M = App.modules.Modeles;
    var canal = canalDe(b.canal), regl = App.regl();
    var lignes = [], aEnvoyer = [], morceaux = 0;

    // ------------------------------------------------------------ 1. À qui
    z.appendChild(el('h2', { texte: '1. À qui ?' }));
    var cartes = el('div', { class: 'carte' });
    if (b.contactsDirects.length) {
      cartes.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: pluriel(b.contactsDirects.length, 'destinataire choisi', 'destinataires choisis') }),
        el('div', { class: 'sous', texte: b.contactsDirects.map(function (m) { return m.nom; }).slice(0, 3).join(', ') + (b.contactsDirects.length > 3 ? '…' : '') })]),
        UI.bouton('Retirer', '', function () { b.contactsDirects = []; App.sauverBrouillon(); App.vue(); })]));
    }
    E.listes.forEach(function (l) {
      var coche = UI.coche('Envoyer à ' + l.nom, b.listes.map(String).indexOf(String(l.id)) >= 0, function (oui) {
        b.listes = b.listes.map(String).filter(function (x) { return x !== String(l.id); });
        if (oui) b.listes.push(String(l.id));
        App.sauverBrouillon(); App.vue();
      });
      cartes.appendChild(el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]),
        el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: l.nom }), el('div', { class: 'sous', texte: pluriel(l.n, 'numéro', 'numéros') + (l.type === 'commercial' ? ' · commerciale (mention STOP)' : '') })])]));
    });
    if (!E.listes.length && !b.contactsDirects.length) cartes.appendChild(UI.vide('👥', 'Pas encore de liste', 'Créez une liste de contacts, ou importez un fichier.',
      [UI.bouton('Créer une liste', 'principal', function () { App.aller('listes'); })]));
    z.appendChild(cartes);
    if (E.listes.length) z.appendChild(el('div', { class: 'rang' }, [UI.bouton('+ Nouvelle liste', '', function () { App.modules.Contacts.editerListe(null, function () { App.vue(); }); })]));

    // ------------------------------------------------------------ 2. Message
    z.appendChild(el('h2', { texte: '2. Quel message ?' }));
    var nomModele = '';
    if (b.modele) { var tm = App.M.tous(M.etat(), { avecMasques: true }).filter(function (x) { return x.cle === b.modele; })[0]; if (tm) nomModele = tm.nom; }
    z.appendChild(el('div', { class: 'rang' }, [UI.bouton('📚 Choisir dans la bibliothèque', '', function () {
      M.choisir(function (m) { b.defaut = m.texte; b.modele = m.cle; App.sauverBrouillon(); App.vue(); });
    }), nomModele ? el('span', { class: 'puce neutre', texte: nomModele }) : null]));
    var ta = el('textarea', { 'aria-label': 'Texte du message', placeholder: 'Écrivez le message, ou choisissez un modèle', rows: '5' });
    ta.value = b.defaut;
    var compteur = el('p', { class: 'compteur', role: 'status', 'aria-live': 'polite' }), avert = el('div');
    var champsZone = el('div');
    function majCompteur() {
      var ex = M.exemple(ta.value), c = L.compter(ex);
      compteur.textContent = M.compteurTexte(ex) + (canal.id === 'sms' ? '' : ' (compté comme un SMS, utile surtout pour l\'ordre de grandeur)');
      vider(avert);
      if (canal.id === 'sms' && c.encodage === 'UCS2') {
        var liste = c.nonGsm.map(function (x) { return x === '\n' ? '↵' : x; }).join(' ');
        avert.appendChild(el('div', { class: 'carte attention' }, [el('strong', { texte: '⚠ Ce texte passe en 70 caractères par SMS' }),
          el('p', { class: 'petit', texte: 'À cause de : ' + liste + ' (accents comme ê ou ç, apostrophe courbe, emoji…). Chaque SMS contient alors moins de texte, il en faut plus.' }),
          el('div', { class: 'rang' }, [UI.bouton('Simplifier la typographie', '', function () { ta.value = L.simplifier(ta.value, false); changer(); }),
            UI.bouton('Retirer aussi ê, ç, â…', '', function () { ta.value = L.simplifier(ta.value, true); changer(); })])]));
      }
    }
    function dessinerChamps() {
      vider(champsZone);
      var textes = [b.defaut]; Object.keys(b.parListe).forEach(function (k) { textes.push(b.parListe[k]); });
      var noms = [], vus = {};
      textes.forEach(function (t) { L.champsLibres(t).forEach(function (n) { if (!vus[L.cle(n)]) { vus[L.cle(n)] = 1; noms.push(n); } }); });
      if (!noms.length) return;
      champsZone.appendChild(el('h3', { texte: 'À remplir pour cet envoi' }));
      champsZone.appendChild(el('p', { class: 'doux petit', texte: 'Valeur commune à tous. Un contact qui a sa propre valeur (champ personnalisé) garde la sienne.' }));
      noms.forEach(function (n) {
        var inp = el('input', { type: 'text', 'aria-label': n, autocomplete: 'off', placeholder: n === 'Date' ? 'ex. lundi 12 janvier' : (n === 'Heure' ? 'ex. 14 h 30' : '') });
        inp.value = b.commun[n] || '';
        inp.addEventListener('input', function () { b.commun[n] = inp.value; App.sauverBrouillon(); });
        inp.addEventListener('change', function () { App.vue(); });
        champsZone.appendChild(el('label', { class: 'champ' }, ['{' + n + '}', inp]));
      });
    }
    function changer() { b.defaut = ta.value; b.modele = b.modele; App.sauverBrouillon(); majCompteur(); }
    ta.addEventListener('input', changer);
    ta.addEventListener('change', function () { dessinerChamps(); });
    z.appendChild(ta);
    z.appendChild(M.puces(ta, function () { changer(); dessinerChamps(); }));
    z.appendChild(compteur); z.appendChild(avert); z.appendChild(champsZone);
    majCompteur(); dessinerChamps();
    if (canal.id === 'email') {
      var objet = el('input', { type: 'text', autocomplete: 'off', placeholder: 'Objet de l\'e-mail' }); objet.value = b.objet || nomModele || '';
      objet.addEventListener('input', function () { b.objet = objet.value; App.sauverBrouillon(); });
      z.appendChild(el('label', { class: 'champ' }, ['Objet de l\'e-mail', objet]));
    }
    // pièce jointe : annoncée, pas encore disponible
    z.appendChild(el('div', { class: 'carte discret' }, [el('div', { class: 'rang nowrap' }, [el('span', { 'aria-hidden': 'true', texte: '📎' }), el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: 'Pièce jointe' }),
      el('div', { class: 'sous', texte: 'Bientôt : image ou document pour WhatsApp, e-mail et le partage. Les SMS n\'acceptent que du texte.' })]), UI.puce('neutre', '…', 'Bientôt')])]));

    // texte par liste
    var sel = b.listes.map(String);
    if (sel.length) {
      var det = el('details', { class: 'plie' }, [el('summary', { texte: 'Un texte différent pour certaines listes (tu / vous…)' })]);
      sel.forEach(function (id) {
        var nom = nomListe(id); if (!nom) return;
        var autre = b.parListe[id] !== undefined;
        var zone = el('div');
        var coche = UI.coche('Texte propre à ' + nom, autre, function (oui) {
          if (oui) b.parListe[id] = b.parListe[id] !== undefined ? b.parListe[id] : b.defaut; else delete b.parListe[id];
          App.sauverBrouillon(); App.vue();
        });
        det.appendChild(el('div', { class: 'carte' }, [el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Texte propre à « ' + nom + ' »' })])]), zone]));
        if (autre) {
          var t2 = el('textarea', { 'aria-label': 'Texte pour ' + nom, rows: '4' }); t2.value = b.parListe[id];
          var c2 = el('p', { class: 'compteur' });
          var m2 = function () { c2.textContent = M.compteurTexte(M.exemple(t2.value)); };
          t2.addEventListener('input', function () { b.parListe[id] = t2.value; App.sauverBrouillon(); m2(); });
          t2.addEventListener('change', function () { dessinerChamps(); });
          zone.appendChild(t2); zone.appendChild(c2); m2();
        }
      });
      if (det.children.length > 1) { if (Object.keys(b.parListe).length) det.setAttribute('open', ''); z.appendChild(det); }
    }

    // ------------------------------------------------------------ 3. Canal et moment
    z.appendChild(el('h2', { texte: '3. Comment et quand ?' }));
    var groupe = el('div', { class: 'choix-type', role: 'radiogroup', 'aria-label': 'Canal d\'envoi' });
    CANAUX.forEach(function (c) {
      var r = el('input', { type: 'radio', name: 'canal', value: c.id, class: 'coche', 'aria-label': c.nom }); r.checked = b.canal === c.id;
      r.addEventListener('change', function () { b.canal = c.id; App.sauverBrouillon(); App.vue(); });
      groupe.appendChild(el('label', { class: 'carte-choix' + (b.canal === c.id ? ' actif' : '') }, [r, el('span', { class: 'ico-choix', 'aria-hidden': 'true', texte: c.ico }),
        el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: c.nom }), el('div', { class: 'sous', texte: c.texte })])]));
    });
    z.appendChild(groupe);

    var quandSel = el('div', { class: 'segments', role: 'group', 'aria-label': 'Moment de l\'envoi' });
    [['maintenant', 'Maintenant'], ['programmer', 'Programmer']].forEach(function (o) {
      quandSel.appendChild(el('button', { class: 'segment', 'aria-pressed': b.quand === o[0] ? 'true' : 'false', texte: o[1],
        onclick: function () { b.quand = o[0]; if (o[0] === 'programmer' && !(b.date > Date.now())) b.date = UI.creneauProche(); App.sauverBrouillon(); App.vue(); } }));
    });
    z.appendChild(el('h3', { texte: 'Moment de l\'envoi' })); z.appendChild(quandSel);
    if (b.quand === 'programmer') {
      var champDate = el('input', { type: 'datetime-local', 'aria-label': 'Date et heure d\'envoi' }); champDate.value = UI.versChampDate(b.date || UI.creneauProche());
      champDate.addEventListener('change', function () { var ms = UI.depuisChampDate(champDate.value); if (ms) { b.date = ms; App.sauverBrouillon(); App.vue(); } });
      z.appendChild(el('label', { class: 'champ' }, ['Date et heure', champDate]));
      var rap = el('select', { 'aria-label': 'Rappel avant l\'envoi' });
      RAPPELS.forEach(function (r) { rap.appendChild(el('option', { value: r[0], texte: r[1] })); }); rap.value = String(b.rappelMin || 0);
      rap.addEventListener('change', function () { b.rappelMin = Number(rap.value); App.sauverBrouillon(); });
      z.appendChild(el('label', { class: 'champ' }, ['Me prévenir avant l\'envoi (fenêtre d\'annulation)', rap]));
      z.appendChild(el('p', { class: 'doux petit', texte: canal.id === 'sms'
        ? 'Les SMS partent à l\'heure choisie, appli fermée. Le téléphone doit être allumé, avec du réseau. Un envoi programmé se retrouve et s\'annule dans l\'onglet Agenda.'
        : 'Pour ce canal, l\'appli ne peut pas envoyer seule : un rappel s\'affichera à l\'heure choisie, et vous lancerez l\'envoi assisté d\'un geste.' }));
      if (b.date && b.date < Date.now() + 60000) z.appendChild(el('p', { class: 'petit', style: 'color: var(--erreur)', texte: '⚠ Cette heure est déjà passée ou trop proche : choisissez une heure future.' }));
    }
    if (canal.id === 'sms') {
      var delai = el('select', { 'aria-label': 'Cadence' });
      [[2, 'Rapide : 2 s par SMS'], [4, 'Normal : 4 s (conseillé)'], [6, 'Prudent : 6 s'], [10, 'Très prudent : 10 s']].forEach(function (o) { delai.appendChild(el('option', { value: o[0], texte: o[1] })); });
      delai.value = String(b.delai);
      delai.addEventListener('change', function () { b.delai = Number(delai.value); App.sauverBrouillon(); App.vue(); });
      z.appendChild(el('label', { class: 'champ' }, ['Cadence d\'envoi', delai]));
      z.appendChild(el('p', { class: 'doux petit', texte: 'Android demande une confirmation au-delà d\'un certain nombre de SMS par minute (30 en général). Une cadence prudente évite cette fenêtre.' }));
      if (E.sims.length > 1) {
        var sim = el('select', { 'aria-label': 'Carte SIM' });
        sim.appendChild(el('option', { value: '-1', texte: 'Carte par défaut' }));
        E.sims.forEach(function (s) { sim.appendChild(el('option', { value: s.id, texte: s.nom })); });
        sim.value = String(b.sim);
        sim.addEventListener('change', function () { b.sim = Number(sim.value); App.sauverBrouillon(); });
        z.appendChild(el('label', { class: 'champ' }, ['Carte SIM', sim]));
      }
    }

    // ------------------------------------------------------------ 4. Vérifier
    z.appendChild(el('h2', { texte: '4. Vérifier et lancer' }));
    var brutes = App.contactsDuBrouillon();
    if (!brutes.length || !b.defaut.trim()) {
      z.appendChild(el('p', { class: 'doux', texte: !brutes.length ? 'Choisissez au moins une liste pour voir l\'aperçu.' : 'Écrivez ou choisissez un message pour voir l\'aperçu.' }));
      return;
    }
    lignes = L.preparer(brutes, App.optionsPreparation(b), App.PAYS);
    lignes.forEach(function (l) { l.exclu = !!b.exclus[l.numero + '|' + l.id]; });
    aEnvoyer = lignes.filter(function (l) { return L.envoyable(l) && !l.exclu; });
    morceaux = canal.id === 'sms' ? L.totalMorceaux(lignes) : aEnvoyer.length;
    var duree = morceaux * b.delai;

    z.appendChild(el('div', { class: 'kpis' }, [UI.kpi('Destinataires', String(aEnvoyer.length)), UI.kpi(canal.id === 'sms' ? 'SMS au total' : 'Messages', String(morceaux)),
      UI.kpi(canal.id === 'sms' ? 'Durée' : 'Canal', canal.id === 'sms' ? L.formatDuree(duree) : canal.nom)]));
    var problemes = lignes.filter(function (l) { return !L.envoyable(l); }).length;
    if (problemes) z.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ ' + pluriel(problemes, 'contact ne sera pas envoyé', 'contacts ne seront pas envoyés') + ' (numéro invalide, fixe, doublon, désinscrit ou texte vide) : détail ci-dessous.' }));
    if (canal.id === 'sms' && aEnvoyer.some(function (l) { return l.compte.morceaux > 3; })) z.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ Certains messages dépassent 3 SMS : pensez au coût de votre forfait.' }));
    if (lignes.some(function (l) { return l.commercial; })) z.appendChild(el('p', { class: 'petit doux', texte: 'ℹ Liste commerciale : « ' + regl.mentionStop + ' » est ajoutée à chaque message, les désinscrits sont écartés.' }));

    if (canal.id === 'sms') {
      z.appendChild(el('h3', { texte: 'M\'envoyer un essai' }));
      var champEssai = el('input', { type: 'tel', placeholder: 'Votre numéro (06 12 34 56 78)', 'aria-label': 'Votre numéro pour l\'essai', autocomplete: 'off' }); champEssai.value = b.essai || '';
      champEssai.addEventListener('input', function () { b.essai = champEssai.value; App.sauverBrouillon(); });
      z.appendChild(champEssai);
      z.appendChild(el('div', { class: 'rang' }, [UI.bouton('Envoyer l\'essai', '', function () {
        var n = L.normaliser(champEssai.value, App.PAYS);
        if (!n.valide || n.fixe) { UI.info('Numéro à corriger', n.raison || 'Saisissez votre numéro de mobile.'); return; }
        var modele = aEnvoyer.length ? aEnvoyer[0].texte : L.appliquer(b.defaut, { prenom: 'Essai', famille: '', surnom: '', nom: 'Essai' }, b.commun).texte;
        creerEtLancer({ titre: 'Essai', canal: 'sms', envois: [{ nom: 'Moi (essai)', numero: n.n, texte: modele, liste: '' }] });
      })]));
      z.appendChild(el('p', { class: 'doux petit', texte: 'Reçoit le texte du premier contact : vérifiez l\'accentuation et la longueur.' }));
    }

    z.appendChild(el('h3', { texte: 'Aperçu contact par contact' }));
    var carte = el('div', { class: 'carte' }), affiches = 0;
    var suite = UI.bouton('Afficher la suite', 'plein', function () { rendre(); });
    function rendre() {
      var fin = Math.min(lignes.length, affiches + 40), i;
      for (i = affiches; i < fin; i++) carte.appendChild(ligneApercu(lignes[i]));
      affiches = fin; suite.hidden = affiches >= lignes.length;
      suite.textContent = 'Afficher la suite (' + (lignes.length - affiches) + ' restants)';
    }
    function ligneApercu(l) {
      var ok = L.envoyable(l), cle = l.numero + '|' + l.id;
      var coche = UI.coche('Envoyer à ' + l.nom, ok && !l.exclu, function (oui) { if (oui) delete b.exclus[cle]; else b.exclus[cle] = true; App.sauverBrouillon(); App.vue(); });
      coche.disabled = !ok;
      var etat = !ok ? UI.puce('erreur', '✖', l.avertissement || 'Texte vide') : (l.exclu ? UI.puce('neutre', '–', 'Exclu') : null);
      var infos = [el('div', { class: 'nom', texte: l.nom }), el('div', { class: 'sous', texte: (l.numero ? (canal.id === 'email' ? l.numero : L.joli(l.numero)) : '(pas de destinataire)') + (l.liste && l.liste !== 'direct' ? ' · ' + nomListe(l.liste) : '') })];
      if (etat) infos.push(etat);
      if (l.manque) infos.push(el('div', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ Une variable est vide (prénom ou champ manquant)' }));
      infos.push(el('div', { class: 'apercu-texte', texte: l.texte || '(vide)' }));
      if (canal.id === 'sms') infos.push(el('div', { class: 'sous', texte: pluriel(Math.max(l.compte.morceaux, 0), 'SMS', 'SMS') }));
      return el('label', { class: 'ligne haut' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, infos)]);
    }
    rendre();
    z.appendChild(carte); z.appendChild(el('div', { class: 'rang' }, [suite]));

    var programme = b.quand === 'programmer';
    var horsDelai = programme && !(b.date > Date.now() + 60000);
    var libelle = !aEnvoyer.length ? 'Rien à envoyer' : (programme ? 'Programmer pour ' + UI.quand(b.date) : (canal.id === 'sms' ? 'Envoyer à ' + pluriel(aEnvoyer.length, 'contact', 'contacts') + ' (' + morceaux + ' SMS)' : 'Commencer l\'envoi assisté (' + aEnvoyer.length + ')'));
    var go = UI.bouton(libelle, 'principal plein', function () {
      var quand = programme ? b.date : 0;
      var texte = programme
        ? pluriel(aEnvoyer.length, 'contact recevra', 'contacts recevront') + ' le message ' + UI.quand(b.date) + (canal.id === 'sms' ? ' (' + morceaux + ' SMS).' : ', avec un rappel pour lancer l\'envoi.')
        : pluriel(aEnvoyer.length, 'contact va recevoir', 'contacts vont recevoir') + ' le message' + (canal.id === 'sms' ? ', soit ' + morceaux + ' SMS (environ ' + L.formatDuree(duree) + '). Les SMS partis ne peuvent pas être rappelés.' : ', un par un, depuis l\'appli choisie.');
      UI.confirmer(programme ? 'Programmer l\'envoi ?' : 'Lancer l\'envoi ?', texte, programme ? 'Programmer' : (canal.id === 'sms' ? 'Envoyer' : 'Commencer'), function () {
        var envois = aEnvoyer.map(function (l) { return { nom: l.nom, numero: l.numero, texte: l.texte, liste: nomListe(l.liste), objet: b.objet || nomModele || '' }; });
        var titre = (nomModele || 'Envoi') + ' · ' + UI.dateCourte(new Date());
        var id = creerEtLancer({ titre: titre, canal: canal.id, quand: quand, rappelMin: programme ? b.rappelMin : 0, envois: envois, evenement: b.modele });
        if (id && programme) { b.quand = 'maintenant'; b.date = 0; App.sauverBrouillon(); }
      });
    }, { disabled: !aEnvoyer.length || horsDelai || (canal.id === 'sms' && E.perm.sms === false) });
    z.appendChild(el('div', { style: 'margin-top:14px' }, [go]));
    if (canal.id === 'sms' && E.perm.sms === false) z.appendChild(el('p', { class: 'petit', style: 'color: var(--erreur)', texte: 'L\'autorisation SMS manque : voir le bandeau en haut.' }));
  }

  App.modules.Envoyer = { vue: vue, creerEtLancer: creerEtLancer, CANAUX: CANAUX };
})(window);
