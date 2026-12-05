/* Écran de l'appli « Envoi de messages » : onglets, en-tête, menu ⋮, listes, réglages, sauvegarde.
   Écrit pour d'anciens navigateurs (Chrome 78). Les autres écrans sont dans les modules chargés avant ce fichier. */
(function () {
  'use strict';
  var App = window.App, UI = App.UI, L = App.L, E = App.E, P = App.P;
  var el = UI.el, vider = UI.vider, $ = UI.$, pluriel = UI.pluriel, j = UI.j;
  var nettoyages = [];

  // ------------------------------------------------------------ onglets
  var ONGLETS = [
    { id: 'listes', nom: 'Listes', ico: '👥' },
    { id: 'modeles', nom: 'Modèles', ico: '📚' },
    { id: 'envoyer', nom: 'Envoyer', ico: '🚀' },
    { id: 'agenda', nom: 'Agenda', ico: '🗓️' },
    { id: 'suivi', nom: 'Suivi', ico: '📋' }
  ];
  function ordreOnglets() {
    var ordre = UI.reglageJson('ordre-onglets', []), res = [];
    ordre.forEach(function (id) { ONGLETS.forEach(function (o) { if (o.id === id && res.indexOf(o) < 0) res.push(o); }); });
    ONGLETS.forEach(function (o) { if (res.indexOf(o) < 0) res.push(o); });
    return res;
  }
  function dessinerOnglets() {
    var nav = vider($('onglets'));
    ordreOnglets().forEach(function (o) {
      nav.appendChild(el('button', { class: 'onglet', 'data-id': o.id, 'aria-current': E.onglet === o.id ? 'page' : null,
        onclick: function (e) { if (!UI.clicBloque(e.target)) App.aller(o.id); } }, [el('span', { class: 'ico', 'aria-hidden': 'true', texte: o.ico }), o.nom]));
    });
  }
  App.aller = function (id) { E.onglet = id; dessinerOnglets(); App.vue(); $('vue').scrollTop = 0; };

  // ------------------------------------------------------------ autorisations
  window.auPermissions = function () { App.majPermissions(); if (E.perm.contacts) { App.chargerContacts(); App.chargerSims(); } alertes(); App.vue(); };
  window.auRetourAppli = function () { App.majPermissions(); alertes(); if (App.modules.Agenda) App.modules.Agenda.verifierRappels(); };
  window.auRetour = function () { if (UI.retour()) return true; if (E.onglet !== 'listes') { App.aller('listes'); return true; } return false; };

  function alertes() {
    var z = vider($('alertes')), p = E.perm;
    if (p.telephonie === false) z.appendChild(el('div', { class: 'bandeau' }, [el('strong', { texte: 'Pas de téléphonie sur cet appareil' }), el('p', { class: 'petit', texte: 'Cet appareil ne peut pas envoyer de SMS. Les listes restent utilisables.' })]));
    if (!p.contacts || !p.sms) {
      var b = el('div', { class: 'bandeau', role: 'alert' }, [el('strong', { texte: 'Autorisations nécessaires' }),
        el('p', { class: 'petit', texte: (!p.contacts ? 'Lire le répertoire (contacts et libellés) pour composer les listes. ' : '') + (!p.sms ? 'Envoyer des SMS à votre place, un par contact.' : '') }),
        el('div', { class: 'rang' }, [UI.bouton('Autoriser', 'principal', function () { E.aDemande = true; P.demander(); })])]);
      if (E.aDemande && !p.sms) {
        b.appendChild(el('p', { class: 'petit', texte: 'Si « SMS » reste grisé (Android 15 et plus, appli installée depuis un fichier) : ouvrez la fiche de l\'appli, menu ⋮ en haut à droite, « Autoriser les paramètres restreints », puis Autorisations › SMS.' }));
        b.appendChild(el('div', { class: 'rang' }, [UI.bouton('Ouvrir la fiche de l\'appli', '', function () { P.ouvrirReglages(); })]));
      }
      z.appendChild(b);
    }
  }

  // ------------------------------------------------------------ onglet Listes
  function vueListes(z) {
    var nbImp = App.importes().contacts.length;
    if (!E.listes.length) {
      z.appendChild(el('div', { class: 'accueil' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '✉️' }), el('h2', { texte: 'Un message, tous vos contacts' }),
        el('p', { class: 'doux', texte: 'Écrivez une fois, l\'appli envoie un message par personne : SMS automatiques, WhatsApp et e-mail en mode assisté.' })]));
      var etapes = el('div', { class: 'carte' });
      [['1', 'Composez une liste', 'Cochez des contacts du répertoire, filtrés par libellé (famille, amis…), ou importez un fichier.'],
        ['2', 'Choisissez un message', 'Une bibliothèque de textes prêts pour Noël, la nouvelle année, un rendez-vous, une promo…'],
        ['3', 'Envoyez ou programmez', 'Tout de suite, ou à l\'heure voulue même téléphone en poche.']].forEach(function (e) {
        etapes.appendChild(el('div', { class: 'ligne haut' }, [el('span', { class: 'etape', 'aria-hidden': 'true', texte: e[0] }), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: e[1] }), el('div', { class: 'sous', texte: e[2] })])]));
      });
      z.appendChild(etapes);
      z.appendChild(el('div', { class: 'rang' }, [UI.bouton('+ Créer ma première liste', 'principal grandit', function () { nouvelleListe(); }),
        UI.bouton('Importer un fichier', 'grandit', function () { App.modules.Contacts.importerFichier(function () { App.vue(); }); })]));
      return;
    }
    z.appendChild(el('div', { class: 'rang' }, [UI.bouton('+ Nouvelle liste', 'principal grandit', function () { nouvelleListe(); }),
      UI.bouton('Importer', '', function () { App.modules.Contacts.importerFichier(function () { App.vue(); }); })]));
    z.appendChild(el('p', { class: 'doux petit', texte: E.contacts.length + ' contacts disponibles' + (nbImp ? ' (dont ' + nbImp + ' importés)' : '') + ' · appui long sur une liste pour la déplacer' }));
    var cont = el('div', { id: 'cartes-listes' });
    E.listes.forEach(function (l) {
      var ouvrir = function () { App.modules.Contacts.editerListe(l.id, function () { App.vue(); }); };
      cont.appendChild(el('div', { class: 'carte cliquable', 'data-id': l.id, role: 'button', tabindex: '0',
        onclick: function (e) { if (!UI.clicBloque(e.target)) ouvrir(); },
        onkeydown: function (e) { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ouvrir(); } } },
        [el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: l.nom }),
          el('div', { class: 'doux petit', texte: pluriel(l.n, 'numéro', 'numéros') + (l.type === 'commercial' ? ' · commerciale' : '') })]),
          UI.boutonMenu('Actions pour ' + l.nom, function () { return menuListe(l); })])]));
    });
    z.appendChild(cont);
    nettoyages.push(UI.deplacable(cont, '.carte', false, function (ordre) { P.ordreListes(JSON.stringify(ordre.map(Number))); App.chargerListes(); }));
  }
  function nouvelleListe() {
    if (!E.perm.contacts && !App.importes().contacts.length) {
      UI.dialogue('Aucun contact disponible', 'Autorisez l\'accès au répertoire, importez un fichier, ou ajoutez un contact à la main.', [
        { texte: 'Autoriser', action: function () { E.aDemande = true; P.demander(); } }, { texte: 'Importer un fichier', style: 'principal', action: function () { App.modules.Contacts.importerFichier(function () { App.vue(); }); } }]);
      return;
    }
    App.modules.Contacts.editerListe(null, function () { App.vue(); });
  }
  function menuListe(l) {
    return [
      { ico: '✎', texte: 'Modifier la liste', action: function () { App.modules.Contacts.editerListe(l.id, function () { App.vue(); }); } },
      { ico: '🚀', texte: 'Envoyer un message à cette liste', action: function () { E.brouillon.listes = [String(l.id)]; App.sauverBrouillon(); App.aller('envoyer'); } },
      { ico: '⧉', texte: 'Dupliquer', action: function () {
        var d = j(P.liste(l.id), null); if (!d) return;
        P.sauverListe(JSON.stringify({ id: -1, nom: d.nom + ' (copie)', type: d.type || 'perso', membres: d.membres })); App.chargerListes(); App.vue(); UI.toast('Liste dupliquée.'); } },
      { separateur: true },
      { ico: '🗑', texte: 'Supprimer', danger: true, action: function () {
        UI.confirmer('Supprimer la liste ?', '« ' + l.nom + ' » sera supprimée. Vos contacts du téléphone ne sont pas touchés.', 'Supprimer', function () {
          P.supprimerListe(l.id); E.brouillon.listes = E.brouillon.listes.filter(function (x) { return String(x) !== String(l.id); }); App.sauverBrouillon(); App.chargerListes(); App.vue(); }, true); } }
    ];
  }

  // ------------------------------------------------------------ menu général ⋮
  function menuGeneral() {
    UI.menu('Envoi de messages', [
      { ico: '⚙', texte: 'Réglages', action: reglages },
      { ico: '📥', texte: 'Importer un fichier (CSV, Google Contacts)', action: function () { App.modules.Contacts.importerFichier(function () { App.vue(); }); } },
      { ico: '👤', texte: 'Contacts importés', action: function () { App.modules.Contacts.gererImport(function () { App.vue(); }); } },
      { ico: '🚫', texte: 'Désinscrits (STOP)', action: desinscrits },
      { ico: '💾', texte: 'Sauvegarde et restauration', action: sauvegarde },
      { separateur: true },
      { ico: '🐞', texte: 'Outil de débogage', action: debogage },
      { ico: '❔', texte: 'Comment ça marche', action: aide },
      { ico: 'ℹ', texte: 'À propos', action: apropos }
    ]);
  }

  function reglages() {
    var o = App.regl();
    UI.feuille('Réglages', function (corps, pied, f) {
      var pays = el('select', { 'aria-label': 'Pays par défaut' });
      [['33', 'France (+33)'], ['32', 'Belgique (+32)'], ['41', 'Suisse (+41)'], ['352', 'Luxembourg (+352)'], ['212', 'Maroc (+212)'], ['213', 'Algérie (+213)'], ['216', 'Tunisie (+216)'], ['1', 'Canada, États-Unis (+1)']].forEach(function (p) { pays.appendChild(el('option', { value: p[0], texte: p[1] })); });
      pays.value = o.pays;
      corps.appendChild(el('label', { class: 'champ' }, ['Pays des numéros sans indicatif', pays]));
      var stop = el('textarea', { rows: '3', 'aria-label': 'Mention STOP' }); stop.value = o.mentionStop;
      corps.appendChild(el('label', { class: 'champ' }, ['Mention ajoutée aux messages des listes commerciales', stop]));
      corps.appendChild(el('p', { class: 'doux petit', texte: 'Obligatoire en démarchage. Les réponses STOP ne sont pas lues par l\'appli (elle ne demande pas l\'accès à vos SMS reçus) : ajoutez à la main les numéros qui répondent STOP dans « Désinscrits ».' }));
      var auto = UI.coche('Proposer un message pour les anniversaires', o.anniversairesAuto);
      corps.appendChild(el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [auto]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Propositions d\'anniversaires' })])]));
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Enregistrer', 'principal grandit', function () {
        App.reglerOption('pays', pays.value); App.PAYS = pays.value; App.reglerOption('mentionStop', stop.value.trim() || L.MENTION_STOP); App.reglerOption('anniversairesAuto', auto.checked);
        f.fermer(); UI.toast('Réglages enregistrés.');
      })]));
    });
  }

  function desinscrits() {
    UI.feuille('Désinscrits (STOP)', function (corps) {
      var champ = el('input', { type: 'tel', placeholder: '06 12 34 56 78', 'aria-label': 'Numéro à ne plus contacter', autocomplete: 'off' });
      var zone = el('div');
      function dessiner() {
        vider(zone);
        var d = App.desinscrits(), cles = Object.keys(d);
        if (!cles.length) { zone.appendChild(el('p', { class: 'doux', texte: 'Aucun numéro désinscrit.' })); return; }
        var c = el('div', { class: 'carte' });
        cles.forEach(function (n) { c.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps', texte: L.joli(n) }), UI.bouton('Retirer', '', function () { delete d[n]; App.sauverDesinscrits(d); dessiner(); })])); });
        zone.appendChild(c);
      }
      corps.appendChild(el('p', { class: 'doux', texte: 'Ces numéros ne reçoivent plus de message des listes commerciales, même s\'ils sont dans une liste.' }));
      corps.appendChild(el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [champ]), UI.bouton('Ajouter', 'principal', function () {
        var n = L.normaliser(champ.value, App.PAYS); if (!n.valide) { UI.info('Numéro à corriger', n.raison); return; }
        var d = App.desinscrits(); d[n.n] = true; App.sauverDesinscrits(d); champ.value = ''; dessiner(); UI.toast('Numéro ajouté aux désinscrits.');
      })]));
      corps.appendChild(zone); dessiner();
    });
  }

  function sauvegarde() {
    UI.feuille('Sauvegarde et restauration', function (corps) {
      corps.appendChild(el('p', { class: 'doux', texte: 'Tout reste sur ce téléphone. Pour changer d\'appareil ou garder une copie : copiez la sauvegarde, collez-la dans une note ou un message à vous-même, puis restaurez-la sur l\'autre appareil.' }));
      var zone = el('textarea', { rows: '6', 'aria-label': 'Sauvegarde', placeholder: 'La sauvegarde apparaît ici, ou collez-en une pour restaurer.' });
      corps.appendChild(UI.bouton('Préparer la sauvegarde', 'principal', function () {
        var listes = E.listes.map(function (l) { return j(P.liste(l.id), null); }).filter(function (x) { return x; });
        var s = { format: 'envoi-messages', version: 2, date: Date.now(), listes: listes.map(function (l) { return { nom: l.nom, type: l.type || 'perso', membres: l.membres }; }),
          modeles: App.modules.Modeles.etat(), evenements: UI.reglageJson('evenements', []), options: UI.reglageJson('options', {}), desinscrits: App.desinscrits(), importes: App.importes() };
        zone.value = JSON.stringify(s);
        UI.copier(zone.value, function (ok) { UI.toast(ok ? 'Sauvegarde copiée (' + listes.length + ' listes).' : 'Sélectionnez le texte pour le copier à la main.'); });
      }));
      corps.appendChild(el('label', { class: 'champ' }, ['Sauvegarde', zone]));
      corps.appendChild(UI.bouton('Restaurer à partir du texte collé', '', function () {
        var s = j(zone.value.trim(), null);
        if (!s || s.format !== 'envoi-messages') { UI.info('Sauvegarde non reconnue', 'Collez le texte complet d\'une sauvegarde de cette appli.'); return; }
        UI.confirmer('Restaurer cette sauvegarde ?', pluriel((s.listes || []).length, 'liste sera ajoutée', 'listes seront ajoutées') + ' ; modèles, événements, réglages et désinscrits seront remplacés par ceux de la sauvegarde.', 'Restaurer', function () {
          (s.listes || []).forEach(function (l) { P.sauverListe(JSON.stringify({ id: -1, nom: l.nom, type: l.type || 'perso', membres: l.membres })); });
          if (s.modeles) App.modules.Modeles.sauver(s.modeles);
          if (s.evenements) UI.reglerJson('evenements', s.evenements);
          if (s.options) UI.reglerJson('options', s.options);
          if (s.desinscrits) App.sauverDesinscrits(s.desinscrits);
          if (s.importes) App.sauverImportes(s.importes);
          App.chargerListes(); App.chargerContacts(); App.vue(); UI.toast('Sauvegarde restaurée.');
        });
      }));
    });
  }

  function debogage() {
    if (window.Debogage && window.Debogage.ouvrir) { window.Debogage.ouvrir(); return; }
    UI.info('Outil de débogage', 'Il n\'est pas inclus dans cette version.');
  }
  function aide() {
    UI.feuille('Comment ça marche', function (corps) {
      [['👥 Listes', 'Cochez des contacts du répertoire (filtrés par libellé) ou importés d\'un fichier. Un contact avec plusieurs numéros se déplie : cochez un numéro ou tous. « Trier un par un » : glissez à droite pour choisir, à gauche pour passer.'],
        ['📚 Modèles', 'Des textes prêts par événement, sans tu ni vous. Modifiez-les, dupliquez-les, mettez-les en favoris avec ⋮.'],
        ['🚀 Envoyer', 'Choisissez les listes, le message, le canal (SMS automatique ; WhatsApp, e-mail, partage en mode assisté) et le moment. Un SMS par contact, jamais de groupe.'],
        ['🗓️ Agenda', 'Anniversaires avec message proposé, envois programmés, événements avec rappel pour vous et SMS de rappel pour une équipe.'],
        ['📋 Suivi', 'Où en est chaque envoi, et des statistiques : réussites, échecs et leurs causes.'],
        ['🔒 Confidentialité', 'Aucune connexion Internet : rien ne sort du téléphone.']].forEach(function (e) {
        corps.appendChild(el('div', { class: 'carte' }, [el('div', { class: 'nom', texte: e[0] }), el('p', { class: 'doux', texte: e[1] })]));
      });
    });
  }
  function apropos() {
    UI.info('Envoi de messages', 'Version ' + (E.perm.version || '') + '\nUn message, toute une liste de contacts. Les SMS partent un par un depuis votre propre numéro ; WhatsApp n\'est jamais automatisé (ses conditions l\'interdisent).');
  }

  // ------------------------------------------------------------ rendu principal
  function resume() {
    var n = 0; E.listes.forEach(function (l) { n += l.n; });
    $('resume').textContent = E.listes.length ? pluriel(E.listes.length, 'liste', 'listes') + ' · ' + pluriel(n, 'numéro', 'numéros') : 'Un message, toute une liste de contacts.';
  }
  App.vue = function () {
    nettoyages.forEach(function (f) { f(); }); nettoyages = [];
    var z = vider($('vue'));
    resume();
    var M = App.modules;
    if (E.onglet === 'listes') vueListes(z);
    else if (E.onglet === 'modeles') M.Modeles.vue(z);
    else if (E.onglet === 'envoyer') M.Envoyer.vue(z);
    else if (E.onglet === 'agenda') M.Agenda.vue(z);
    else M.Suivi.vue(z);
  };

  function demarrer() {
    if (!P) { $('vue').textContent = 'Cette page doit être ouverte dans l\'application.'; return; }
    App.chargerBrouillon();
    App.majPermissions(); App.PAYS = App.regl().pays;
    App.chargerListes(); App.chargerSims(); App.chargerContacts();
    $('menu-general').addEventListener('click', menuGeneral);
    dessinerOnglets();
    UI.deplacable($('onglets'), '.onglet', true, function (ordre) { UI.reglerJson('ordre-onglets', ordre); });
    alertes(); App.vue();
    if ((!E.perm.contacts || !E.perm.sms) && !UI.reglage('permissions-demandees')) { UI.regler('permissions-demandees', '1'); E.aDemande = true; P.demander(); }
    setTimeout(function () { App.modules.Agenda.verifierRappels(); }, 1200);
    setInterval(function () { App.modules.Agenda.verifierRappels(); }, 30000);
    if (window.Debogage && window.Debogage.init) {
      try {
        window.Debogage.init({
          projet: 'envoi-messages', version: E.perm.version || '', bulle: false, db: window.DebogageStockage,
          ecran: function () { return 'Envoi de messages › ' + E.onglet; },
          etat: function () { return { onglet: E.onglet, permissions: E.perm }; },
          partager: function (nom, texte) { try { NBEnvoi.ouvrirCanal('partage', '', texte, nom); } catch (e) { /* ignoré */ } }
        });
      } catch (e) { /* ignoré */ }
    }
  }
  demarrer();
})();
